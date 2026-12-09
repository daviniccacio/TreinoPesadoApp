// ============================================================================
// DOCUMENTAÇÃO: TELA DE CRIAÇÃO / EDIÇÃO DE TREINO CUSTOMIZADO (MULTI-DIAS)
// ============================================================================
// Permite ao aluno criar ou editar uma ficha personalizada escolhendo um ou
// MÚLTIPLOS dias da semana com busca de exercícios sem acentos, proteção de
// dados, catálogo cacheado e sincronização completa de cache.
// ============================================================================

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  useColorScheme,
  Modal,
  FlatList,
  TouchableWithoutFeedback,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter, useNavigation } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArrowLeft,
  Plus,
  Trash,
  Check,
  Barbell,
  MagnifyingGlass,
  X,
  Calendar,
  Target,
} from "phosphor-react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { MotiView } from "moti";

import { supabase } from "@/lib/supabase";
import { getExerciseGif } from "@/lib/exerciseGifs";
import { CustomModal } from "@/components/CustomModal";
import { Skeleton } from "@/components/SkeletonLoading";
import { sanitizeInput } from "@/lib/security";
import { matchesNormalizedText } from "@/utils/textNormalize";

const DAYS_OF_WEEK = [
  "Livre",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
];

const DAY_SHORT_LABELS: Record<string, string> = {
  Livre: "Livre",
  Segunda: "Seg",
  Terça: "Ter",
  Quarta: "Qua",
  Quinta: "Qui",
  Sexta: "Sex",
};

function CreateWorkoutSkeleton() {
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
      <Skeleton width={120} height={14} borderRadius={4} className="mb-2" />
      <Skeleton width="100%" height={52} borderRadius={16} className="mb-4" />

      <Skeleton width={160} height={14} borderRadius={4} className="mb-2" />
      <Skeleton width="100%" height={48} borderRadius={16} className="mb-4" />

      <Skeleton width={180} height={14} borderRadius={4} className="mb-2" />
      <View className="flex-row gap-2 mb-6">
        <Skeleton width={70} height={32} borderRadius={12} />
        <Skeleton width={70} height={32} borderRadius={12} />
        <Skeleton width={70} height={32} borderRadius={12} />
        <Skeleton width={70} height={32} borderRadius={12} />
      </View>

      <View className="flex-row justify-between items-center mb-4">
        <Skeleton width={140} height={20} borderRadius={6} />
        <Skeleton width={90} height={32} borderRadius={12} />
      </View>

      {Array.from({ length: 3 }).map((_, index) => (
        <View
          key={`workout-skeleton-${index}`}
          className="bg-[#f8f9fa] dark:bg-zinc-900 p-4 rounded-2xl mb-3 border border-[#e2dfe1] dark:border-zinc-800"
        >
          <View className="mb-3">
            <Skeleton width={80} height={12} borderRadius={4} className="mb-1.5" />
            <Skeleton width="60%" height={18} borderRadius={6} />
          </View>
          <View className="flex-row justify-between gap-2">
            <Skeleton width="30%" height={40} borderRadius={12} />
            <Skeleton width="30%" height={40} borderRadius={12} />
            <Skeleton width="30%" height={40} borderRadius={12} />
          </View>
        </View>
      ))}

      <Skeleton width="100%" height={52} borderRadius={16} className="mt-4" />
    </ScrollView>
  );
}

function formatCategoryLabel(rawCategory?: string): string {
  if (!rawCategory) return "Geral";
  const normalized = rawCategory.trim().toLowerCase();

  const mapLabels: Record<string, string> = {
    todos: "Todos",
    biceps: "Bíceps",
    triceps: "Tríceps",
    abdomen: "Abdômen",
    gluteo: "Glúteos",
    ombros: "Ombros",
    pernas: "Pernas",
    costas: "Costas",
    peito: "Peitoral",
    cardio: "Cardio",
    alongamento: "Alongamento",
  };

  if (mapLabels[normalized]) return mapLabels[normalized];

  return rawCategory.charAt(0).toUpperCase() + rawCategory.slice(1).toLowerCase();
}

interface ExerciseOption {
  id: string;
  name: string;
  category_id: string;
  gif_key?: string;
}

interface SelectedExercise {
  exercise_id: string;
  name: string;
  category_id: string;
  sets: string;
  reps: string;
  weight: string;
  gif_key?: string;
}

