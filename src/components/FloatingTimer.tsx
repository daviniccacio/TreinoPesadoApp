// ============================================================================
// DOCUMENTAÇÃO: FLOATING TIMER COM ANEL DE PROGRESSO (RING TIMER)
// ============================================================================
// Componente flutuante arrastável com encaixe nos cantos, abertura em 1 toque,
// preservação do lado em que foi aberto ao fechar, anel SVG em #59C83A e visibilidade
// mantida ao navegar para outros exercícios diferentes do timer ativo.
// ============================================================================

import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  useColorScheme,
  PanResponder,
  Animated,
  Dimensions,
} from 'react-native';
import { useSegments, useGlobalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import {
  Timer as TimerIcon,
  Play,
  Pause,
  ArrowCounterClockwise,
  Plus,
  X,
  Check,
} from 'phosphor-react-native';
import { MotiView, AnimatePresence } from 'moti';
import { useTimer } from '../context/TimerContext';

type DockSide = 'left' | 'right';

function formatShortTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  if (minutes === 0) return `${seconds}s`;
  if (seconds === 0) return `${minutes}m`;
  return `${minutes}m${seconds}s`;
}

export function FloatingTimer() {
  const {
    timeLeft,
    targetTime,
    isRunning,
    exerciseId,
    exerciseName,
    pauseTimer,
    resumeTimer,
    resetTimer,
    addSeconds,
  } = useTimer();

  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [isCompleted, setIsCompleted] = useState<boolean>(false);

  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const insets = useSafeAreaInsets();
  const segments = useSegments();
  const params = useGlobalSearchParams<{ id?: string }>();

  // Só oculta o flutuante se o usuário estiver na tela do MESMO exercício dono do timer
  const isExerciseDetailScreen = segments.includes('exercise');
  const isViewingActiveExercise =
    isExerciseDetailScreen && (!exerciseId || params.id === exerciseId);

  const shouldShow = targetTime > 0 && !isViewingActiveExercise;

  // Configuração do anel SVG de progresso
  const ringSize = 80;
  const strokeWidth = 5;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = targetTime > 0 ? Math.max(0, Math.min(1, timeLeft / targetTime)) : 0;
  const strokeDashoffset = circumference * (1 - progress);

  // Limites seguros da tela
  const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
  const horizontalMargin = 20;
  const minX = horizontalMargin;
  const collapsedWidth = ringSize;
  const expandedWidth = 340;
  const maxXCollapsed = Math.max(minX, screenWidth - collapsedWidth - horizontalMargin);
  const maxXExpanded = Math.max(minX, screenWidth - expandedWidth - horizontalMargin);

  const activeHeight = isExpanded ? 68 : ringSize;
  const minY = Math.max(insets.top, 16) + 12;
  const maxY = Math.max(minY, screenHeight - Math.max(insets.bottom, 12) - 76 - activeHeight);

  // Mantém explicitamente o lado definido (padrão: direita)
  const dockSideRef = useRef<DockSide>('right');
  const pan = useRef(new Animated.ValueXY({ x: maxXCollapsed, y: maxY })).current;
  const currentPos = useRef({ x: maxXCollapsed, y: maxY });
  const isDraggingRef = useRef(false);

  // Sempre que expandir ou recolher, mantém exatamente o lado definido em dockSideRef
  useEffect(() => {
    const targetMaxX = isExpanded ? maxXExpanded : maxXCollapsed;
    const snappedX = dockSideRef.current === 'left' ? minX : targetMaxX;
    const clampedY = Math.min(Math.max(currentPos.current.y, minY), maxY);

    currentPos.current = { x: snappedX, y: clampedY };

    Animated.spring(pan, {
      toValue: { x: snappedX, y: clampedY },
      useNativeDriver: false,
      friction: 7,
      tension: 120,
    }).start();
  }, [isExpanded, maxXCollapsed, maxXExpanded, maxY, minX, minY]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) =>
        Math.abs(gestureState.dx) > 8 || Math.abs(gestureState.dy) > 8,
      onPanResponderGrant: () => {
        isDraggingRef.current = false;
        pan.setOffset({ x: currentPos.current.x, y: currentPos.current.y });
        pan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: (_, gestureState) => {
        if (Math.abs(gestureState.dx) > 8 || Math.abs(gestureState.dy) > 8) {
          isDraggingRef.current = true;
        }
        Animated.event([null, { dx: pan.x, dy: pan.y }], {
          useNativeDriver: false,
        })(_, gestureState);
      },
      onPanResponderRelease: (_, gestureState) => {
        pan.flattenOffset();
        const wasDrag =
          isDraggingRef.current ||
          Math.abs(gestureState.dx) > 8 ||
          Math.abs(gestureState.dy) > 8;

        if (!wasDrag) {
          isDraggingRef.current = false;
          return;
        }

        const currentWidth = isExpanded ? expandedWidth : collapsedWidth;
        const targetMaxX = isExpanded ? maxXExpanded : maxXCollapsed;
        const rawX = currentPos.current.x + gestureState.dx;
        const rawY = currentPos.current.y + gestureState.dy;

        const centerX = rawX + currentWidth / 2;
        const nextSide: DockSide = centerX < screenWidth / 2 ? 'left' : 'right';
        dockSideRef.current = nextSide;

        const snapX = nextSide === 'left' ? minX : targetMaxX;
        const snapY = Math.min(Math.max(rawY, minY), maxY);

        currentPos.current = { x: snapX, y: snapY };
        Animated.spring(pan, {
          toValue: { x: snapX, y: snapY },
          useNativeDriver: false,
          friction: 7,
          tension: 110,
        }).start(() => {
          isDraggingRef.current = false;
        });
      },
      onPanResponderTerminate: () => {
        pan.flattenOffset();
        isDraggingRef.current = false;
      },
    })
  ).current;

  useEffect(() => {
    if (timeLeft > 0) {
      setIsCompleted(false);
    }
  }, [timeLeft]);

  useEffect(() => {
    if (targetTime > 0 && timeLeft === 0 && !isRunning && !isCompleted) {
      setIsCompleted(true);
    }
  }, [timeLeft, targetTime, isRunning, isCompleted]);

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout> | null = null;

    if (isCompleted) {
      timeout = setTimeout(() => {
        setIsCompleted(false);
        setIsExpanded(false);
        resetTimer();
      }, 1500);
    }

    return () => {
      if (timeout) clearTimeout(timeout);
    };
  }, [isCompleted]);

  if (!shouldShow) return null;

  return (
    <Animated.View
      {...panResponder.panHandlers}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        zIndex: 50,
        transform: pan.getTranslateTransform(),
      }}
    >
      <AnimatePresence exitBeforeEnter>
        {isCompleted ? (
          <MotiView
            key="ring-done"
            from={{ scale: 0.75, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.75, opacity: 0 }}
            transition={{ type: 'spring', damping: 16, stiffness: 200 } as any}
            className="w-20 h-20 rounded-full bg-[#59C83A] items-center justify-center shadow-2xl border-2 border-emerald-400"
          >
            <Check size={34} color="#FFFFFF" weight="bold" />
          </MotiView>
        ) : !isExpanded ? (
          <TouchableOpacity
            onPress={() => {
              if (!isDraggingRef.current) setIsExpanded(true);
            }}
            activeOpacity={0.85}
            style={{ width: ringSize, height: ringSize }}
            className="rounded-full bg-white dark:bg-zinc-900 items-center justify-center shadow-2xl"
          >
            <Svg
              width={ringSize}
              height={ringSize}
              style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}
            >
              <Circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                stroke={isDark ? '#27272a' : '#e2dfe1'}
                strokeWidth={strokeWidth}
                fill="none"
              />
              <Circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                stroke="#59C83A"
                strokeWidth={strokeWidth}
                strokeDasharray={`${circumference} ${circumference}`}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                fill="none"
              />
            </Svg>

            <TimerIcon size={16} color="#59C83A" weight="bold" />
            <Text className="text-[#1b1b1d] dark:text-white font-outfit-extrabold text-sm mt-0.5">
              {formatShortTime(timeLeft)}
            </Text>
          </TouchableOpacity>
        ) : (
          <View
            style={{ width: expandedWidth }}
            className="bg-white dark:bg-zinc-900 px-4 py-3.5 rounded-3xl flex-row items-center justify-between border-2 border-[#e2dfe1] dark:border-zinc-800 shadow-2xl"
          >
            <TouchableOpacity
              onPress={() => {
                if (!isDraggingRef.current) setIsExpanded(false);
              }}
              activeOpacity={0.7}
              className="flex-row items-center flex-1 mr-3"
            >
              <View className="w-8 h-8 rounded-full bg-[#f8f9fa] dark:bg-zinc-800 items-center justify-center mr-2.5 border border-[#e2dfe1] dark:border-zinc-700">
                <X size={14} color={isDark ? '#a1a1aa' : '#71717a'} weight="bold" />
              </View>
              <View className="flex-1">
                <Text
                  className="text-[#1b1b1d] dark:text-white font-outfit-extrabold text-sm"
                  numberOfLines={1}
                >
                  {exerciseName || 'Descanso'}
                </Text>
                <Text className="text-[#59C83A] font-sans-bold text-sm">
                  {formatShortTime(timeLeft)}
                </Text>
              </View>
            </TouchableOpacity>

            <View className="flex-row items-center gap-2">
              <TouchableOpacity
                onPress={() => addSeconds(30)}
                className="bg-[#59C83A]/15 border border-[#59C83A]/40 px-2.5 py-1.5 rounded-2xl flex-row items-center"
              >
                <Plus size={14} color="#59C83A" weight="bold" />
                <Text className="text-xs font-sans-bold text-[#59C83A] ml-0.5">30s</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={resetTimer}
                className="w-9 h-9 rounded-2xl bg-[#f8f9fa] dark:bg-zinc-800 items-center justify-center border border-[#e2dfe1] dark:border-zinc-700"
              >
                <ArrowCounterClockwise
                  size={16}
                  color={isDark ? '#ffffff' : '#1b1b1d'}
                  weight="bold"
                />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={isRunning ? pauseTimer : resumeTimer}
                className="bg-[#59C83A] w-10 h-10 rounded-2xl items-center justify-center shadow-md"
              >
                {isRunning ? (
                  <Pause size={18} color="#ffffff" weight="bold" />
                ) : (
                  <Play size={18} color="#ffffff" weight="bold" />
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}
      </AnimatePresence>
    </Animated.View>
  );
}