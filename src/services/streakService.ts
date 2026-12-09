// ============================================================================
// DOCUMENTAÇÃO: SERVIÇO DE OFENSIVA SEMANAL (STREAK + ESCUDO DE DESCANSO)
// ============================================================================
// Gerencia o cálculo da meta semanal (Seg-Sex), contagem de dias treinados,
// proteção automática via Escudo de Descanso na virada da semana e recompensa
// de novos escudos a cada 4 semanas seguidas, sem consultas duplicadas.
// ============================================================================

import { supabase } from '@/lib/supabase';

export interface StudentStreakSummary {
  currentStreakWeeks: number;
  bestStreakWeeks: number;
  restShields: number;
  weeklyGoal: number;
  workoutsThisWeek: number;
  isCurrentWeekCompleted: boolean;
  shieldUsedToSaveStreak: boolean;
  trainedWeekdays: number[]; // Índices 1 (Seg) a 7 (Dom) treinados na semana atual
}

export interface StreakUpdateResult extends StudentStreakSummary {
  justCompletedWeeklyGoal: boolean;
  justEarnedShield: boolean;
}

const VALID_WEEKDAY_MAP: Record<string, number> = {
  seg: 1,
  segunda: 1,
  'segunda-feira': 1,
  ter: 2,
  terca: 2,
  'terca-feira': 2,
  qua: 3,
  quarta: 3,
  'quarta-feira': 3,
  qui: 4,
  quinta: 4,
  'quinta-feira': 4,
  sex: 5,
  sexta: 5,
  'sexta-feira': 5,
  sab: 6,
  sabado: 6,
  dom: 7,
  domingo: 7,
};

