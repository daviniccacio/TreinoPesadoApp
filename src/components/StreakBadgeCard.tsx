// ============================================================================
// DOCUMENTAÇÃO: CARD DE OFENSIVA SEMANAL + ESCUDO DE DESCANSO (HOME DO ALUNO)
// ============================================================================
// Exibe o contador de semanas seguidas, os dias úteis treinados (Seg a Sex),
// os escudos disponíveis, botão (?) de regras com títulos em negrito e
// aviso automático de proteção de escudo.
// ============================================================================

import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  TouchableWithoutFeedback,
  useColorScheme,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { MotiView } from 'moti';
import { Fire, ShieldCheck, Check, Trophy, Question } from 'phosphor-react-native';

import { supabase } from '@/lib/supabase';
import { syncAndGetStudentStreak } from '@/services/streakService';
import { Skeleton } from '@/components/SkeletonLoading';

export interface StreakTierBadge {
  label: string;
  color: string;
  bgClass: string;
  borderClass: string;
  textClass: string;
}

export function getStreakTierBadge(bestStreakWeeks: number): StreakTierBadge {
  if (bestStreakWeeks >= 52) {
    return {
      label: 'Lendário',
      color: '#A855F7',
      bgClass: 'bg-purple-500/15',
      borderClass: 'border-purple-500/30',
      textClass: 'text-purple-500 dark:text-purple-400',
    };
  }
  if (bestStreakWeeks >= 26) {
    return {
      label: 'Elite',
      color: '#EAB308',
      bgClass: 'bg-yellow-500/15',
      borderClass: 'border-yellow-500/30',
      textClass: 'text-yellow-600 dark:text-yellow-400',
    };
  }
  if (bestStreakWeeks >= 12) {
    return {
      label: 'Imparável',
      color: '#0EA5E9',
      bgClass: 'bg-sky-500/15',
      borderClass: 'border-sky-500/30',
      textClass: 'text-sky-600 dark:text-sky-400',
    };
  }
  if (bestStreakWeeks >= 4) {
    return {
      label: 'Consistente',
      color: '#F97316',
      bgClass: 'bg-orange-500/15',
      borderClass: 'border-orange-500/30',
      textClass: 'text-orange-600 dark:text-orange-400',
    };
  }
  if (bestStreakWeeks >= 1) {
    return {
      label: 'Em Ritmo',
      color: '#59C83A',
      bgClass: 'bg-[#59C83A]/15',
      borderClass: 'border-[#59C83A]/30',
      textClass: 'text-[#59C83A]',
    };
  }
  return {
    label: 'Iniciante',
    color: '#71717A',
    bgClass: 'bg-zinc-500/10',
    borderClass: 'border-zinc-500/20',
    textClass: 'text-zinc-500 dark:text-zinc-400',
  };
}

interface StreakHelpModalProps {
  visible: boolean;
  onClose: () => void;
  isDark: boolean;
}

