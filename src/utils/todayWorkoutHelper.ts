// ============================================================================
// DOCUMENTAÇÃO: HELPER DE IDENTIFICAÇÃO DO TREINO DO DIA (TODAY WORKOUT HELPER)
// ============================================================================
// Valida o personal_id ativo do aluno, busca o nome do Personal Trainer,
// lê as fichas prescritas (workout_plans) e personalizadas (custom_workouts)
// e identifica o treino de hoje ou o próximo dia programado.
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

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      status: 'no_workouts',
      todayName,
      todayWorkouts: [],
      nextWorkout: null,
    };
  }

  // 1. Verifica qual Personal está vinculado atualmente ao aluno
  let activePersonalId: string | null = null;
  let activePersonalName: string | null = null;

  try {
    const { data: studentProfile } = await supabase
      .from('profiles')
      .select('personal_id')
      .eq('id', user.id)
      .maybeSingle();

    if (studentProfile?.personal_id) {
      activePersonalId = studentProfile.personal_id;

      const { data: personalProfile } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', activePersonalId)
        .maybeSingle();

      if (personalProfile?.full_name) {
        activePersonalName = sanitizeInput(personalProfile.full_name.trim());
      }
    }
  } catch (err) {
    console.warn('[todayWorkoutHelper] Erro ao verificar personal vinculado:', err);
  }

  const allWorkouts: TodayWorkoutItem[] = [];

  // 2. Busca fichas prescritas SOMENTE se houver Personal vinculado ativo
  if (activePersonalId) {
    try {
      const { data: prescribedData, error } = await supabase
        .from('workout_plans')
        .select('id, name, description, objective, days_of_week')
        .eq('student_id', user.id)
        .eq('personal_id', activePersonalId)
        .order('created_at', { ascending: false });

      if (!error && prescribedData) {
        prescribedData.forEach((item: any) => {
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
    } catch (err) {
      console.warn('[todayWorkoutHelper] Erro ao buscar workout_plans:', err);
    }
  }

  // 3. Busca treinos personalizados criados pelo próprio aluno
  try {
    const { data: customData, error } = await supabase
      .from('custom_workouts')
      .select('*')
      .or(`user_id.eq.${user.id},student_id.eq.${user.id}`)
      .order('created_at', { ascending: false });

    if (!error && customData) {
      const seenIds = new Set<string>();
      customData.forEach((item: any) => {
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
  } catch (err) {
    console.warn('[todayWorkoutHelper] Erro ao buscar custom_workouts:', err);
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