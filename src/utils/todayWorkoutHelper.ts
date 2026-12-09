// ============================================================================
// DOCUMENTAÇÃO: HELPER DE IDENTIFICAÇÃO DO TREINO DO DIA (OTIMIZADO)
// ============================================================================
// Lê a sessão local (getSession) e executa as consultas ao Supabase em paralelo
// (Promise.all) para reduzir a latência de carregamento do card Treino de Hoje.
// ============================================================================

import { supabase } from '@/lib/supabase';
import { sanitizeInput } from '@/lib/security';

export interface TodayWorkoutItem {
  id: string;
  title: string;
  subtitle: string;
  type: 'prescribed' | 'custom';
  personalName?: string | null;
  dayIndices: number[];
}

export interface NextWorkoutPreview {
  workout: TodayWorkoutItem;
  dayName: string;
  isTomorrow: boolean;
}

export interface TodayWorkoutSummary {
  status: 'workout_today' | 'rest_day' | 'no_workouts';
  todayName: string;
  todayWorkouts: TodayWorkoutItem[];
  nextWorkout: NextWorkoutPreview | null;
}

const WEEKDAY_NAMES: Record<number, string> = {
  0: 'Domingo',
  1: 'Segunda-feira',
  2: 'Terça-feira',
  3: 'Quarta-feira',
  4: 'Quinta-feira',
  5: 'Sexta-feira',
  6: 'Sábado',
};

const DAY_STRING_TO_INDEX: Record<string, number> = {
  dom: 0,
  domingo: 0,
  sun: 0,
  sunday: 0,
  seg: 1,
  segunda: 1,
  'segunda-feira': 1,
  mon: 1,
  monday: 1,
  ter: 2,
  terca: 2,
  'terca-feira': 2,
  tue: 2,
  tuesday: 2,
  qua: 3,
  quarta: 3,
  'quarta-feira': 3,
  wed: 3,
  wednesday: 3,
  qui: 4,
  quinta: 4,
  'quinta-feira': 4,
  thu: 4,
  thursday: 4,
  sex: 5,
  sexta: 5,
  'sexta-feira': 5,
  fri: 5,
  friday: 5,
  sab: 6,
  sabado: 6,
  sat: 6,
  saturday: 6,
};

function normalizeDayToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function parseDaysToIndices(rawDays: unknown): number[] {
  if (!rawDays) return [];

  let tokens: string[] = [];

  if (Array.isArray(rawDays)) {
    tokens = rawDays.map((item) => String(item));
  } else if (typeof rawDays === 'string') {
    const trimmed = rawDays.trim();
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          tokens = parsed.map((item) => String(item));
        }
      } catch {
        tokens = [trimmed];
      }
    } else {
      tokens = trimmed.split(',');
    }
  } else {
    tokens = [String(rawDays)];
  }

  const indices = new Set<number>();

  tokens.forEach((token) => {
    const normalized = normalizeDayToken(token);
    if (normalized in DAY_STRING_TO_INDEX) {
      indices.add(DAY_STRING_TO_INDEX[normalized]);
    }
  });

  return Array.from(indices).sort((a, b) => a - b);
}

function findNextScheduledWorkout(
  allWorkouts: TodayWorkoutItem[],
  todayIndex: number
): NextWorkoutPreview | null {
  for (let offset = 1; offset <= 6; offset++) {
    const targetIndex = (todayIndex + offset) % 7;
    const match = allWorkouts.find((w) => w.dayIndices.includes(targetIndex));

    if (match) {
      return {
        workout: match,
        dayName: WEEKDAY_NAMES[targetIndex],
        isTomorrow: offset === 1,
      };
    }
  }

  return null;
}

export async function fetchTodayWorkoutSummary(): Promise<TodayWorkoutSummary> {
  const now = new Date();
  const todayIndex = now.getDay();
  const todayName = WEEKDAY_NAMES[todayIndex];

  // Leitura instantânea do cache local (sem chamada HTTP extra ao Auth)
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const userId = session?.user?.id;

  if (!userId) {
    return {
      status: 'no_workouts',
      todayName,
      todayWorkouts: [],
      nextWorkout: null,
    };
  }

  // ETAPA 1 (PARALELA): Busca personal_id do aluno + treinos personalizados
  const [studentProfileRes, customWorkoutsRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('personal_id')
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('custom_workouts')
      .select('*')
      .or(`user_id.eq.${userId},student_id.eq.${userId}`)
      .order('created_at', { ascending: false }),
  ]);

  const activePersonalId = studentProfileRes.data?.personal_id ?? null;
  const allWorkouts: TodayWorkoutItem[] = [];

  // ETAPA 2 (PARALELA): Se houver personal vinculado, busca nome do personal + fichas prescritas
  if (activePersonalId) {
    const [personalProfileRes, prescribedRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('full_name')
        .eq('id', activePersonalId)
        .maybeSingle(),
      supabase
        .from('workout_plans')
        .select('id, name, description, objective, days_of_week')
        .eq('student_id', userId)
        .eq('personal_id', activePersonalId)
        .order('created_at', { ascending: false }),
    ]);

    const activePersonalName = personalProfileRes.data?.full_name
      ? sanitizeInput(personalProfileRes.data.full_name.trim())
      : null;

    if (!prescribedRes.error && prescribedRes.data) {
      prescribedRes.data.forEach((item: any) => {
        allWorkouts.push({
          id: item.id,
          title: sanitizeInput(item.name || 'Ficha Prescrita'),
          subtitle: sanitizeInput(
            item.objective || item.description || 'Ficha recomendada'
          ),
          type: 'prescribed',
          personalName: activePersonalName,
          dayIndices: parseDaysToIndices(item.days_of_week),
        });
      });
    }
  }

  // Processa os treinos personalizados já trazidos na Etapa 1
  if (!customWorkoutsRes.error && customWorkoutsRes.data) {
    const seenIds = new Set<string>();
    customWorkoutsRes.data.forEach((item: any) => {
      if (seenIds.has(item.id)) return;
      seenIds.add(item.id);

      const rawDay =
        item.days_of_week ??
        item.day_of_week ??
        item.week_day ??
        item.day ??
        item.target_day;

      allWorkouts.push({
        id: item.id,
        title: sanitizeInput(item.title || 'Treino Personalizado'),
        subtitle: sanitizeInput(item.description || 'Criado por você'),
        type: 'custom',
        personalName: null,
        dayIndices: parseDaysToIndices(rawDay),
      });
    });
  }

  if (allWorkouts.length === 0) {
    return {
      status: 'no_workouts',
      todayName,
      todayWorkouts: [],
      nextWorkout: null,
    };
  }

  const todayWorkouts = allWorkouts.filter((w) =>
    w.dayIndices.includes(todayIndex)
  );

  if (todayWorkouts.length > 0) {
    return {
      status: 'workout_today',
      todayName,
      todayWorkouts,
      nextWorkout: null,
    };
  }

  return {
    status: 'rest_day',
    todayName,
    todayWorkouts: [],
    nextWorkout: findNextScheduledWorkout(allWorkouts, todayIndex),
  };
}