interface ShowAlertModalOptions {
  title: string;
  message: string;
  type?: "success" | "danger" | "info";
  confirmText?: string;
  cancelText?: string;
  showCancelButton?: boolean;
  onConfirm?: () => void;
}

function serializeFormSnapshot(
  title: string,
  description: string,
  days: string[],
  exercises: SelectedExercise[]
): string {
  return JSON.stringify({
    title: title.trim(),
    description: description.trim(),
    days,
    exercises: exercises.map((e) => ({
      exercise_id: e.exercise_id,
      sets: e.sets.trim(),
      reps: e.reps.trim(),
      weight: e.weight.trim(),
    })),
  });
}

async function fetchExercisesCatalog(): Promise<ExerciseOption[]> {
  const { data, error } = await supabase
    .from("exercises")
    .select("id, name, category_id, gif_key")
    .order("name", { ascending: true });

  if (error) throw new Error(error.message);
  return data || [];
}

export default function CreateOrEditWorkoutScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const queryClient = useQueryClient();

  const { planId } = useLocalSearchParams<{ planId?: string }>();
  const isEditing = !!planId;

  // ESTADOS DO FORMULÁRIO
  const [workoutTitle, setWorkoutTitle] = useState("");
  const [workoutDescription, setWorkoutDescription] = useState("");
  const [selectedDays, setSelectedDays] = useState<string[]>(["Livre"]);
  const [selectedExercises, setSelectedExercises] = useState<SelectedExercise[]>([]);

  const [isLoadingWorkout, setIsLoadingWorkout] = useState(isEditing);
  const [isSaving, setIsSaving] = useState(false);
  const isSavedRef = useRef(false);

  // Snapshot inicial para detectar alterações reais (evita alerta falso no modo edição)
  const [initialSnapshot, setInitialSnapshot] = useState<string>(() =>
    serializeFormSnapshot("", "", ["Livre"], [])
  );

  // ESTADOS DO MODAL DE SELEÇÃO DE EXERCÍCIOS
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>("TODOS");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [expandedModalExerciseId, setExpandedModalExerciseId] = useState<string | null>(null);

  const [modalConfig, setModalConfig] = useState<{
    visible: boolean;
    title: string;
    message: string;
    type: "success" | "danger" | "info";
    confirmText: string;
    cancelText: string;
    showCancelButton: boolean;
    onConfirm: () => void;
  }>({
    visible: false,
    title: "",
    message: "",
    type: "info",
    confirmText: "Entendi",
    cancelText: "Cancelar",
    showCancelButton: false,
    onConfirm: () => {},
  });

  function showAlertModal({
    title,
    message,
    type = "info",
    confirmText = "Entendi",
    cancelText = "Cancelar",
    showCancelButton = false,
    onConfirm,
  }: ShowAlertModalOptions) {
    setModalConfig({
      visible: true,
      title,
      message,
      type,
      confirmText,
      cancelText,
      showCancelButton,
      onConfirm: () => {
        setModalConfig((prev) => ({ ...prev, visible: false }));
        if (onConfirm) onConfirm();
      },
    });
  }

  // Catálogo de exercícios cacheado via React Query (carrega sob demanda ao abrir o modal)
  const {
    data: availableExercises = [],
    isLoading: isLoadingAvailable,
    isError: isExercisesError,
  } = useQuery({
    queryKey: ["exercises-catalog"],
    queryFn: fetchExercisesCatalog,
    enabled: isModalOpen,
    staleTime: 1000 * 60 * 15,
  });

  useEffect(() => {
    if (isExercisesError && isModalOpen) {
      showAlertModal({
        title: "Erro",
        message: "Não foi possível carregar a lista de exercícios.",
        type: "danger",
      });
    }
  }, [isExercisesError, isModalOpen]);

  // FUNÇÃO DE ALTERNÂNCIA (TOGGLE) DE MULTI-DIAS
  function handleToggleDay(day: string) {
    if (day === "Livre") {
      setSelectedDays(["Livre"]);
      return;
    }

    setSelectedDays((prev) => {
      const filtered = prev.filter((d) => d !== "Livre");

      if (filtered.includes(day)) {
        const next = filtered.filter((d) => d !== day);
        return next.length === 0 ? ["Livre"] : next;
      } else {
        return [...filtered, day];
      }
    });
  }

  const isFormDirty = useMemo(() => {
    if (isLoadingWorkout) return false;
    const currentSnapshot = serializeFormSnapshot(
      workoutTitle,
      workoutDescription,
      selectedDays,
      selectedExercises
    );
    return currentSnapshot !== initialSnapshot;
  }, [
    isLoadingWorkout,
    workoutTitle,
    workoutDescription,
    selectedDays,
    selectedExercises,
    initialSnapshot,
  ]);

  useEffect(() => {
    const unsubscribe = (navigation as any).addListener("beforeRemove", (e: any) => {
      if (!isFormDirty || isSavedRef.current) {
        return;
      }

      e.preventDefault();

      showAlertModal({
        title: "Descartar alterações? ⚠️",
        message:
          "Você possui exercícios ou informações preenchidas. Se sair agora, todas as alterações serão perdidas.",
        type: "danger",
        confirmText: "Sair sem Salvar",
        cancelText: "Continuar Editando",
        showCancelButton: true,
        onConfirm: () => {
          (navigation as any).dispatch(e.data.action);
        },
      });
    });

    return unsubscribe;
  }, [navigation, isFormDirty]);

  // CARREGAMENTO DOS DADOS PARA EDIÇÃO
  useEffect(() => {
    async function loadWorkoutForEditing() {
      if (!planId) return;

      try {
        setIsLoadingWorkout(true);

        const { data, error } = await supabase
          .from("custom_workouts")
          .select(`
            id,
            title,
            description,
            day_of_week,
            custom_workout_exercises (
              id,
              sets,
              reps,
              weight,
              exercise_id,
              exercises (
                id,
                name,
                category_id,
                gif_key
              )
            )
          `)
          .eq("id", planId)
          .single();

        if (error) throw new Error(error.message);

        if (data) {
          const loadedTitle = data.title || "";
          const loadedDescription = data.description || "";

          let loadedDays = ["Livre"];
          if (data.day_of_week) {
            const daysArray = data.day_of_week
              .split(",")
              .map((d: string) => d.trim())
              .filter((d: string) => DAYS_OF_WEEK.includes(d));
            if (daysArray.length > 0) loadedDays = daysArray;
          }

          const formattedExercises: SelectedExercise[] = (
            data.custom_workout_exercises || []
          ).map((item: any) => ({
            exercise_id: item.exercises?.id || item.exercise_id,
            name: item.exercises?.name || "Exercício",
            category_id: item.exercises?.category_id || "GERAL",
            sets: String(item.sets || "3"),
            reps: String(item.reps || "10"),
            weight: String(item.weight || "0kg"),
            gif_key: item.exercises?.gif_key || null,
          }));

          setWorkoutTitle(loadedTitle);
          setWorkoutDescription(loadedDescription);
          setSelectedDays(loadedDays);
          setSelectedExercises(formattedExercises);
          setInitialSnapshot(
            serializeFormSnapshot(
              loadedTitle,
              loadedDescription,
              loadedDays,
              formattedExercises
            )
          );
        }
      } catch (err: any) {
        showAlertModal({
          title: "Erro ao carregar treino",
          message: err.message || "Não foi possível carregar os dados.",
          type: "danger",
        });
      } finally {
        setIsLoadingWorkout(false);
      }
    }

    loadWorkoutForEditing();
  }, [planId]);

  function handleOpenAddExerciseModal() {
    setExpandedModalExerciseId(null);
    setSelectedCategory("TODOS");
    setSearchQuery("");
    setIsModalOpen(true);
  }

  const categoriesList = useMemo(() => {
    const rawCategories = availableExercises
      .map((item) => item.category_id)
      .filter(Boolean);
    const uniqueCategories = Array.from(new Set(rawCategories.map((c) => c.trim()))).sort();
    return ["TODOS", ...uniqueCategories];
  }, [availableExercises]);

  // FILTRAGEM COM BUSCA SANITIZADA E NORMALIZADA (SEM ACENTOS / CASE-INSENSITIVE)
  const filteredExercises = useMemo(() => {
    const cleanSearch = sanitizeInput(searchQuery);

    return availableExercises.filter((item) => {
      const matchesCategory =
        selectedCategory === "TODOS" ||
        item.category_id?.toLowerCase().trim() === selectedCategory.toLowerCase().trim();

      const matchesSearch = matchesNormalizedText(item.name, cleanSearch);

      return matchesCategory && matchesSearch;
    });
  }, [availableExercises, selectedCategory, searchQuery]);

  const handleSelectExercise = useCallback((exercise: ExerciseOption) => {
    setSelectedExercises((prev) => {
      const alreadyExists = prev.some((e) => e.exercise_id === exercise.id);

      if (alreadyExists) {
        setExpandedModalExerciseId((curr) => (curr === exercise.id ? null : curr));
        return prev.filter((e) => e.exercise_id !== exercise.id);
      }

      setExpandedModalExerciseId(exercise.id);
      return [
        ...prev,
        {
          exercise_id: exercise.id,
          name: exercise.name,
          category_id: exercise.category_id,
          sets: "3",
          reps: "10",
          weight: "0kg",
          gif_key: exercise.gif_key,
        },
      ];
    });
  }, []);

  function handleUpdateExerciseField(
    index: number,
    field: "sets" | "reps" | "weight",
    value: string
  ) {
    const cleanVal = sanitizeInput(value);
    setSelectedExercises((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: cleanVal };
      return updated;
    });
  }

  function handleRemoveExercise(index: number) {
    setSelectedExercises((prev) => prev.filter((_, i) => i !== index));
  }

  const renderModalExerciseItem = useCallback(
    ({ item }: { item: ExerciseOption }) => {
      const isAdded = selectedExercises.some((e) => e.exercise_id === item.id);
      const isGifExpanded = expandedModalExerciseId === item.id;

      return (
        <View
          className={`p-3.5 rounded-2xl border mb-2.5 overflow-hidden ${
            isAdded
              ? "bg-[#59C83A]/10 border-[#59C83A]"
              : "bg-[#f8f9fa] dark:bg-zinc-950 border-[#e2dfe1] dark:border-zinc-800"
          }`}
        >
          <TouchableOpacity
            onPress={() => handleSelectExercise(item)}
            activeOpacity={0.7}
            className="flex-row justify-between items-center"
          >
            <View className="flex-1 mr-2">
              <Text className="text-xs font-sans-bold text-[#59C83A]">
                {formatCategoryLabel(item.category_id)}
              </Text>
              <Text className="text-sm font-outfit text-[#1b1b1d] dark:text-white">
                {item.name}
              </Text>
            </View>

            {isAdded ? (
              <View className="bg-[#59C83A] p-2 rounded-xl">
                <Check size={16} color="#ffffff" weight="bold" />
              </View>
            ) : (
              <View className="bg-[#59C83A]/10 p-2 rounded-xl border border-[#59C83A]/30">
                <Plus size={18} color="#59C83A" weight="bold" />
              </View>
            )}
          </TouchableOpacity>

          {isGifExpanded && (
            <MotiView
              from={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: "timing", duration: 200 } as any}
              className="w-full h-52 bg-white dark:bg-zinc-900 rounded-xl overflow-hidden mt-3 border border-[#e2dfe1] dark:border-zinc-800 items-center justify-center"
            >
              <Image
                source={getExerciseGif(item.gif_key)}
                style={{ width: "100%", height: "100%" }}
                contentFit="contain"
                autoplay={true}
              />
            </MotiView>
          )}
        </View>
      );
    },
    [selectedExercises, expandedModalExerciseId, handleSelectExercise]
  );

  // ENVIANDO DIAS FORMATADOS E INVALIDANDO TODOS OS CACHES DEPENDENTES
  async function handleSaveWorkout() {
    const cleanTitle = sanitizeInput(workoutTitle);
    const cleanDescription = sanitizeInput(workoutDescription);
    const formattedDaysString = selectedDays.join(", ");

    if (!cleanTitle) {
      showAlertModal({
        title: "Campo Obrigatório",
        message: "Por favor, informe o nome do treino.",
        type: "info",
      });
      return;
    }

    if (selectedExercises.length === 0) {
      showAlertModal({
        title: "Nenhum Exercício",
        message: "Adicione pelo menos um exercício ao seu treino.",
        type: "info",
      });
      return;
    }

    try {
      setIsSaving(true);
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const userId = session?.user?.id;
      if (!userId) throw new Error("Sessão expirada. Faça login novamente.");

      let currentWorkoutId = planId;

      const payload = {
        title: cleanTitle,
        description: cleanDescription,
        day_of_week: formattedDaysString,
      };

      if (isEditing && planId) {
        const { error: updateError } = await supabase
          .from("custom_workouts")
          .update(payload)
          .eq("id", planId);

        if (updateError) {
          const { error: fallbackUpdateError } = await supabase
            .from("custom_workouts")
            .update({ title: cleanTitle, day_of_week: formattedDaysString })
            .eq("id", planId);

          if (fallbackUpdateError) throw new Error(fallbackUpdateError.message);
        }

        const { error: deleteError } = await supabase
          .from("custom_workout_exercises")
          .delete()
          .eq("custom_workout_id", planId);

        if (deleteError) {
          await supabase
            .from("custom_workout_exercises")
            .delete()
            .eq("workout_id", planId);
        }
      } else {
        let newWorkoutData = null;

        const fullInsert = await supabase
          .from("custom_workouts")
          .insert({
            ...payload,
            user_id: userId,
            student_id: userId,
          })
          .select("id")
          .single();

        if (fullInsert.error) {
          const fallbackInsert = await supabase
            .from("custom_workouts")
            .insert({
              title: cleanTitle,
              day_of_week: formattedDaysString,
              user_id: userId,
              student_id: userId,
            })
            .select("id")
            .single();

          if (fallbackInsert.error) throw new Error(fallbackInsert.error.message);
          newWorkoutData = fallbackInsert.data;
        } else {
          newWorkoutData = fullInsert.data;
        }

        currentWorkoutId = newWorkoutData.id;
      }

      if (currentWorkoutId) {
        const exercisesToInsert = selectedExercises.map((item) => ({
          custom_workout_id: currentWorkoutId,
          exercise_id: item.exercise_id,
          sets: parseInt(sanitizeInput(item.sets), 10) || 3,
          reps: sanitizeInput(item.reps) || "10",
          weight: sanitizeInput(item.weight) || "0kg",
        }));

        const { error: exercisesError } = await supabase
          .from("custom_workout_exercises")
          .insert(exercisesToInsert);

        if (exercisesError) {
          const fallbackToInsert = selectedExercises.map((item) => ({
            workout_id: currentWorkoutId,
            exercise_id: item.exercise_id,
            sets: parseInt(sanitizeInput(item.sets), 10) || 3,
            reps: sanitizeInput(item.reps) || "10",
            weight: sanitizeInput(item.weight) || "0kg",
          }));

          const { error: fallbackError } = await supabase
            .from("custom_workout_exercises")
            .insert(fallbackToInsert);

          if (fallbackError) {
            throw new Error(
              `Falha ao salvar exercícios: ${fallbackError.message}`
            );
          }
        }
      }

      // Invalidação sincronizada com Meus Treinos, Home e Modal de Detalhes
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["student-workouts"] }),
        queryClient.invalidateQueries({ queryKey: ["student-home-data"] }),
        queryClient.invalidateQueries({ queryKey: ["today-workout-hero"] }),
        queryClient.invalidateQueries({ queryKey: ["student-streak"] }),
        ...(planId
          ? [
              queryClient.invalidateQueries({
                queryKey: ["custom-workout-detail", planId],
              }),
              queryClient.invalidateQueries({
                queryKey: ["workout-details-exercises", planId, "custom"],
              }),
            ]
          : []),
      ]);

      isSavedRef.current = true;

      showAlertModal({
        title: "Sucesso! 🎉",
        message: isEditing
          ? "Seu treino foi atualizado com sucesso!"
          : "Seu novo treino foi criado com sucesso!",
        type: "success",
        showCancelButton: false,
        onConfirm: () => {
          router.replace("/(aluno)/(tabs)/my-workouts" as any);
        },
      });
    } catch (err: any) {
      showAlertModal({
        title: "Erro ao Salvar",
        message: err.message || "Ocorreu um erro inesperado.",
        type: "danger",
      });
    } finally {
      setIsSaving(false);
    }
  }

  const safeTopPadding = Math.max(insets?.top || 0, 16);
  const safeBottomPadding = Math.max(insets?.bottom || 0, 20);

  return (
    <View
      className="flex-1 bg-white dark:bg-zinc-950 px-5"
      style={{ paddingTop: safeTopPadding + 10 }}
    >
      <MotiView
        from={{ opacity: 0, translateY: -8 }}
        animate={{ opacity: 1, translateY: 0 }}
        transition={{
          type: "spring",
          damping: 24,
          stiffness: 160,
        } as any}
        className="flex-row items-center justify-between mb-5"
      >
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => router.back()}
          className="w-10 h-10 rounded-xl bg-[#f8f9fa] dark:bg-zinc-900 justify-center items-center border border-[#e2dfe1] dark:border-zinc-800"
        >
          <ArrowLeft size={20} color={isDark ? "#ffffff" : "#1b1b1d"} />
        </TouchableOpacity>

        <Text className="text-xl font-outfit-extrabold text-[#1b1b1d] dark:text-white">
          {isEditing ? "Editar Treino" : "Montar Novo Treino"}
        </Text>

        <View className="w-10" />
      </MotiView>

      {isLoadingWorkout ? (
        <CreateWorkoutSkeleton />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 24 + safeBottomPadding }}
        >
          <MotiView
            from={{ opacity: 0, translateY: 10 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{
              type: "spring",
              damping: 22,
              stiffness: 150,
              delay: 30,
            } as any}
          >
            <Text className="text-xs font-sans-bold text-[#71717a] dark:text-zinc-400 uppercase mb-1.5">
              Nome do Treino
            </Text>
            <TextInput
              className="bg-[#f8f9fa] dark:bg-zinc-900 border border-[#e2dfe1] dark:border-zinc-800 rounded-2xl px-4 py-3.5 text-base font-sans-medium text-[#1b1b1d] dark:text-white mb-4"
              placeholder="Ex: Treino A - Peito e Tríceps"
              placeholderTextColor={isDark ? "#71717a" : "#a1a1aa"}
              value={workoutTitle}
              onChangeText={setWorkoutTitle}
            />

            <View className="flex-row items-center mb-1.5">
              <Target size={14} color="#59C83A" weight="bold" />
              <Text className="text-xs font-sans-bold text-[#71717a] dark:text-zinc-400 uppercase ml-1">
                Propósito / Para que serve
              </Text>
            </View>
            <TextInput
              className="bg-[#f8f9fa] dark:bg-zinc-900 border border-[#e2dfe1] dark:border-zinc-800 rounded-2xl px-4 py-3 text-sm font-sans-medium text-[#1b1b1d] dark:text-white mb-4"
              placeholder="Ex: Hipertrofia de peitorais e ganho de força no tríceps"
              placeholderTextColor={isDark ? "#71717a" : "#a1a1aa"}
              value={workoutDescription}
              onChangeText={setWorkoutDescription}
            />

            <View className="flex-row items-center mb-2">
              <Calendar size={14} color="#59C83A" weight="bold" />
              <Text className="text-xs font-sans-bold text-[#71717a] dark:text-zinc-400 uppercase ml-1">
                Dia Sugerido / Frequência (Multi-Seleção)
              </Text>
            </View>

            {/* INTERFACE DE COMPONENTES CHIP EM LINHA ÚNICA */}
            <View className="flex-row items-center gap-1.5 mb-6">
              {DAYS_OF_WEEK.map((day) => {
                const isActive = selectedDays.includes(day);
                return (
                  <TouchableOpacity
                    key={day}
                    onPress={() => handleToggleDay(day)}
                    activeOpacity={0.7}
                    className={`flex-1 py-2.5 rounded-xl border items-center justify-center ${
                      isActive
                        ? "bg-[#59C83A] border-[#59C83A]"
                        : "bg-[#f8f9fa] dark:bg-zinc-900 border-[#e2dfe1] dark:border-zinc-800"
                    }`}
                  >
                    <Text
                      numberOfLines={1}
                      className={`text-xs font-sans-bold ${
                        isActive ? "text-white" : "text-[#71717a] dark:text-zinc-400"
                      }`}
                    >
                      {DAY_SHORT_LABELS[day] || day}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </MotiView>

          <MotiView
            from={{ opacity: 0, translateY: 10 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{
              type: "spring",
              damping: 22,
              stiffness: 150,
              delay: 60,
            } as any}
            className="flex-row items-center justify-between mb-3"
          >
            <Text className="text-base font-outfit-extrabold text-[#1b1b1d] dark:text-white">
              Exercícios ({selectedExercises.length})
            </Text>

            <TouchableOpacity
              onPress={handleOpenAddExerciseModal}
              className="bg-[#59C83A]/10 border border-[#59C83A]/30 px-3 py-1.5 rounded-xl flex-row items-center"
            >
              <Plus size={16} color="#59C83A" weight="bold" />
              <Text className="text-xs font-sans-bold text-[#59C83A] ml-1">
                Adicionar
              </Text>
            </TouchableOpacity>
          </MotiView>

          {selectedExercises.length === 0 ? (
            <MotiView
              from={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: "timing", duration: 250 } as any}
            >
              <TouchableOpacity
                onPress={handleOpenAddExerciseModal}
                className="bg-[#f8f9fa] dark:bg-zinc-900 p-8 rounded-2xl border border-dashed border-[#e2dfe1] dark:border-zinc-800 items-center mb-6"
              >
                <Barbell size={36} color={isDark ? "#71717a" : "#a1a1aa"} />
                <Text className="font-outfit text-[#1b1b1d] dark:text-white mt-2 text-sm">
                  Nenhum exercício adicionado
                </Text>
                <Text className="font-sans-medium text-[#71717a] dark:text-zinc-400 text-xs text-center mt-1">
                  Toque para escolher exercícios para o seu treino.
                </Text>
              </TouchableOpacity>
            </MotiView>
          ) : (
            selectedExercises.map((exercise, index) => (
              <MotiView
                key={`selected-${exercise.exercise_id}-${index}`}
                from={{ opacity: 0, translateY: 14, scale: 0.97 }}
                animate={{ opacity: 1, translateY: 0, scale: 1 }}
                transition={{
                  type: "spring",
                  damping: 22,
                  stiffness: 150,
                  delay: index * 40,
                } as any}
                className="bg-[#f8f9fa] dark:bg-zinc-900 p-4 rounded-2xl mb-3 border border-[#e2dfe1] dark:border-zinc-800"
              >
                <View className="flex-row items-center justify-between mb-3">
                  <View className="flex-1 mr-2">
                    <Text className="text-xs font-sans-bold text-[#59C83A]">
                      {formatCategoryLabel(exercise.category_id)}
                    </Text>
                    <Text className="text-base font-outfit text-[#1b1b1d] dark:text-white">
                      {exercise.name}
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={() => handleRemoveExercise(index)}
                    className="w-8 h-8 rounded-lg bg-red-500/10 items-center justify-center border border-red-500/20"
                  >
                    <Trash size={16} color="#ef4444" />
                  </TouchableOpacity>
                </View>

                <View className="flex-row justify-between gap-2">
                  <View className="flex-1">
                    <Text className="text-[10px] font-sans-bold text-[#71717a] dark:text-zinc-400 mb-1">
                      SÉRIES
                    </Text>
                    <TextInput
                      className="bg-white dark:bg-zinc-950 border border-[#e2dfe1] dark:border-zinc-800 rounded-xl px-3 py-2 text-center text-sm font-sans-bold text-[#1b1b1d] dark:text-white"
                      keyboardType="numeric"
                      value={exercise.sets}
                      onChangeText={(val) =>
                        handleUpdateExerciseField(index, "sets", val)
                      }
                    />
                  </View>

                  <View className="flex-1">
                    <Text className="text-[10px] font-sans-bold text-[#71717a] dark:text-zinc-400 mb-1">
                      REPS
                    </Text>
                    <TextInput
                      className="bg-white dark:bg-zinc-950 border border-[#e2dfe1] dark:border-zinc-800 rounded-xl px-3 py-2 text-center text-sm font-sans-bold text-[#1b1b1d] dark:text-white"
                      value={exercise.reps}
                      onChangeText={(val) =>
                        handleUpdateExerciseField(index, "reps", val)
                      }
                    />
                  </View>

                  <View className="flex-1">
                    <Text className="text-[10px] font-sans-bold text-[#71717a] dark:text-zinc-400 mb-1">
                      CARGA
                    </Text>
                    <TextInput
                      className="bg-white dark:bg-zinc-950 border border-[#e2dfe1] dark:border-zinc-800 rounded-xl px-3 py-2 text-center text-sm font-sans-bold text-[#1b1b1d] dark:text-white"
                      value={exercise.weight}
                      onChangeText={(val) =>
                        handleUpdateExerciseField(index, "weight", val)
                      }
                    />
                  </View>
                </View>
              </MotiView>
            ))
          )}

          <MotiView
            from={{ opacity: 0, translateY: 12 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{
              type: "spring",
              damping: 22,
              stiffness: 150,
              delay: 90,
            } as any}
          >
            <TouchableOpacity
              onPress={handleSaveWorkout}
              disabled={isSaving || selectedExercises.length === 0}
              className={`p-4 rounded-2xl flex-row items-center justify-center mt-4 ${
                selectedExercises.length === 0
                  ? "bg-[#e2dfe1] dark:bg-zinc-800"
                  : "bg-[#59C83A] shadow-sm"
              }`}
              activeOpacity={0.8}
            >
              {isSaving ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <Check
                    size={20}
                    color={
                      selectedExercises.length === 0
                        ? isDark
                          ? "#71717a"
                          : "#a1a1aa"
                        : "#FFFFFF"
                    }
                    weight="bold"
                  />
                  <Text
                    className={`font-outfit text-base ml-2 ${
                      selectedExercises.length === 0
                        ? "text-[#a1a1aa] dark:text-zinc-500"
                        : "text-white"
                    }`}
                  >
                    {isEditing ? "Salvar Alterações" : "Criar Treino"}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </MotiView>
        </ScrollView>
      )}

      {/* MODAL PARA SELEÇÃO DE EXERCÍCIOS */}
      <Modal
        visible={isModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setIsModalOpen(false)}
      >
        <TouchableWithoutFeedback onPress={() => setIsModalOpen(false)}>
          <View className="flex-1 bg-black/60 justify-end">
            <TouchableWithoutFeedback onPress={(e) => e.stopPropagation()}>
              <View className="bg-white dark:bg-zinc-900 rounded-t-3xl p-6 h-[85%] border-t border-[#e2dfe1] dark:border-zinc-800">
                <View className="flex-row items-center justify-between mb-4 pb-3 border-b border-[#e2dfe1] dark:border-zinc-800">
                  <View>
                    <Text className="text-lg font-outfit-extrabold text-[#1b1b1d] dark:text-white">
                      Selecione o Exercício
                    </Text>
                    <Text className="text-xs font-sans-bold text-[#59C83A]">
                      {selectedExercises.length} selecionado(s)
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={() => setIsModalOpen(false)}
                    className="bg-[#59C83A] px-4 py-2 rounded-xl"
                  >
                    <Text className="text-white font-sans-bold text-xs">Concluir</Text>
                  </TouchableOpacity>
                </View>

                <View className="flex-row items-center bg-[#f8f9fa] dark:bg-zinc-950 border border-[#e2dfe1] dark:border-zinc-800 rounded-xl px-3 py-2.5 mb-3">
                  <MagnifyingGlass size={18} color={isDark ? "#71717a" : "#a1a1aa"} />
                  <TextInput
                    className="flex-1 ml-2 text-sm font-sans-medium text-[#1b1b1d] dark:text-white"
                    placeholder="Buscar exercício pelo nome..."
                    placeholderTextColor={isDark ? "#71717a" : "#a1a1aa"}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                  />
                  {searchQuery.length > 0 && (
                    <TouchableOpacity onPress={() => setSearchQuery("")}>
                      <X size={16} color={isDark ? "#71717a" : "#a1a1aa"} />
                    </TouchableOpacity>
                  )}
                </View>

                <View className="mb-4">
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    {categoriesList.map((cat) => {
                      const isActive = selectedCategory === cat;
                      const displayLabel = cat === "TODOS" ? "Todos" : formatCategoryLabel(cat);

                      return (
                        <TouchableOpacity
                          key={cat}
                          onPress={() => setSelectedCategory(cat)}
                          className={`px-3.5 py-1.5 rounded-xl border ${
                            isActive
                              ? "bg-[#59C83A] border-[#59C83A]"
                              : "bg-[#f8f9fa] dark:bg-zinc-950 border-[#e2dfe1] dark:border-zinc-800"
                          }`}
                        >
                          <Text
                            className={`text-xs font-sans-bold ${
                              isActive
                                ? "text-white"
                                : "text-[#71717a] dark:text-zinc-400"
                            }`}
                          >
                            {displayLabel}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>

                {isLoadingAvailable ? (
                  <View className="flex-1 justify-center items-center">
                    <ActivityIndicator size="large" color="#59C83A" />
                  </View>
                ) : filteredExercises.length === 0 ? (
                  <View className="flex-1 justify-center items-center py-10">
                    <Barbell size={32} color={isDark ? "#71717a" : "#a1a1aa"} />
                    <Text className="text-[#71717a] dark:text-zinc-400 font-sans-medium text-sm mt-2">
                      Nenhum exercício encontrado.
                    </Text>
                  </View>
                ) : (
                  <FlatList
                    data={filteredExercises}
                    keyExtractor={(item) => item.id}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{ paddingBottom: safeBottomPadding }}
                    renderItem={renderModalExerciseItem}
                    initialNumToRender={10}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    removeClippedSubviews={Platform.OS === "android"}
                  />
                )}
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <CustomModal
        visible={modalConfig.visible}
        title={modalConfig.title}
        message={modalConfig.message}
        type={modalConfig.type}
        confirmText={modalConfig.confirmText}
        cancelText={modalConfig.cancelText}
        showCancelButton={modalConfig.showCancelButton}
        onConfirm={modalConfig.onConfirm}
        onClose={() => setModalConfig((prev) => ({ ...prev, visible: false }))}
      />
    </View>
  );
}