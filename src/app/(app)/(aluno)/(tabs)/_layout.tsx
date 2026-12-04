// ============================================================================
// DOCUMENTAÇÃO: NAVBAR FLUTUANTE DESLIZÁVEL (TOQUE + ARRASTO CONTÍNUO)
// ============================================================================
// Permite tocar diretamente ou segurar e deslizar o dedo entre todas as abas
// (Início -> Meus Treinos -> Histórico -> Perfil) com cápsula de vidro,
// barrinha indicadora inferior e sincronização instantânea com o tema.
// ============================================================================

import React, { useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  LayoutChangeEvent,
  PanResponder,
} from "react-native";
import { Tabs, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BlurView } from "expo-blur";
import {
  House,
  Barbell,
  ClockCounterClockwise,
  User,
} from "phosphor-react-native";
import { MotiView } from "moti";

import { useTheme } from "@/context/ThemeContext";

type CustomTabBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>
>[0];

function FloatingStudentTabBar(
  props: CustomTabBarProps & { isDark: boolean }
) {
  const { state, descriptors, isDark } = props;
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [innerWidth, setInnerWidth] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [dragCenterX, setDragCenterX] = useState(0);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  const startTouchXRef = useRef(0);
  const previewIndexRef = useRef<number | null>(null);
  const lastNavigatedIndexRef = useRef(state.index);

  const routeCount = state.routes.length;
  const tabWidth = routeCount > 0 && innerWidth > 0 ? innerWidth / routeCount : 0;
  const activeIndex = previewIndex !== null ? previewIndex : state.index;

  if (!isDragging && lastNavigatedIndexRef.current !== state.index) {
    lastNavigatedIndexRef.current = state.index;
  }

  function handleContainerLayout(event: LayoutChangeEvent) {
    const measuredWidth = event.nativeEvent.layout.width;
    if (measuredWidth > 0 && Math.abs(measuredWidth - innerWidth) > 0.5) {
      setInnerWidth(measuredWidth);
    }
  }

  function navigateToTabIndex(targetIndex: number) {
    const clampedIndex = Math.max(0, Math.min(routeCount - 1, targetIndex));
    const route = state.routes[clampedIndex];
    if (!route) return;

    if (
      lastNavigatedIndexRef.current === clampedIndex &&
      state.index === clampedIndex
    ) {
      return;
    }

    lastNavigatedIndexRef.current = clampedIndex;

    const targetPath =
      route.name === "index"
        ? "/(app)/(aluno)/(tabs)"
        : `/(app)/(aluno)/(tabs)/${route.name}`;

    router.navigate(targetPath as any);
  }

  const latestRef = useRef({
    innerWidth,
    tabWidth,
    routeCount,
    navigateToTabIndex,
  });
  latestRef.current = {
    innerWidth,
    tabWidth,
    routeCount,
    navigateToTabIndex,
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,

      onPanResponderGrant: (evt) => {
        const { innerWidth: w, tabWidth: tw, routeCount: count } = latestRef.current;
        if (w <= 0 || tw <= 0) return;

        const touchX = Math.max(0, Math.min(w - 1, evt.nativeEvent.locationX));
        startTouchXRef.current = touchX;

        const targetIdx = Math.max(0, Math.min(count - 1, Math.floor(touchX / tw)));
        previewIndexRef.current = targetIdx;

        setIsDragging(true);
        setDragCenterX(touchX);
        setPreviewIndex(targetIdx);
        latestRef.current.navigateToTabIndex(targetIdx);
      },

      onPanResponderMove: (_evt, gestureState) => {
        const { innerWidth: w, tabWidth: tw, routeCount: count } = latestRef.current;
        if (w <= 0 || tw <= 0) return;

        const currentX = Math.max(
          0,
          Math.min(w - 1, startTouchXRef.current + gestureState.dx)
        );
        const targetIdx = Math.max(0, Math.min(count - 1, Math.floor(currentX / tw)));

        setDragCenterX(currentX);

        if (previewIndexRef.current !== targetIdx) {
          previewIndexRef.current = targetIdx;
          setPreviewIndex(targetIdx);
          latestRef.current.navigateToTabIndex(targetIdx);
        }
      },

      onPanResponderRelease: (_evt, gestureState) => {
        const { innerWidth: w, tabWidth: tw, routeCount: count } = latestRef.current;
        if (w > 0 && tw > 0) {
          const finalX = Math.max(
            0,
            Math.min(w - 1, startTouchXRef.current + gestureState.dx)
          );
          const finalIdx = Math.max(0, Math.min(count - 1, Math.floor(finalX / tw)));
          latestRef.current.navigateToTabIndex(finalIdx);
        }

        previewIndexRef.current = null;
        setIsDragging(false);
        setPreviewIndex(null);
      },

      onPanResponderTerminate: () => {
        previewIndexRef.current = null;
        setIsDragging(false);
        setPreviewIndex(null);
      },
    })
  ).current;

  const maxTranslateX = Math.max(0, (routeCount - 1) * tabWidth);
  const pillTranslateX =
    isDragging && tabWidth > 0
      ? Math.max(0, Math.min(maxTranslateX, dragCenterX - tabWidth / 2))
      : activeIndex * tabWidth;

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        bottom: Math.max(insets.bottom, 12),
        left: 16,
        right: 16,
      }}
    >
      <View
        style={{
          height: 66,
          borderRadius: 28,
          overflow: "hidden",
          borderWidth: 1,
          borderColor: isDark
            ? "rgba(255, 255, 255, 0.09)"
            : "rgba(0, 0, 0, 0.07)",
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: isDark ? 0.38 : 0.1,
          shadowRadius: 16,
          elevation: 8,
        }}
      >
        {/* CAMADA 1: DESFOQUE REAL */}
        <BlurView
          intensity={isDark ? 55 : 75}
          tint={isDark ? "dark" : "light"}
          blurMethod="dimezisBlurView"
          style={StyleSheet.absoluteFill}
        />

        {/* CAMADA 2: TINT TRANSLÚCIDO */}
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: isDark
                ? "rgba(24, 24, 27, 0.80)"
                : "rgba(255, 255, 255, 0.86)",
            },
          ]}
        />

        {/* CAMADA 3: ÁREA INTERATIVA (TOQUE + ARRASTO HORIZONTAL) */}
        <View
          onLayout={handleContainerLayout}
          {...panResponder.panHandlers}
          className="flex-1 flex-row items-center mx-1.5 my-1.5 relative"
        >
          {/* CÁPSULA DESLIZANTE COM BARRINHA INFERIOR */}
          {tabWidth > 0 && (
            <MotiView
              pointerEvents="none"
              animate={{
                translateX: pillTranslateX,
                scale: isDragging ? 0.96 : 1,
              }}
              transition={
                (isDragging
                  ? { type: "timing", duration: 16 }
                  : {
                      type: "spring",
                      damping: 20,
                      stiffness: 195,
                      mass: 0.8,
                    }) as any
              }
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                bottom: 0,
                width: tabWidth,
              }}
              className="items-center justify-center px-1"
            >
              <View
                className={`w-full h-full rounded-[22px] items-center justify-end pb-1 border ${
                  isDark
                    ? "bg-[#59C83A]/15 border-[#59C83A]/30"
                    : "bg-[#59C83A]/12 border-[#59C83A]/25"
                }`}
              >
                {/* MICRO-BARRA VERDE NA PARTE DE BAIXO */}
                <View
                  style={{
                    shadowColor: "#59C83A",
                    shadowOffset: { width: 0, height: 0 },
                    shadowOpacity: 0.85,
                    shadowRadius: 4,
                  }}
                  className="w-6 h-[3px] rounded-full bg-[#59C83A]"
                />
              </View>
            </MotiView>
          )}

          {/* ÍCONES E RÓTULOS DAS ABAS */}
          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const label =
              typeof options.tabBarLabel === "string"
                ? options.tabBarLabel
                : options.title !== undefined
                ? options.title
                : route.name;

            const isFocused = activeIndex === index;
            const currentColor = isFocused
              ? "#59C83A"
              : isDark
              ? "#a1a1aa"
              : "#71717a";

            return (
              <View
                key={route.key}
                pointerEvents="none"
                style={tabWidth > 0 ? { width: tabWidth } : { flex: 1 }}
                className="h-full items-center justify-center z-10 pb-0.5"
              >
                <MotiView
                  animate={{
                    scale: isFocused ? 1.06 : 1,
                    translateY: isFocused ? -2 : 0,
                  }}
                  transition={{
                    type: "spring",
                    damping: 20,
                    stiffness: 220,
                  } as any}
                  className="items-center justify-center"
                >
                  {options.tabBarIcon?.({
                    focused: isFocused,
                    color: currentColor,
                    size: 21,
                  })}

                  <Text
                    numberOfLines={1}
                    style={{
                      fontFamily: "DMSans_700Bold",
                      color: currentColor,
                    }}
                    className="text-[10px] mt-0.5 tracking-tight"
                  >
                    {label}
                  </Text>
                </MotiView>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

export default function StudentTabsLayout() {
  const { isDark } = useTheme();

  return (
    <Tabs
      tabBar={(props) => <FloatingStudentTabBar {...props} isDark={isDark} />}
      screenOptions={{
        headerShown: false,
        animation: "fade",
        tabBarHideOnKeyboard: true,
        sceneStyle: {
          backgroundColor: isDark ? "#09090b" : "#f8f9fa",
        },
      }}
    >
      {/* 1. ABA INÍCIO */}
      <Tabs.Screen
        name="index"
        options={{
          title: "Início",
          tabBarIcon: ({ color, size, focused }) => (
            <House
              size={size}
              color={color as string}
              weight={focused ? "fill" : "regular"}
            />
          ),
        }}
      />

      {/* 2. ABA MEUS TREINOS */}
      <Tabs.Screen
        name="my-workouts"
        options={{
          title: "Meus Treinos",
          tabBarIcon: ({ color, size, focused }) => (
            <Barbell
              size={size}
              color={color as string}
              weight={focused ? "fill" : "regular"}
            />
          ),
        }}
      />

      {/* 3. ABA HISTÓRICO */}
      <Tabs.Screen
        name="history"
        options={{
          title: "Histórico",
          tabBarIcon: ({ color, size, focused }) => (
            <ClockCounterClockwise
              size={size}
              color={color as string}
              weight={focused ? "fill" : "regular"}
            />
          ),
        }}
      />

      {/* 4. ABA PERFIL */}
      <Tabs.Screen
        name="profile"
        options={{
          title: "Perfil",
          tabBarIcon: ({ color, size, focused }) => (
            <User
              size={size}
              color={color as string}
              weight={focused ? "fill" : "regular"}
            />
          ),
        }}
      />
    </Tabs>
  );
}