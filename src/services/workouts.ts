// ============================================================================
// DOCUMENTAÇÃO: SERVIÇO DE TREINOS COM LOGS EXPLICITOS DE DIAGNÓSTICO
// ============================================================================

import { supabase } from '../lib/supabase';
import { sanitizeInput } from '../lib/security';

export interface WorkoutLog {
  id: string;
  user_id: string;
  student_id: string;
  workout_title: string;
  duration_seconds: number;
  completed_at: string;
}

/**
 * Realiza a busca de treinos via RPC imprimindo diagnósticos no console do terminal.
 */
export async function fetchWorkoutHistorySafe(
  studentId: string,
  rawSearchTerm: string = ''
): Promise<WorkoutLog[]> {
  const cleanTerm = sanitizeInput(rawSearchTerm);

  const { data, error } = await supabase.rpc('buscar_historico_treinos', {
    p_student_id: studentId,
    p_filtro: cleanTerm,
  });

  if (error) {
    // 🔴 LOGS DE DIAGNÓSTICO DE ERRO NO TERMINAL
    console.error('--------------------------------------------------');
    console.error('❌ [ERRO DETALHADO DA RPC DO SUPABASE]');
    console.error('   Mensagem:', error.message);
    console.error('   Código:', error.code);
    console.error('   Detalhes:', error.details);
    console.error('   Dica:', error.hint);
    console.error('--------------------------------------------------');
    throw new Error(`[RPC Error]: ${error.message}`);
  }

  return (data as WorkoutLog[]) || [];
}