function normalizeToken(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Retorna a chave da semana ISO no fuso local (ex: "2026-W49").
 * A semana começa na Segunda-feira (1) e termina no Domingo (7).
 */
export function getISOWeekKey(date: Date = new Date()): string {
  const local = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayNum = local.getDay() || 7; // Dom = 7
  local.setDate(local.getDate() + 4 - dayNum);
  const yearStart = new Date(local.getFullYear(), 0, 1);
  const weekNo = Math.ceil(((local.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${local.getFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * Retorna o início da semana atual (Segunda-feira 00:00:00)
 */
function getStartOfCurrentWeek(date: Date = new Date()): Date {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = start.getDay(); // 0 = Dom, 1 = Seg ... 6 = Sáb
  const diffToMonday = day === 0 ? -6 : 1 - day;
  start.setDate(start.getDate() + diffToMonday);
  start.setHours(0, 0, 0, 0);
  return start;
}

/**
 * Formata uma data local como YYYY-MM-DD para agrupar treinos no mesmo dia
 */
function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function computeWeeklyGoalFromWorkouts(
  plans: any[] | null | undefined,
  customWorkouts: any[] | null | undefined
): number {
  const scheduledDays = new Set<number>();

  const extractDays = (rawDays: unknown) => {
    if (!rawDays) return;
    let list: string[] = [];

    if (Array.isArray(rawDays)) {
      list = rawDays.map(String);
    } else if (typeof rawDays === 'string') {
      const trimmed = rawDays.trim();
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) list = parsed.map(String);
        } catch {
          list = [trimmed];
        }
      } else {
        list = trimmed.split(',');
      }
    }

    list.forEach((token) => {
      const norm = normalizeToken(token);
      if (norm in VALID_WEEKDAY_MAP) {
        scheduledDays.add(VALID_WEEKDAY_MAP[norm]);
      }
    });
  };

  plans?.forEach((p: any) => extractDays(p.days_of_week));
  customWorkouts?.forEach((c: any) =>
    extractDays(c.days_of_week ?? c.day_of_week ?? c.week_day ?? c.day ?? c.target_day)
  );

  // Piso mínimo de 3 treinos/semana e máximo de 5 (Seg-Sex)
  return Math.min(5, Math.max(3, scheduledDays.size));
}

/**
 * Calcula a meta semanal do aluno com base nos dias agendados em suas fichas ativas.
 */
export async function calculateWeeklyGoal(userId: string): Promise<number> {
  const { data: studentProfile } = await supabase
    .from('profiles')
    .select('personal_id')
    .eq('id', userId)
    .maybeSingle();

  const plansPromise = studentProfile?.personal_id
    ? supabase
        .from('workout_plans')
        .select('days_of_week')
        .eq('student_id', userId)
        .eq('personal_id', studentProfile.personal_id)
    : Promise.resolve({ data: [] as any[] });

  const [{ data: plans }, { data: customWorkouts }] = await Promise.all([
    plansPromise,
    supabase
      .from('custom_workouts')
      .select('*')
      .or(`user_id.eq.${userId},student_id.eq.${userId}`),
  ]);

  return computeWeeklyGoalFromWorkouts(plans, customWorkouts);
}

interface InternalStreakSyncResult {
  summary: StudentStreakSummary;
  lastCompletedWeekKey: string | null;
}

async function syncStudentStreakInternal(
  userId: string
): Promise<InternalStreakSyncResult> {
  const now = new Date();
  const currentWeekKey = getISOWeekKey(now);

  const lastWeekDate = new Date(now);
  lastWeekDate.setDate(now.getDate() - 7);
  const previousWeekKey = getISOWeekKey(lastWeekDate);

  const twoWeeksAgoDate = new Date(now);
  twoWeeksAgoDate.setDate(now.getDate() - 14);
  const twoWeeksAgoKey = getISOWeekKey(twoWeeksAgoDate);

  const startOfWeek = getStartOfCurrentWeek(now);

  // ETAPA 1: Única consulta em `profiles` (evita buscar `personal_id` duas vezes)
  const { data: profile } = await supabase
    .from('profiles')
    .select(
      'personal_id, current_streak_weeks, best_streak_weeks, rest_shields, last_completed_week_key'
    )
    .eq('id', userId)
    .maybeSingle();

  const personalId = profile?.personal_id ?? null;

  // ETAPA 2 (PARALELA): Busca fichas prescritas, treinos personalizados e logs da semana
  const plansPromise = personalId
    ? supabase
        .from('workout_plans')
        .select('days_of_week')
        .eq('student_id', userId)
        .eq('personal_id', personalId)
    : Promise.resolve({ data: [] as any[] });

  const [{ data: plans }, { data: customWorkouts }, { data: weekLogs }] =
    await Promise.all([
      plansPromise,
      supabase
        .from('custom_workouts')
        .select('*')
        .or(`user_id.eq.${userId},student_id.eq.${userId}`),
      supabase
        .from('workout_logs')
        .select('created_at')
        .or(`student_id.eq.${userId},user_id.eq.${userId}`)
        .gte('created_at', startOfWeek.toISOString()),
    ]);

  const weeklyGoal = computeWeeklyGoalFromWorkouts(plans, customWorkouts);

  let currentStreak = profile?.current_streak_weeks ?? 0;
  let bestStreak = profile?.best_streak_weeks ?? 0;
  let restShields = profile?.rest_shields ?? 0;
  let lastCompletedWeek = profile?.last_completed_week_key ?? null;
  let shieldUsedToSaveStreak = false;
  let needsProfileUpdate = false;

  const isUpToDate =
    lastCompletedWeek === currentWeekKey ||
    lastCompletedWeek === previousWeekKey;

  if (currentStreak > 0 && !isUpToDate) {
    if (lastCompletedWeek === twoWeeksAgoKey && restShields > 0) {
      restShields -= 1;
      lastCompletedWeek = previousWeekKey;
      shieldUsedToSaveStreak = true;
      needsProfileUpdate = true;
    } else {
      currentStreak = 0;
      needsProfileUpdate = true;
    }
  }

  const uniqueDates = new Set<string>();
  const weekdaySet = new Set<number>();

  (weekLogs || []).forEach((log: any) => {
    if (!log.created_at) return;
    const d = new Date(log.created_at);
    uniqueDates.add(toLocalDateKey(d));
    weekdaySet.add(d.getDay() || 7);
  });

  const workoutsThisWeek = uniqueDates.size;
  const isCurrentWeekCompleted =
    lastCompletedWeek === currentWeekKey || workoutsThisWeek >= weeklyGoal;

  if (needsProfileUpdate) {
    await supabase
      .from('profiles')
      .update({
        current_streak_weeks: currentStreak,
        best_streak_weeks: bestStreak,
        rest_shields: restShields,
        last_completed_week_key: lastCompletedWeek,
      })
      .eq('id', userId);
  }

  return {
    lastCompletedWeekKey: lastCompletedWeek,
    summary: {
      currentStreakWeeks: currentStreak,
      bestStreakWeeks: bestStreak,
      restShields,
      weeklyGoal,
      workoutsThisWeek,
      isCurrentWeekCompleted,
      shieldUsedToSaveStreak,
      trainedWeekdays: Array.from(weekdaySet).sort((a, b) => a - b),
    },
  };
}

/**
 * Sincroniza a virada da semana (aplicando ou zerando via Escudo) e retorna
 * o resumo atualizado da ofensiva do aluno.
 */
export async function syncAndGetStudentStreak(
  userId: string
): Promise<StudentStreakSummary> {
  const { summary } = await syncStudentStreakInternal(userId);
  return summary;
}

/**
 * Deve ser chamado logo após salvar o treino em `workout_logs` ao finalizar a sessão.
 * Atualiza o streak caso a meta da semana tenha acabado de ser atingida.
 */
export async function registerWorkoutStreakProgress(
  userId: string
): Promise<StreakUpdateResult> {
  const { summary, lastCompletedWeekKey } = await syncStudentStreakInternal(userId);
  const currentWeekKey = getISOWeekKey(new Date());

  const alreadyCountedThisWeek = lastCompletedWeekKey === currentWeekKey;

  let justCompletedWeeklyGoal = false;
  let justEarnedShield = false;
  let { currentStreakWeeks, bestStreakWeeks, restShields } = summary;

  if (!alreadyCountedThisWeek && summary.workoutsThisWeek >= summary.weeklyGoal) {
    justCompletedWeeklyGoal = true;
    currentStreakWeeks += 1;
    bestStreakWeeks = Math.max(bestStreakWeeks, currentStreakWeeks);

    if (currentStreakWeeks % 4 === 0 && restShields < 2) {
      restShields += 1;
      justEarnedShield = true;
    }

    await supabase
      .from('profiles')
      .update({
        current_streak_weeks: currentStreakWeeks,
        best_streak_weeks: bestStreakWeeks,
        rest_shields: restShields,
        last_completed_week_key: currentWeekKey,
      })
      .eq('id', userId);
  }

  return {
    ...summary,
    currentStreakWeeks,
    bestStreakWeeks,
    restShields,
    isCurrentWeekCompleted: alreadyCountedThisWeek || justCompletedWeeklyGoal,
    justCompletedWeeklyGoal,
    justEarnedShield,
  };
}