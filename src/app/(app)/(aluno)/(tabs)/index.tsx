// ============================================================================
// DOCUMENTAÇÃO: TELA INICIAL / HOME (ÁREA DO ALUNO) COM SKELETON
// ============================================================================
// Apresenta a saudação personalizada ao aluno, card de ofensiva semanal,
// treino do dia e a grade de grupos musculares com esqueletos de carregamento.
// ============================================================================

import React from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  useColorScheme,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Plus, CaretRight } from "phosphor-react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MotiView } from "moti";
import { Image } from "expo-image";

import { supabase } from "@/lib/supabase";
import { sanitizeInput } from "@/lib/security"; // 🟢 Importação do módulo de sanitização
import { Skeleton } from "@/components/SkeletonLoading";
import { TodayWorkoutHeroCard } from "@/components/TodayWorkoutHeroCard";
import { StreakBadgeCard } from "@/components/StreakBadgeCard";

// --- TIPAGENS DE DADOS ---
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

// 🟢 SUBCOMPONENTE DE SKELETON PARA A HOME DO ALUNO
function StudentHomeSkeleton() {
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}>
      {/* Skeleton do Cabeçalho */}
      <View className="my-3">
        <Skeleton width={180} height={22} borderRadius={6} className="mb-2" />
        <Skeleton width={120} height={14} borderRadius={4} />
      </View>

      {/* Skeleton do Banner "Montar Meu Treino" */}
      <Skeleton width="100%" height={68} borderRadius={16} className="mb-5" />

      {/* Skeleton do Título da Seção */}
      <Skeleton width={140} height={18} borderRadius={6} className="mb-3" />

      {/* Skeleton da Grade de Categorias em 2 colunas */}
      <View className="flex-row flex-wrap justify-between">
        {Array.from({ length: 6 }).map((_, index) => (
          <View key={`home-category-skeleton-${index}`} style={{ width: "48.5%" }} className="mb-3">
            <Skeleton width="100%" height={128} borderRadius={16} />
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

/**
 * Busca o primeiro nome do aluno e as categorias cadastradas no Supabase
 */
async function fetchStudentHomeData(): Promise<StudentHomeData> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let userName = "Atleta";

  if (user) {
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      console.log("Erro ao buscar perfil do aluno:", error.message);
    }

    if (profile?.full_name && profile.full_name.trim() !== "") {
      const cleanFullName = sanitizeInput(profile.full_name).trim();
      userName = cleanFullName.split(" ")[0] || "Atleta";
    }
  }

  const { data: categoriesData } = await supabase
    .from("categories")
    .select("*")
    .order("title", { ascending: true });

  return {
    userName,
    categories: (categoriesData || []) as Category[],
  };
}

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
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
      {isLoading ? (
        <StudentHomeSkeleton />
      ) : (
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
            <Text className="text-xs font-sans-semibold text-[#71717a] dark:text-zinc-400 mt-0.5">
              Bem-vindo, {userName}!
            </Text>
          </MotiView>

          {/* 3. CARD HERO TREINO DE HOJE */}
          <TodayWorkoutHeroCard />
          {/* 2. CARD DE OFENSIVA SEMANAL + ESCUDO DE DESCANSO */}
          <StreakBadgeCard />


          {/* TÍTULO DA SEÇÃO */}
          <Text className="text-sm font-outfit text-[#1b1b1d] dark:text-white mb-3">
            Grupos Musculares
          </Text>

          {/* 4. GRADE DE CATEGORIAS */}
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
        </ScrollView>
      )}
    </View>
  );
}