export function StreakHelpModal({ visible, onClose, isDark }: StreakHelpModalProps) {
  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View className="flex-1 bg-black/65 justify-center items-center px-6">
          <TouchableWithoutFeedback onPress={(e) => e.stopPropagation()}>
            <MotiView
              from={{ opacity: 0, scale: 0.92, translateY: 12 }}
              animate={{ opacity: 1, scale: 1, translateY: 0 }}
              transition={{ type: 'spring', damping: 20, stiffness: 200 } as any}
              className={`w-full max-w-sm rounded-3xl p-6 border ${
                isDark
                  ? 'bg-zinc-900 border-zinc-800'
                  : 'bg-white border-[#e2dfe1]'
              }`}
            >
              {/* ÍCONE CENTRAL */}
              <View className="w-12 h-12 rounded-2xl bg-[#59C83A]/15 border border-[#59C83A]/30 items-center justify-center self-center mb-3">
                <Fire size={24} color="#59C83A" weight="fill" />
              </View>

              {/* TÍTULO */}
              <Text
                className={`text-lg font-outfit-extrabold text-center mb-4 ${
                  isDark ? 'text-white' : 'text-[#1b1b1d]'
                }`}
              >
                Como funciona a Ofensiva?
              </Text>

              {/* ITEM 1: META SEMANAL */}
              <Text
                className={`text-xs font-sans-medium leading-5 mb-3 ${
                  isDark ? 'text-zinc-300' : 'text-[#414755]'
                }`}
              >
                
                <Text
                  className={`font-sans-bold ${
                    isDark ? 'text-white' : 'text-[#1b1b1d]'
                  }`}
                >
                  Meta Semanal:
                </Text>{' '}
                Conclua de 3 a 5 treinos na semana (definido automaticamente pelos dias das suas fichas) para somar +1 semana seguida.
              </Text>

              {/* ITEM 2: ESCUDO DE DESCANSO */}
              <Text
                className={`text-xs font-sans-medium leading-5 mb-3 ${
                  isDark ? 'text-zinc-300' : 'text-[#414755]'
                }`}
              >
                
                <Text
                  className={`font-sans-bold ${
                    isDark ? 'text-white' : 'text-[#1b1b1d]'
                  }`}
                >
                  Escudo de Descanso:
                </Text>{' '}
                A cada 4 semanas seguidas você ganha 1 Escudo (máx. 2). Se falhar em uma semana, 1 Escudo é usado automaticamente para salvar sua sequência.
              </Text>

              {/* ITEM 3: RECORDE E SELOS */}
              <Text
                className={`text-xs font-sans-medium leading-5 mb-5 ${
                  isDark ? 'text-zinc-300' : 'text-[#414755]'
                }`}
              >
              
                <Text
                  className={`font-sans-bold ${
                    isDark ? 'text-white' : 'text-[#1b1b1d]'
                  }`}
                >
                  Recorde e Selos:
                </Text>{' '}
                Seu recorde histórico nunca é apagado e desbloqueia os selos Em Ritmo (1+), Consistente (4+), Imparável (12+), Elite (26+) e Lendário (52+ semanas).
              </Text>

              {/* BOTÃO DE CONFIRMAÇÃO */}
              <TouchableOpacity
                onPress={onClose}
                activeOpacity={0.85}
                className="w-full bg-[#59C83A] py-3.5 rounded-2xl items-center"
              >
                <Text className="text-white font-sans-bold text-sm">Entendi</Text>
              </TouchableOpacity>
            </MotiView>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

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

  const [helpModalVisible, setHelpModalVisible] = useState(false);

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
    <>
      <MotiView
        from={{ opacity: 0, translateY: 8 }}
        animate={{ opacity: 1, translateY: 0 }}
        transition={{ type: 'spring', damping: 22, stiffness: 150 } as any}
        className="bg-[#f8f9fa] dark:bg-zinc-900 p-4 rounded-2xl mb-4 border border-[#e2dfe1] dark:border-zinc-800"
      >
        {/* LINHA SUPERIOR: FOGO + SEMANAS + ESCUDOS + BOTÃO (?) */}
        <View className="flex-row items-center justify-between mb-3">
          <View className="flex-row items-center gap-2.5 flex-1 mr-2">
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

            <View className="flex-1">
              <Text
                className="text-base font-outfit-extrabold text-[#1b1b1d] dark:text-white"
                numberOfLines={1}
              >
                {data.currentStreakWeeks}{' '}
                {data.currentStreakWeeks === 1 ? 'semana seguida' : 'semanas seguidas'}
              </Text>
              <Text className="text-[11px] font-sans-medium text-[#71717a] dark:text-zinc-400">
                {data.isCurrentWeekCompleted
                  ? 'Meta da semana concluída! 🎉'
                  : `Meta semanal: ${data.workoutsThisWeek}/${data.weeklyGoal} treinos`}
              </Text>
            </View>
          </View>

          <View className="flex-row items-center gap-2">
            {/* BADGE DE ESCUDOS */}
            <View className="flex-row items-center bg-sky-500/10 px-2.5 py-1.5 rounded-xl border border-sky-500/30 gap-1">
              <ShieldCheck size={16} color="#0EA5E9" weight="fill" />
              <Text className="text-xs font-sans-bold text-sky-600 dark:text-sky-400">
                {data.restShields}
              </Text>
            </View>

            {/* BOTÃO (?) DE AJUDA */}
            <TouchableOpacity
              onPress={() => setHelpModalVisible(true)}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              className="w-8 h-8 rounded-xl bg-white dark:bg-zinc-800 items-center justify-center border border-[#e2dfe1] dark:border-zinc-700"
            >
              <Question
                size={16}
                color={isDark ? '#a1a1aa' : '#71717a'}
                weight="bold"
              />
            </TouchableOpacity>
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

      {/* ALERTA CENTRAL EXPLICATIVO */}
      <StreakHelpModal
        visible={helpModalVisible}
        onClose={() => setHelpModalVisible(false)}
        isDark={isDark}
      />
    </>
  );
}