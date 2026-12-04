// ============================================================================
// DOCUMENTAÇÃO: CARD DE OFENSIVA SEMANAL + ESCUDO DE DESCANSO (HOME DO ALUNO)
// ============================================================================
// Exibe o contador de semanas seguidas, os dias úteis treinados (Seg a Sex),
// os escudos disponíveis e aviso quando um escudo salva a ofensiva.
// ============================================================================

import React, { useCallback } from 'react';
import { View, Text, useColorScheme } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { MotiView } from 'moti';
import { Fire, ShieldCheck, Check, Trophy } from 'phosphor-react-native';

import { supabase } from '@/lib/supabase';
import { syncAndGetStudentStreak } from '@/services/streakService';
import { Skeleton } from '@/components/SkeletonLoading';

const WEEKDAYS_MON_FRI = [
  { index: 1, label: 'S' },
  { index: 2, label: 'T' },
  { index: 3, label: 'Q' },
  { index: 4, label: 'Q' },
  { index: 5, label: 'S' },
];

export function StreakBadgeCard() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['student-streak'],
    queryFn: async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return null;
      return syncAndGetStudentStreak(user.id);
    },
    staleTime: 1000 * 60 * 2,
  });

  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch])
  );

  if (isLoading) {
    return (
      <View className="bg-[#f8f9fa] dark:bg-zinc-900 p-4 rounded-2xl mb-4 border border-[#e2dfe1] dark:border-zinc-800">
        <View className="flex-row items-center justify-between mb-3">
          <Skeleton width={150} height={24} borderRadius={8} />
          <Skeleton width={85} height={26} borderRadius={12} />
        </View>
        <Skeleton width="100%" height={36} borderRadius={12} />
      </View>
    );
  }

  if (!data) return null;

  const progressRatio = Math.min(1, data.workoutsThisWeek / Math.max(1, data.weeklyGoal));
  const hasActiveStreak = data.currentStreakWeeks > 0;

  return (
    <MotiView
      from={{ opacity: 0, translateY: 8 }}
      animate={{ opacity: 1, translateY: 0 }}
      transition={{ type: 'spring', damping: 22, stiffness: 150 } as any}
      className="bg-[#f8f9fa] dark:bg-zinc-900 p-4 rounded-2xl mb-4 border border-[#e2dfe1] dark:border-zinc-800"
    >
      {/* LINHA SUPERIOR: FOGO + SEMANAS + ESCUDOS */}
      <View className="flex-row items-center justify-between mb-3">
        <View className="flex-row items-center gap-2.5">
          <View
            className={`w-10 h-10 rounded-xl items-center justify-center border ${
              hasActiveStreak || data.workoutsThisWeek > 0
                ? 'bg-orange-500/15 border-orange-500/30'
                : 'bg-zinc-200/70 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700'
            }`}
          >
            <Fire
              size={22}
              color={hasActiveStreak || data.workoutsThisWeek > 0 ? '#F97316' : '#71717a'}
              weight="fill"
            />
          </View>

          <View>
            <View className="flex-row items-center gap-1.5">
              <Text className="text-base font-outfit-extrabold text-[#1b1b1d] dark:text-white">
                {data.currentStreakWeeks}{' '}
                {data.currentStreakWeeks === 1 ? 'semana seguida' : 'semanas seguidas'}
              </Text>
            </View>
            <Text className="text-[11px] font-sans-medium text-[#71717a] dark:text-zinc-400">
              {data.isCurrentWeekCompleted
                ? 'Meta da semana concluída!'
                : `Meta semanal: ${data.workoutsThisWeek}/${data.weeklyGoal} treinos`}
            </Text>
          </View>
        </View>

        {/* BADGE DE ESCUDOS */}
        <View className="flex-row items-center bg-sky-500/10 px-2.5 py-1.5 rounded-xl border border-sky-500/30 gap-1">
          <ShieldCheck size={16} color="#0EA5E9" weight="fill" />
          <Text className="text-xs font-sans-bold text-sky-600 dark:text-sky-400">
            {data.restShields}
          </Text>
        </View>
      </View>

      {/* AVISO AUTOMÁTICO QUANDO UM ESCUDO SALVOU A OFENSIVA */}
      {data.shieldUsedToSaveStreak && (
        <View className="bg-sky-500/10 border border-sky-500/30 rounded-xl px-3 py-2 mb-3 flex-row items-center gap-2">
          <ShieldCheck size={16} color="#0EA5E9" weight="bold" />
          <Text className="text-[11px] font-sans-bold text-sky-700 dark:text-sky-300 flex-1">
            Escudo ativado! Sua ofensiva foi protegida na virada da semana.
          </Text>
        </View>
      )}

      {/* INDICADOR VISUAL DOS DIAS ÚTEIS (SEGUNDA A SEXTA) + RECORDE */}
      <View className="flex-row items-center justify-between pt-2.5 border-t border-[#e2dfe1] dark:border-zinc-800/80">
        <View className="flex-row items-center gap-1.5">
          {WEEKDAYS_MON_FRI.map((day) => {
            const trained = data.trainedWeekdays.includes(day.index);
            return (
              <View
                key={day.index}
                className={`w-7 h-7 rounded-lg items-center justify-center border ${
                  trained
                    ? 'bg-[#59C83A] border-[#59C83A]'
                    : 'bg-white dark:bg-zinc-950 border-[#e2dfe1] dark:border-zinc-800'
                }`}
              >
                {trained ? (
                  <Check size={13} color="#FFFFFF" weight="bold" />
                ) : (
                  <Text
                    className={`text-[10px] font-sans-bold ${
                      isDark ? 'text-zinc-500' : 'text-zinc-400'
                    }`}
                  >
                    {day.label}
                  </Text>
                )}
              </View>
            );
          })}
        </View>

        <View className="flex-row items-center gap-1">
          <Trophy size={13} color="#EAB308" weight="fill" />
          <Text className="text-[11px] font-sans-bold text-[#71717a] dark:text-zinc-400">
            Recorde: {data.bestStreakWeeks} sem
          </Text>
        </View>
      </View>

      {/* BARRA DE PROGRESSO DA META SEMANAL */}
      <View className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden mt-3">
        <View
          style={{ width: `${progressRatio * 100}%` }}
          className="h-full bg-[#59C83A] rounded-full"
        />
      </View>
    </MotiView>
  );
}