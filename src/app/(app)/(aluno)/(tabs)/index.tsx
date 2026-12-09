// ============================================================================
// DOCUMENTAÇÃO: TELA INICIAL / HOME (ÁREA DO ALUNO) OTIMIZADA SEM WATERFALL
// ============================================================================
// Monta os cards de Treino do Dia e Ofensiva imediatamente em paralelo com os
// dados da Home, usando sessão local (getSession) e queries paralelas.
// ============================================================================

import React from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CaretRight } from "phosphor-react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MotiView } from "moti";
import { Image } from "expo-image";

import { supabase } from "@/lib/supabase";
import { sanitizeInput } from "@/lib/security";
import { Skeleton } from "@/components/SkeletonLoading";
import { TodayWorkoutHeroCard } from "@/components/TodayWorkoutHeroCard";
import { StreakBadgeCard } from "@/components/StreakBadgeCard";

interface Category {
  id: string;
  title: string;
  image_url?: string;
}

interface StudentHomeData {
  userName: string;
  categories: Category[];
}

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?q=80&w=600";

function CategoriesGridSkeleton() {
  return (
    <View className="flex-row flex-wrap justify-between">
      {Array.from({ length: 6 }).map((_, index) => (
        <View
          key={`home-category-skeleton-${index}`}
          style={{ width: "48.5%" }}
          className="mb-3"
        >
          <Skeleton width="100%" height={128} borderRadius={16} />
        </View>
      ))}
    </View>
  );
}

/**
 * Busca o primeiro nome do aluno e as categorias em paralelo usando a sessão local
 */
async function fetchStudentHomeData(): Promise<StudentHomeData> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const userId = session?.user?.id;

  const profilePromise = userId
    ? supabase
        .from("profiles")
        .select("full_name")
        .eq("id", userId)
        .maybeSingle()
    : Promise.resolve({ data: null, error: null });

  const categoriesPromise = supabase
    .from("categories")
    .select("id, title, image_url")
    .order("title", { ascending: true });

  const [profileRes, categoriesRes] = await Promise.all([
    profilePromise,
    categoriesPromise,
  ]);

  let userName = "Atleta";
  const rawFullName = profileRes.data?.full_name;
  if (rawFullName && rawFullName.trim() !== "") {
    const cleanFullName = sanitizeInput(rawFullName).trim();
    userName = cleanFullName.split(" ")[0] || "Atleta";
  }

  return {
    userName,
    categories: (categoriesRes.data || []) as Category[],
  };
}

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  const {
    data,
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["student-home-data"],
    queryFn: fetchStudentHomeData,
  });

  const userName = data?.userName || "Atleta";
  const categories = data?.categories || [];
  const safeTopPadding = Math.max(insets?.top || 0, 16);

  return (
    <View
      className="flex-1 bg-[#f8f9fa] dark:bg-zinc-950 px-4"
      style={{ paddingTop: safeTopPadding }}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              void refetch();
              void queryClient.invalidateQueries({ queryKey: ["student-streak"] });
              void queryClient.invalidateQueries({ queryKey: ["today-workout-hero"] });
            }}
            tintColor="#59C83A"
            colors={["#59C83A"]}
          />
        }
      >
        {/* 1. CABEÇALHO ANIMADO */}
        <MotiView
          from={{ opacity: 0, translateY: -10 }}
          animate={{ opacity: 1, translateY: 0 }}
          transition={{
            type: "spring",
            damping: 18,
            stiffness: 120,
          } as any}
          className="my-3"
        >
          <Text className="text-xl font-outfit text-[#1b1b1d] dark:text-white tracking-tight">
            Treino Pesado Academia
          </Text>
          {isLoading ? (
            <View className="mt-1">
              <Skeleton width={130} height={14} borderRadius={4} />
            </View>
          ) : (
            <Text className="text-xs font-sans-semibold text-[#71717a] dark:text-zinc-400 mt-0.5">
              Bem-vindo, {userName}!
            </Text>
          )}
        </MotiView>

        {/* 2. CARD HERO TREINO DE HOJE (MONTA IMEDIATAMENTE) */}
        <TodayWorkoutHeroCard />

        {/* 3. CARD DE OFENSIVA SEMANAL + ESCUDO DE DESCANSO (MONTA IMEDIATAMENTE) */}
        <StreakBadgeCard />

        {/* TÍTULO DA SEÇÃO */}
        <Text className="text-sm font-outfit text-[#1b1b1d] dark:text-white mb-3">
          Grupos Musculares
        </Text>

        {/* 4. GRADE DE CATEGORIAS */}
        {isLoading ? (
          <CategoriesGridSkeleton />
        ) : (
          <View className="flex-row flex-wrap justify-between">
            {categories.map((category, index) => (
              <MotiView
                key={category.id}
                from={{ opacity: 0, translateY: 16, scale: 0.95 }}
                animate={{ opacity: 1, translateY: 0, scale: 1 }}
                transition={{
                  type: "spring",
                  damping: 16,
                  stiffness: 110,
                  mass: 0.8,
                  delay: index * 40,
                } as any}
                style={{ width: "48.5%" }}
                className="mb-3"
              >
                <TouchableOpacity
                  onPress={() =>
                    router.push({
                      pathname: "/(aluno)/category/[id]" as any,
                      params: { id: category.id, title: category.title },
                    })
                  }
                  activeOpacity={0.8}
                  className="h-32 rounded-2xl overflow-hidden border border-[#e2dfe1] dark:border-zinc-800 bg-zinc-900 relative"
                >
                  <Image
                    source={{ uri: category.image_url || FALLBACK_IMAGE }}
                    contentFit="cover"
                    transition={200}
                    style={{
                      position: "absolute",
                      width: "100%",
                      height: "100%",
                      opacity: 0.65,
                    }}
                  />

                  <View className="flex-1 justify-end p-3 bg-black/30">
                    <Text
                      className="text font-outfit text-white"
                      numberOfLines={1}
                    >
                      {category.title}
                    </Text>
                    <View className="flex-row items-center mt-0.5">
                      <Text className="text-[10px] font-sans-bold text-white/80 mr-1">
                        Ver treinos
                      </Text>
                      <CaretRight size={10} color="#FFFFFF" weight="bold" />
                    </View>
                  </View>
                </TouchableOpacity>
              </MotiView>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}