// ============================================================================
// DOCUMENTAÇÃO: CARD HERO "TREINO DE HOJE" (HOME DO ALUNO)
// ============================================================================
// Alinhado ao design system do app (rounded-2xl, p-4, #59C83A), com badge
// de calendário idêntica à tela Meus Treinos e identificação do Personal.
// ============================================================================

import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, TouchableOpacity, useColorScheme } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { MotiView } from 'moti';
import {
  Barbell,
  Play,
  Calendar,
  CaretRight,
} from 'phosphor-react-native';

import {
  fetchTodayWorkoutSummary,
  TodayWorkoutItem,
} from '@/utils/todayWorkoutHelper';
import { Skeleton } from '@/components/SkeletonLoading';

export function TodayWorkoutHeroCard() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [selectedIndex, setSelectedIndex] = useState<number>(0);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['today-workout-hero'],
    queryFn: fetchTodayWorkoutSummary,
    staleTime: 1000 * 60 * 2,
  });

  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch])
  );

  useEffect(() => {
    setSelectedIndex(0);
  }, [data?.todayWorkouts.length]);

  function handleStartWorkout(workout: TodayWorkoutItem) {
    router.push({
      pathname: '/(aluno)/execute-workout' as any,
      params: {
        id: workout.id,
        type: workout.type,
      },
    });
  }

  // 1. ESTADO DE CARREGAMENTO (SKELETON)
  if (isLoading) {
    return (
      <View className="bg-[#f8f9fa] dark:bg-zinc-900 p-4 rounded-2xl mb-5 border border-[#e2dfe1] dark:border-zinc-800">
        <View className="flex-row items-center justify-between mb-3">
          <Skeleton width={150} height={24} borderRadius={8} />
          <Skeleton width={40} height={40} borderRadius={12} />
        </View>
        <Skeleton width="70%" height={22} borderRadius={6} className="mb-1.5" />
        <Skeleton width="45%" height={14} borderRadius={4} className="mb-4" />
        <Skeleton width="100%" height={44} borderRadius={12} />
      </View>
    );
  }

  if (!data) return null;

  // 2. ESTADO: SEM FICHAS CADASTRADAS (DISCRETO)
  if (data.status === 'no_workouts') {
    return (
      <MotiView
        from={{ opacity: 0, translateY: 8 }}
        animate={{ opacity: 1, translateY: 0 }}
        transition={{ type: 'spring', damping: 24, stiffness: 160 } as any}
        className="bg-[#f8f9fa] dark:bg-zinc-900 p-4 rounded-2xl mb-5 border border-[#e2dfe1] dark:border-zinc-800"
      >
        <View className="flex-row items-center justify-between mb-2">
          <View className="bg-[#59C83A]/15 border border-[#59C83A]/30 px-2.5 py-1 rounded-lg flex-row items-center">
            <Calendar size={12} color="#59C83A" weight="bold" />
            <Text className="text-[11px] font-sans-bold text-[#59C83A] ml-1.5">
              {data.todayName}
            </Text>
          </View>

          <View className="w-10 h-10 rounded-xl bg-[#59C83A]/10 items-center justify-center border border-[#59C83A]/30">
            <Barbell size={20} color="#59C83A" weight="bold" />
          </View>
        </View>

        <Text className="text-base font-outfit-extrabold text-[#1b1b1d] dark:text-white">
          Nenhuma ficha ativa
        </Text>
        <Text className="text-xs font-sans-medium text-[#71717a] dark:text-zinc-400 mt-0.5">
          Aguardando ficha do Personal ou criação em Meus Treinos.
        </Text>
      </MotiView>
    );
  }

  // 3. ESTADO: DIA DE DESCANSO (SEM TREINO MARCADO PARA HOJE)
  if (data.status === 'rest_day') {
    return (
      <MotiView
        from={{ opacity: 0, translateY: 8 }}
        animate={{ opacity: 1, translateY: 0 }}
        transition={{ type: 'spring', damping: 24, stiffness: 160 } as any}
        className="bg-[#f8f9fa] dark:bg-zinc-900 p-4 rounded-2xl mb-5 border border-[#e2dfe1] dark:border-zinc-800"
      >
        <View className="flex-row items-center justify-between mb-2">
          <View className="bg-zinc-200/80 dark:bg-zinc-800 border border-zinc-300/60 dark:border-zinc-700 px-2.5 py-1 rounded-lg flex-row items-center">
            <Calendar
              size={12}
              color={isDark ? '#a1a1aa' : '#71717a'}
              weight="bold"
            />
            <Text className="text-[11px] font-sans-bold text-[#71717a] dark:text-zinc-300 ml-1.5">
              {data.todayName} • Descanso
            </Text>
          </View>

          <View className="w-10 h-10 rounded-xl bg-zinc-200/70 dark:bg-zinc-800 items-center justify-center">
            <Barbell
              size={20}
              color={isDark ? '#a1a1aa' : '#71717a'}
              weight="bold"
            />
          </View>
        </View>

        <Text className="text-lg font-outfit-extrabold text-[#1b1b1d] dark:text-white">
          Dia de Recuperação
        </Text>

        {data.nextWorkout ? (
          <Text className="text-xs font-sans-medium text-[#71717a] dark:text-zinc-400 mt-1">
            Próximo treino:{' '}
            <Text className="font-sans-bold text-[#1b1b1d] dark:text-zinc-200">
              {data.nextWorkout.workout.title}
            </Text>{' '}
            ({data.nextWorkout.isTomorrow ? 'Amanhã' : data.nextWorkout.dayName})
          </Text>
        ) : (
          <Text className="text-xs font-sans-medium text-[#71717a] dark:text-zinc-400 mt-1">
            Sem treino fixo para hoje. Aproveite para descansar.
          </Text>
        )}

        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => router.push('/(aluno)/(tabs)/my-workouts' as any)}
          className="mt-3 pt-3 border-t border-[#e2dfe1] dark:border-zinc-800 flex-row items-center justify-between"
        >
          <Text className="text-xs font-sans-bold text-[#59C83A]">
            Ver minhas fichas disponíveis
          </Text>
          <CaretRight size={15} color="#59C83A" weight="bold" />
        </TouchableOpacity>
      </MotiView>
    );
  }

  // 4. ESTADO PRINCIPAL: TREINO DE HOJE DISPONÍVEL
  const activeWorkout =
    data.todayWorkouts[selectedIndex] || data.todayWorkouts[0];

  return (
    <MotiView
      from={{ opacity: 0, translateY: 8 }}
      animate={{ opacity: 1, translateY: 0 }}
      transition={{ type: 'spring', damping: 24, stiffness: 160 } as any}
      className="bg-[#f8f9fa] dark:bg-zinc-900 p-4 rounded-2xl mb-5 border border-[#59C83A]/40"
    >
      <View className="flex-row items-center justify-between mb-2.5">
        <View className="bg-[#59C83A]/15 border border-[#59C83A]/30 px-2.5 py-1 rounded-lg flex-row items-center">
          <Calendar size={12} color="#59C83A" weight="bold" />
          <Text className="text-[11px] font-sans-bold text-[#59C83A] ml-1.5">
            Treino de Hoje • {data.todayName}
          </Text>
        </View>

        <View className="w-10 h-10 rounded-xl bg-[#59C83A]/10 items-center justify-center border border-[#59C83A]/30">
          <Barbell size={20} color="#59C83A" weight="bold" />
        </View>
      </View>

      {/* Seletor rápido caso o aluno tenha mais de 1 treino marcado no mesmo dia */}
      {data.todayWorkouts.length > 1 && (
        <View className="flex-row flex-wrap gap-2 mb-2.5">
          {data.todayWorkouts.map((item, idx) => {
            const isSelected = idx === selectedIndex;
            return (
              <TouchableOpacity
                key={item.id}
                onPress={() => setSelectedIndex(idx)}
                activeOpacity={0.8}
                className={`px-3 py-1 rounded-lg border ${
                  isSelected
                    ? 'bg-[#59C83A] border-[#59C83A]'
                    : 'bg-white dark:bg-zinc-800 border-[#e2dfe1] dark:border-zinc-700'
                }`}
              >
                <Text
                  className={`text-[11px] font-sans-bold ${
                    isSelected
                      ? 'text-white'
                      : 'text-[#71717a] dark:text-zinc-300'
                  }`}
                  numberOfLines={1}
                >
                  {item.title}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <Text
        className="text-lg font-outfit-extrabold text-[#1b1b1d] dark:text-white"
        numberOfLines={2}
      >
        {activeWorkout.title}
      </Text>

      <Text
        className="text-xs font-sans-medium text-[#71717a] dark:text-zinc-400 mt-0.5 mb-3.5"
        numberOfLines={1}
      >
        {activeWorkout.subtitle} •{' '}
        {activeWorkout.type === 'prescribed'
          ? activeWorkout.personalName
            ? `Personal: ${activeWorkout.personalName}`
            : 'Ficha do Personal'
          : 'Treino Personalizado'}
      </Text>

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => handleStartWorkout(activeWorkout)}
        className="bg-[#59C83A] py-3.5 rounded-xl flex-row items-center justify-center"
      >
        <Play size={16} color="#FFFFFF" weight="fill" />
        <Text className="text-white font-sans-bold text-xs ml-2">
          Iniciar Treino Agora
        </Text>
      </TouchableOpacity>
    </MotiView>
  );
}