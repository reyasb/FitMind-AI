import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  addMeasurementRecord,
  addWeightHistoryEntry,
  createEmptyWeeklySteps,
  createHabitRecord,
  createNutritionLog,
  createRecipeDoc,
  deleteAssistantConversationDoc,
  deleteHabitRecord,
  deleteNutritionLogDoc,
  deleteRecipeDoc,
  deleteWorkoutRecord,
  deriveWeeklyStepsFromDailyLogs,
  loadFullUserWorkspace,
  loginWithEmail,
  loginWithGoogle,
  logoutUser,
  registerWithEmail,
  reloadCurrentUser,
  resendVerificationEmail,
  resetUserPassword,
  saveFitnessOnboarding,
  saveOnboardingDraftDoc,
  saveWorkoutRecord,
  subscribeAssistantConversations,
  updateHabitRecord,
  updateNutritionLogDoc,
  updateRecipeDoc,
  updateUserProfile,
  updateUserTrainingPlan,
  updateWorkoutRecord,
  upsertAssistantConversationDoc,
  upsertDailyHealthLog,
} from '../services/firebaseService';
import {
  getDayShortFromLocalIso,
  getLocalDateIso,
  isValidIsoDate,
} from '../lib/dateUtils';
import {
  mergeRecordsByIdIdempotent,
  normalizeLegacyLocalProgressPhoto,
  normalizeLegacyNutritionLog,
  normalizeLegacyWorkoutRecord,
  recalculateWorkoutMetrics,
} from '../lib/dataMigration';
import { buildUserRecipeObject } from '../lib/recipeNutritionEngine';
import { RecipeDraftInput, UserRecipe } from '../types/recipeLibrary';
import {
  calculatePersonalizedTargets,
  ftInToCm,
  generatePersonalizedHabits,
  generatePersonalizedWeekPlan,
  lbToKg,
  recommendSplitForProfile,
} from '../lib/fitnessEngine';
import {
  createDefaultBlankProfile,
  createEmptyOnboardingDraft,
  createInitialConversation,
  createStarterNotifications,
  DEFAULT_PLANNER_CONFIG,
} from '../data/demoData';
import {
  AppNotification,
  AppRoute,
  AssistantConversation,
  CompletedWorkoutRecord,
  DailyHabit,
  DailyHealthLogRecord,
  FoodLogItem,
  MeasurementRecord,
  ModuleId,
  OnboardingDraft,
  PersonalizedTargets,
  PlannedExercise,
  ProgressPhoto,
  SleepEntry,
  ToastMessage,
  TrackedExercise,
  UserProfile,
  WaterEntry,
  WeightHistoryEntry,
  WorkoutDayPlan,
  WorkoutPlannerConfig,
} from '../types/fitness';

export const ROUTE_TO_MODULE: Partial<Record<AppRoute, ModuleId>> = {
  '/dashboard': 'dashboard',
  '/workout-planner': 'workout-planner',
  '/nutrition': 'nutrition-planner',
  '/ai-assistant': 'ai-assistant',
  '/transformation': 'body-transformation',
  '/workout-tracker': 'workout-tracker',
  '/health-habits': 'health-habits',
  '/analytics': 'ai-analytics',
  '/profile': 'profile',
};

export const MODULE_TO_ROUTE: Record<ModuleId, AppRoute> = {
  dashboard: '/dashboard',
  'workout-planner': '/workout-planner',
  'nutrition-planner': '/nutrition',
  'ai-assistant': '/ai-assistant',
  'body-transformation': '/transformation',
  'workout-tracker': '/workout-tracker',
  'health-habits': '/health-habits',
  'ai-analytics': '/analytics',
  profile: '/profile',
};

export const LOCKED_ROUTES_BEFORE_ONBOARDING: AppRoute[] = [
  '/workout-planner',
  '/nutrition',
  '/ai-assistant',
  '/transformation',
  '/workout-tracker',
  '/health-habits',
  '/analytics',
];

const PUBLIC_ROUTES: AppRoute[] = ['/', '/login', '/signup', '/forgot-password'];

function normalizeRoute(pathname: string): AppRoute {
  const valid: AppRoute[] = [
    '/',
    '/login',
    '/signup',
    '/forgot-password',
    '/onboarding',
    '/dashboard',
    '/workout-planner',
    '/nutrition',
    '/ai-assistant',
    '/transformation',
    '/workout-tracker',
    '/health-habits',
    '/analytics',
    '/profile',
  ];
  return (valid.includes(pathname as AppRoute) ? pathname : '/') as AppRoute;
}

function buildTrackerFromDay(day?: WorkoutDayPlan): {
  title: string;
  exercises: TrackedExercise[];
} {
  if (!day || day.exercises.length === 0) {
    return { title: 'Custom Training Session', exercises: [] };
  }
  return {
    title: day.title,
    exercises: day.exercises.map((ex) => {
      const parsedReps = parseInt(ex.reps, 10) || 10;
      return {
        id: `tr-${ex.id}`,
        name: ex.name,
        muscleGroup: ex.muscleGroup,
        restSeconds: ex.restSeconds || 90,
        notes: ex.notes,
        sets: Array.from({ length: ex.sets }, (_, idx) => ({
          setNumber: idx + 1,
          weightKg: ex.suggestedWeightKg,
          reps: parsedReps,
          completed: false,
        })),
      };
    }),
  };
}

function extractReadableCloudError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
    return 'Permission denied while accessing your cloud workspace. Please ensure your email is verified and try again.';
  }
  if (raw.includes('offline') || raw.includes('network') || raw.includes('unavailable')) {
    return 'Unable to reach Cloud Firestore. Please check your internet connection and retry.';
  }
  return 'Could not sync your FitMind AI cloud data. Please try again.';
}

interface WorkspaceState {
  onboardingCompleted: boolean;
  onboardingStep: number;
  onboardingDraft: OnboardingDraft;
  profile: UserProfile;
  targets: PersonalizedTargets;
  plannerConfig: WorkoutPlannerConfig;
  weekPlan: WorkoutDayPlan[];
  foodLogs: FoodLogItem[];
  weightHistory: WeightHistoryEntry[];
  measurements: MeasurementRecord[];
  progressPhotos: ProgressPhoto[];
  activeSessionTitle: string;
  trackerExercises: TrackedExercise[];
  workoutHistory: CompletedWorkoutRecord[];
  waterGoalMl: number;
  waterEntries: WaterEntry[];
  sleepGoalHours: number;
  sleepEntries: SleepEntry[];
  stepsToday: number;
  stepGoal: number;
  weeklySteps: Array<{ day: string; steps: number }>;
  dailyHealthLogsByDate: Record<string, DailyHealthLogRecord>;
  recoveryNote: string;
  habits: DailyHabit[];
  recipes: UserRecipe[];
  favoriteFoodIds: string[];
  conversations: AssistantConversation[];
  notifications: AppNotification[];
}

function createBlankWorkspace(name = 'FitMind Athlete', email = '', avatarUrl = ''): WorkspaceState {
  const profile = createDefaultBlankProfile(name, email, avatarUrl);
  const targets = calculatePersonalizedTargets(profile);
  return {
    onboardingCompleted: false,
    onboardingStep: 0,
    onboardingDraft: createEmptyOnboardingDraft(name),
    profile,
    targets,
    plannerConfig: DEFAULT_PLANNER_CONFIG,
    weekPlan: [],
    foodLogs: [],
    weightHistory: [],
    measurements: [],
    progressPhotos: [],
    activeSessionTitle: 'Scheduled Workout',
    trackerExercises: [],
    workoutHistory: [],
    waterGoalMl: 2500,
    waterEntries: [],
    sleepGoalHours: 7.5,
    sleepEntries: [],
    stepsToday: 0,
    stepGoal: 8500,
    weeklySteps: createEmptyWeeklySteps(),
    dailyHealthLogsByDate: {},
    recoveryNote: '',
    habits: [],
    recipes: [],
    favoriteFoodIds: [],
    conversations: createInitialConversation(profile),
    notifications: createStarterNotifications(false, profile),
  };
}

interface FitMindContextValue extends WorkspaceState {
  // Auth & cloud sync status
  authReady: boolean;
  authUser: FirebaseUser | null;
  emailVerified: boolean;
  cloudLoading: boolean;
  cloudError: string | null;
  retryCloudSync: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (fullName: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshEmailVerification: () => Promise<boolean>;
  signOutUser: () => Promise<void>;

  // Navigation & Access Control
  route: AppRoute;
  navigate: (to: AppRoute) => void;
  navigateToModule: (moduleId: ModuleId) => void;
  isModuleUnlocked: (moduleId: ModuleId) => boolean;
  lockedModalOpen: boolean;
  lockedModuleName: string;
  openLockedModal: (moduleName?: string) => void;
  closeLockedModal: () => void;

  // Onboarding
  saveOnboardingDraft: (draft: OnboardingDraft) => Promise<void>;
  completeOnboarding: (draft: OnboardingDraft) => Promise<void>;
  reopenOnboardingWizard: () => void;

  // Toasts
  toasts: ToastMessage[];
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;

  // Profile & units
  updateProfile: (updated: UserProfile) => Promise<void>;
  formatWeight: (kg: number) => string;
  formatHeight: (cm: number) => string;
  weightUnit: string;
  profileCompletionPct: number;

  // Workout Planner
  updatePlannerConfig: (cfg: WorkoutPlannerConfig) => void;
  regenerateWeekPlan: (cfg?: WorkoutPlannerConfig) => void;
  updateWeekPlan: (plan: WorkoutDayPlan[]) => void;
  loadDayIntoTracker: (day: WorkoutDayPlan) => void;

  // Nutrition
  nutritionSchemaRulePending: boolean;
  addFoodLog: (item: Omit<FoodLogItem, 'id'>) => void;
  addFoodLogsBatch: (items: Array<Omit<FoodLogItem, 'id'>>) => Promise<void>;
  updateFoodLog: (item: FoodLogItem) => void;
  deleteFoodLog: (id: string) => void;
  getNutritionTotalsForDate: (dateIso: string) => {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
  };
  dailyNutritionTotals: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
  };

  // Personal Food & Recipe Library (users/{uid}/recipes)
  recipesRulePending: boolean;
  saveRecipe: (draft: RecipeDraftInput) => Promise<UserRecipe | null>;
  updateRecipe: (recipeId: string, draft: RecipeDraftInput) => Promise<UserRecipe | null>;
  deleteRecipe: (recipeId: string) => Promise<void>;
  duplicateRecipe: (recipeId: string) => Promise<UserRecipe | null>;
  toggleFavoriteRecipe: (recipeId: string) => Promise<void>;
  toggleFavoriteFood: (foodId: string) => void;

  // Transformation & Local-Only Check-In Photos (zero Firebase Storage dependency)
  addMeasurement: (entry: Omit<MeasurementRecord, 'id'>) => void;
  addProgressPhoto: (photo: Omit<ProgressPhoto, 'id'>) => void;
  deleteProgressPhoto: (id: string) => void;

  // Workout Tracker (detailed history, edit & delete)
  workoutsRulePending: boolean;
  setTrackerExercises: React.Dispatch<React.SetStateAction<TrackedExercise[]>>;
  addExerciseToTracker: (exercise: PlannedExercise) => void;
  removeExerciseFromTracker: (exerciseId: string) => void;
  completeWorkoutSession: (durationMin: number, notes?: string) => CompletedWorkoutRecord;
  updateWorkoutSession: (record: CompletedWorkoutRecord) => Promise<void>;
  deleteWorkoutSession: (workoutId: string) => Promise<void>;

  // Health & Habits (date-based daily history)
  selectedHealthDate: string;
  setSelectedHealthDate: (dateIso: string) => void;
  healthSchemaRulePending: boolean;
  waterTotalMl: number;
  addWaterEntry: (amountMl: number) => void;
  removeWaterEntry: (id: string) => void;
  setWaterGoalMl: (goalMl: number) => void;
  addSleepEntry: (entry: Omit<SleepEntry, 'id'>) => void;
  setSleepGoalHours: (hours: number) => void;
  updateStepsToday: (steps: number) => void;
  setStepGoal: (goal: number) => void;
  updateRecoveryNote: (note: string) => void;
  toggleHabit: (id: string) => void;
  getHabitCompletedForDate: (habitId: string, dateIso?: string) => boolean;
  addHabit: (name: string, category: string, targetLabel: string) => void;
  updateHabit: (id: string, name: string, targetLabel: string) => void;
  deleteHabit: (id: string) => void;
  recoveryEstimateScore: number;

  // Assistant
  conversationsRulePending: boolean;
  setConversations: React.Dispatch<React.SetStateAction<AssistantConversation[]>>;
  saveConversationToCloud: (conversation: AssistantConversation) => Promise<void>;
  deleteConversation: (conversationId: string) => Promise<void>;

  // Notifications
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;
}

const FitMindContext = createContext<FitMindContextValue | null>(null);

export const FitMindProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? normalizeRoute(window.location.pathname) : '/'
  );
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [recipesRulePending, setRecipesRulePending] = useState(false);
  const [conversationsRulePending, setConversationsRulePending] = useState(false);
  const [nutritionSchemaRulePending, setNutritionSchemaRulePending] = useState(false);
  const [workoutsRulePending, setWorkoutsRulePending] = useState(false);
  const [healthSchemaRulePending, setHealthSchemaRulePending] = useState(false);
  const [selectedHealthDate, setSelectedHealthDateState] = useState<string>(() => getLocalDateIso());
  const [state, setState] = useState<WorkspaceState>(() => createBlankWorkspace());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [lockedModalOpen, setLockedModalOpen] = useState(false);
  const [lockedModuleName, setLockedModuleName] = useState('This module');

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const openLockedModal = useCallback((moduleName = 'This module') => {
    setLockedModuleName(moduleName);
    setLockedModalOpen(true);
  }, []);

  const closeLockedModal = useCallback(() => {
    setLockedModalOpen(false);
  }, []);

  const isModuleUnlocked = useCallback(
    (moduleId: ModuleId) => {
      if (moduleId === 'dashboard' || moduleId === 'profile') return true;
      return state.onboardingCompleted;
    },
    [state.onboardingCompleted]
  );

  const navigate = useCallback(
    (to: AppRoute) => {
      if (
        authUser &&
        emailVerified &&
        !state.onboardingCompleted &&
        LOCKED_ROUTES_BEFORE_ONBOARDING.includes(to)
      ) {
        openLockedModal(to.replace('/', '').replace(/-/g, ' '));
        if (window.location.pathname !== '/dashboard') {
          window.history.pushState({}, '', '/dashboard');
        }
        setRoute('/dashboard');
        return;
      }

      if (window.location.pathname !== to) {
        window.history.pushState({}, '', to);
      }
      setRoute(to);
      window.scrollTo({ top: 0, behavior: 'instant' });
    },
    [authUser, emailVerified, state.onboardingCompleted, openLockedModal]
  );

  const navigateToModule = useCallback(
    (moduleId: ModuleId) => {
      if (!authUser) {
        navigate('/login');
        return;
      }
      if (!isModuleUnlocked(moduleId)) {
        const pretty = moduleId.replace(/-/g, ' ');
        openLockedModal(pretty.charAt(0).toUpperCase() + pretty.slice(1));
        return;
      }
      navigate(MODULE_TO_ROUTE[moduleId]);
    },
    [authUser, isModuleUnlocked, navigate, openLockedModal]
  );

  useEffect(() => {
    const onPop = () => setRoute(normalizeRoute(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Legacy device-local progress photo storage scoped by authenticated UID
  const loadLocalPhotos = (uid: string): ProgressPhoto[] => {
    try {
      const raw = window.localStorage.getItem(`fitmind_photos_${uid}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown[];
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((item) => normalizeLegacyLocalProgressPhoto(item))
        .filter((item): item is ProgressPhoto => item !== null);
    } catch {
      return [];
    }
  };

  const saveLocalPhotos = (uid: string, photos: ProgressPhoto[]) => {
    try {
      window.localStorage.setItem(`fitmind_photos_${uid}`, JSON.stringify(photos));
    } catch {
      // ignore localStorage quota limits
    }
  };

  // UID-scoped workout details fallback cache (used only while deployed rules reject exercises/notes)
  type StoredWorkoutDetailsEntry = {
    exercises?: TrackedExercise[];
    notes?: string;
    patched?: Partial<CompletedWorkoutRecord>;
  };

  const loadLocalWorkoutDetails = (uid: string): Record<string, StoredWorkoutDetailsEntry> => {
    try {
      const raw = window.localStorage.getItem(`fitmind_workout_details_${uid}`);
      return raw ? (JSON.parse(raw) as Record<string, StoredWorkoutDetailsEntry>) : {};
    } catch {
      return {};
    }
  };

  const saveLocalWorkoutDetails = (
    uid: string,
    map: Record<string, StoredWorkoutDetailsEntry>
  ) => {
    try {
      window.localStorage.setItem(`fitmind_workout_details_${uid}`, JSON.stringify(map));
    } catch {
      // ignore localStorage quota limits
    }
  };

  // Device-local RAG provenance cache scoped strictly by authenticated UID
  type StoredNutritionMetaEntry = {
    fiberG?: number;
    servingUnit?: string;
    servingWeightGrams?: number;
    sourceName?: string;
    sourceReference?: string;
    dataType?: FoodLogItem['dataType'];
    confidence?: FoodLogItem['confidence'];
    loggedAt?: string;
    provenance?: FoodLogItem['provenance'];
  };

  const loadLocalNutritionMeta = (uid: string): Record<string, StoredNutritionMetaEntry> => {
    try {
      const raw = window.localStorage.getItem(`fitmind_nutrition_meta_${uid}`);
      return raw ? (JSON.parse(raw) as Record<string, StoredNutritionMetaEntry>) : {};
    } catch {
      return {};
    }
  };

  const saveLocalNutritionMeta = (
    uid: string,
    meta: Record<string, StoredNutritionMetaEntry>
  ) => {
    try {
      window.localStorage.setItem(`fitmind_nutrition_meta_${uid}`, JSON.stringify(meta));
    } catch {
      // ignore localStorage quota limits
    }
  };

  // UID-scoped local recipe mirror & image thumbnail store (keeps Firestore docs compact and resilient)
  const loadLocalRecipes = (uid: string): UserRecipe[] => {
    try {
      const raw = window.localStorage.getItem(`fitmind_recipes_${uid}`);
      return raw ? (JSON.parse(raw) as UserRecipe[]) : [];
    } catch {
      return [];
    }
  };

  const saveLocalRecipes = (uid: string, recipes: UserRecipe[]) => {
    try {
      window.localStorage.setItem(`fitmind_recipes_${uid}`, JSON.stringify(recipes));
    } catch {
      // ignore localStorage quota limits
    }
  };

  const loadLocalRecipeImages = (uid: string): Record<string, string> => {
    try {
      const raw = window.localStorage.getItem(`fitmind_recipe_images_${uid}`);
      return raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      return {};
    }
  };

  const saveLocalRecipeImages = (uid: string, map: Record<string, string>) => {
    try {
      window.localStorage.setItem(`fitmind_recipe_images_${uid}`, JSON.stringify(map));
    } catch {
      // ignore localStorage quota limits
    }
  };

  const loadLocalFavoriteFoods = (uid: string): string[] => {
    try {
      const raw = window.localStorage.getItem(`fitmind_favorite_foods_${uid}`);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  };

  const saveLocalFavoriteFoods = (uid: string, ids: string[]) => {
    try {
      window.localStorage.setItem(`fitmind_favorite_foods_${uid}`, JSON.stringify(ids));
    } catch {
      // ignore localStorage quota limits
    }
  };

  // UID-scoped local conversation fallback (used only while proposed assistantConversations rules are pending deployment)
  const loadLocalConversations = (uid: string): AssistantConversation[] => {
    try {
      const raw = window.localStorage.getItem(`fitmind_conversations_v1_${uid}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as AssistantConversation[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const saveLocalConversations = (uid: string, list: AssistantConversation[]) => {
    try {
      window.localStorage.setItem(`fitmind_conversations_v1_${uid}`, JSON.stringify(list.slice(0, 25)));
    } catch {
      // ignore localStorage quota limits
    }
  };

  // Hydrate authenticated & verified user workspace from Cloud Firestore
  const hydrateWorkspace = useCallback(async (user: FirebaseUser) => {
    if (!user.emailVerified) {
      setCloudLoading(false);
      setCloudError(null);
      return;
    }

    setCloudLoading(true);
    setCloudError(null);

    try {
      const workspace = await loadFullUserWorkspace();
      const firstActiveDay = workspace.weekPlan.find((d) => !d.isRestDay);
      const trackerSeed = buildTrackerFromDay(firstActiveDay);
      const cachedMeta = loadLocalNutritionMeta(user.uid);
      const hydratedFoodLogs = workspace.foodLogs.map((log) =>
        normalizeLegacyNutritionLog(log, cachedMeta[log.id])
      );

      const cachedWorkoutDetails = loadLocalWorkoutDetails(user.uid);
      const hydratedWorkouts = workspace.workoutHistory.map((w) => {
        const cached = cachedWorkoutDetails[w.id];
        const merged = cached?.patched ? { ...w, ...cached.patched } : w;
        return normalizeLegacyWorkoutRecord(merged, cached);
      });

      const localRecipeImages = loadLocalRecipeImages(user.uid);
      const localRecipes = loadLocalRecipes(user.uid);
      const mergedRecipes = workspace.recipesRulePending
        ? localRecipes
        : mergeRecordsByIdIdempotent(workspace.recipes, localRecipes);

      // Idempotent non-destructive sync of any local-only recipes once rules allow Firestore writes
      if (!workspace.recipesRulePending && localRecipes.length > 0) {
        const cloudRecipeIds = new Set(workspace.recipes.map((r) => r.id));
        const unsynced = localRecipes.filter((r) => !cloudRecipeIds.has(r.id));
        for (const r of unsynced) {
          void createRecipeDoc(r).catch(() => {});
        }
      }

      const hydratedRecipes = mergedRecipes.map((r) => ({
        ...r,
        imageUrl: r.imageUrl || localRecipeImages[r.id] || '',
      }));
      setRecipesRulePending(workspace.recipesRulePending);

      const localConversations = loadLocalConversations(user.uid);
      const loadedConversations = workspace.conversationsRulePending
        ? localConversations
        : mergeRecordsByIdIdempotent(workspace.conversations, localConversations);
      const hydratedConversations =
        loadedConversations.length > 0
          ? loadedConversations
          : createInitialConversation(workspace.profile);
      setConversationsRulePending(workspace.conversationsRulePending);

      const hydratedPhotos = loadLocalPhotos(user.uid);

      const todayIso = getLocalDateIso();
      setSelectedHealthDateState(todayIso);

      setState({
        onboardingCompleted: workspace.onboardingCompleted,
        onboardingStep: workspace.onboardingStep,
        onboardingDraft: workspace.onboardingDraft,
        profile: workspace.profile,
        targets: workspace.targets,
        plannerConfig: workspace.plannerConfig,
        weekPlan: workspace.weekPlan,
        foodLogs: hydratedFoodLogs,
        weightHistory: workspace.weightHistory,
        measurements: workspace.measurements,
        progressPhotos: hydratedPhotos,
        activeSessionTitle: trackerSeed.title,
        trackerExercises: trackerSeed.exercises,
        workoutHistory: hydratedWorkouts,
        waterGoalMl: workspace.healthLog.waterGoalMl,
        waterEntries: workspace.healthLog.waterEntries,
        sleepGoalHours: workspace.healthLog.sleepGoalHours,
        sleepEntries: workspace.healthLog.sleepEntries,
        stepsToday: workspace.healthLog.stepsToday,
        stepGoal: workspace.healthLog.stepGoal,
        weeklySteps: workspace.healthLog.weeklySteps,
        dailyHealthLogsByDate: workspace.dailyHealthLogsByDate,
        recoveryNote: workspace.healthLog.recoveryNote ?? '',
        habits: workspace.habits,
        recipes: hydratedRecipes,
        favoriteFoodIds: loadLocalFavoriteFoods(user.uid),
        conversations: hydratedConversations,
        notifications: createStarterNotifications(workspace.onboardingCompleted, workspace.profile),
      });
    } catch (err) {
      console.error('FitMind workspace sync failed:', err);
      setCloudError(extractReadableCloudError(err));
    } finally {
      setCloudLoading(false);
    }
  }, []);

  const retryCloudSync = useCallback(async () => {
    if (!auth.currentUser) return;
    await hydrateWorkspace(auth.currentUser);
  }, [hydrateWorkspace]);

  // Firebase Auth state observer (single source of truth for session persistence)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setEmailVerified(Boolean(user?.emailVerified));

      if (user && user.emailVerified) {
        await hydrateWorkspace(user);
      } else if (!user) {
        setCloudError(null);
        setCloudLoading(false);
        setState(createBlankWorkspace());
      } else {
        // Signed in via Email/Password but not yet verified -> wait for verification gate
        setCloudError(null);
        setCloudLoading(false);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [hydrateWorkspace]);

  // Real-time cross-device synchronization for assistant conversations (bounded limit(25))
  useEffect(() => {
    if (!authUser || !emailVerified || conversationsRulePending) return;
    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = subscribeAssistantConversations(
        (cloudConversations) => {
          if (cloudConversations.length === 0) return;
          setState((prev) => ({
            ...prev,
            conversations: mergeRecordsByIdIdempotent(cloudConversations, prev.conversations),
          }));
        },
        () => {
          setConversationsRulePending(true);
        },
        25
      );
    } catch {
      // ignore if user signed out mid-effect
    }
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [authUser, emailVerified, conversationsRulePending]);

  // Enforce route guards reactively when auth / onboarding state resolves
  useEffect(() => {
    if (!authReady || cloudLoading) return;

    if (!authUser && !PUBLIC_ROUTES.includes(route)) {
      window.history.replaceState({}, '', '/login');
      setRoute('/login');
      return;
    }

    if (
      authUser &&
      emailVerified &&
      !cloudError &&
      !state.onboardingCompleted &&
      LOCKED_ROUTES_BEFORE_ONBOARDING.includes(route)
    ) {
      openLockedModal(route.replace('/', '').replace(/-/g, ' '));
      window.history.replaceState({}, '', '/dashboard');
      setRoute('/dashboard');
    }
  }, [
    authReady,
    cloudLoading,
    authUser,
    emailVerified,
    cloudError,
    state.onboardingCompleted,
    route,
    openLockedModal,
  ]);

  // Helper for safe background Firestore writes with user-facing error toast
  const runCloudWrite = useCallback(
    (task: () => Promise<void>, fallbackMessage: string) => {
      if (!authUser || !emailVerified) return;
      void task().catch((err) => {
        console.error(err);
        pushToast(fallbackMessage, 'error');
      });
    },
    [authUser, emailVerified, pushToast]
  );

  // =========================================================================
  // Firebase Authentication Actions
  // =========================================================================

  const signInWithGoogle = async () => {
    const user = await loginWithGoogle();
    if (user) {
      pushToast(`Welcome, ${user.displayName || user.email}!`);
      if (window.location.pathname !== '/dashboard') {
        window.history.pushState({}, '', '/dashboard');
      }
      setRoute('/dashboard');
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    const user = await loginWithEmail(email, password);
    setEmailVerified(Boolean(user.emailVerified));
    if (!user.emailVerified) {
      pushToast('Please verify your email address to unlock your FitMind AI cloud workspace.', 'info');
    } else {
      pushToast('Signed in successfully.');
    }
    if (window.location.pathname !== '/dashboard') {
      window.history.pushState({}, '', '/dashboard');
    }
    setRoute('/dashboard');
  };

  const signUpWithEmail = async (fullName: string, email: string, password: string) => {
    const user = await registerWithEmail(fullName, email, password);
    setEmailVerified(Boolean(user.emailVerified));
    pushToast('Account created! Please check your inbox to verify your email.', 'info');
    if (window.location.pathname !== '/dashboard') {
      window.history.pushState({}, '', '/dashboard');
    }
    setRoute('/dashboard');
  };

  const sendPasswordReset = async (email: string) => {
    await resetUserPassword(email);
    pushToast(`Password reset email sent to ${email.trim()}.`);
  };

  const resendVerification = async () => {
    await resendVerificationEmail();
    pushToast('Verification email sent! Check your inbox and spam folder.');
  };

  const refreshEmailVerification = async (): Promise<boolean> => {
    const refreshed = await reloadCurrentUser();
    const verified = Boolean(refreshed?.emailVerified);
    setAuthUser(refreshed);
    setEmailVerified(verified);
    if (verified && refreshed) {
      pushToast('Email verified! Syncing your FitMind AI workspace...');
      await hydrateWorkspace(refreshed);
    } else {
      pushToast('Email is not verified yet. Please click the verification link in your inbox.', 'info');
    }
    return verified;
  };

  const signOutUser = async () => {
    await logoutUser();
    setLockedModalOpen(false);
    setCloudError(null);
    setEmailVerified(false);
    setState(createBlankWorkspace());
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    setRoute('/');
    pushToast('Signed out of FitMind AI.', 'info');
  };

  // =========================================================================
  // Onboarding Save / Resume & Complete (Connected to Firestore)
  // =========================================================================

  const saveOnboardingDraft = async (draft: OnboardingDraft) => {
    setState((prev) => ({
      ...prev,
      onboardingStep: draft.step,
      onboardingDraft: draft,
    }));
    if (!authUser || !emailVerified) return;
    try {
      await saveOnboardingDraftDoc(draft);
    } catch (err) {
      console.error(err);
      pushToast('Could not save onboarding progress to the cloud.', 'error');
    }
  };

  const completeOnboarding = async (draft: OnboardingDraft) => {
    if (!authUser || !emailVerified) {
      pushToast('Please sign in with a verified account before completing onboarding.', 'error');
      return;
    }

    const fullName = draft.fullName.trim() || authUser.displayName || 'FitMind Athlete';
    const parts = fullName.split(/\s+/);
    const firstName = parts[0] || 'Athlete';
    const lastName = parts.slice(1).join(' ');

    const heightCm =
      draft.units === 'imperial'
        ? ftInToCm(Number(draft.heightFt) || 5, Number(draft.heightIn) || 8)
        : Math.round(Number(draft.heightCm) || 175);

    const currentWeightKg =
      draft.units === 'imperial'
        ? lbToKg(Number(draft.currentWeight) || 160)
        : Number((Number(draft.currentWeight) || 72).toFixed(1));

    const targetWeightKg =
      draft.units === 'imperial'
        ? lbToKg(Number(draft.targetWeight) || 160)
        : Number((Number(draft.targetWeight) || 72).toFixed(1));

    const customEquipList = draft.customEquipment
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const availableEquipment = Array.from(
      new Set([...draft.availableEquipment, ...customEquipList])
    );
    const safeEquip = availableEquipment.length > 0 ? availableEquipment : ['Bodyweight only'];

    const primaryGoal = draft.primaryGoal || 'General Fitness';
    const foodRestrictions = draft.foodRestrictions
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const preferredFoods = draft.preferredFoods
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const foodsToAvoid = draft.foodsToAvoid
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const baseProfile: UserProfile = {
      ...state.profile,
      fullName,
      firstName,
      lastName,
      email: authUser.email || state.profile.email,
      avatarUrl: authUser.photoURL || state.profile.avatarUrl,
      roleLabel: `${draft.experienceLevel} Athlete`,
      country: draft.country.trim(),
      age: Number(draft.age) || 25,
      gender: draft.gender.trim(),
      heightCm,
      currentWeightKg,
      targetWeightKg,
      startWeightKg: state.profile.startWeightKg > 0 ? state.profile.startWeightKg : currentWeightKg,
      targetDate: draft.targetDate || state.profile.targetDate,
      targetPace: draft.targetPace,
      experienceLevel: draft.experienceLevel,
      activityLevel: draft.activityLevel,
      gymAccess: draft.gymAccess,
      availableEquipment: safeEquip,
      primaryGoal,
      weeklySessionTarget: draft.weeklySessionTarget,
      sessionDurationMin: draft.sessionDurationMin,
      preferredTrainingStyle: `${primaryGoal} · ${draft.gymAccess}`,
      dietaryPreference: draft.dietaryPreference,
      allergies: draft.allergies,
      foodRestrictions,
      mealsPerDay: draft.mealsPerDay,
      preferredFoods,
      foodsToAvoid,
      nutritionBudget: draft.nutritionBudget,
      units: draft.units,
      dailyCalorieTarget: 0,
      dailyProteinTargetG: 0,
      dailyCarbTargetG: 0,
      dailyFatTargetG: 0,
      activeBlock: `${primaryGoal} · Personalized Block`,
    };

    const targets = calculatePersonalizedTargets(baseProfile);
    const finalProfile: UserProfile = {
      ...baseProfile,
      dailyCalorieTarget: targets.dailyCalorieTarget ?? 0,
      dailyProteinTargetG: targets.dailyProteinTargetG ?? 0,
      dailyCarbTargetG: targets.dailyCarbTargetG ?? 0,
      dailyFatTargetG: targets.dailyFatTargetG ?? 0,
    };

    const location: WorkoutPlannerConfig['location'] =
      draft.gymAccess === 'Home workout'
        ? 'Home'
        : draft.gymAccess === 'Both'
        ? 'Both'
        : 'Gym';

    const plannerConfig: WorkoutPlannerConfig = {
      goal: primaryGoal,
      experience: draft.experienceLevel,
      daysPerWeek: draft.weeklySessionTarget,
      sessionDurationMin: draft.sessionDurationMin,
      location,
      equipment: safeEquip,
      preferredMuscles: ['Chest', 'Back', 'Quads', 'Shoulders'],
      split: recommendSplitForProfile(draft.weeklySessionTarget, draft.experienceLevel),
    };

    const weekPlan = generatePersonalizedWeekPlan(plannerConfig, draft.gymAccess);
    const firstActive = weekPlan.find((d) => !d.isRestDay);
    const trackerSeed = buildTrackerFromDay(firstActive);

    try {
      // 1. Save onboarding completion and structured profile/fitnessProfile/fitnessGoal
      await saveFitnessOnboarding({
        profile: finalProfile,
        targets,
        draft,
        plannerConfig,
        weekPlan,
      });

      const todayIso = getLocalDateIso();

      // 2. Seed initial weightHistory & measurement baseline if none exist
      let nextWeightHistory = state.weightHistory;
      if (nextWeightHistory.length === 0) {
        const baselineWeight: WeightHistoryEntry = {
          id: `wt-${Date.now()}`,
          date: todayIso,
          weightKg: currentWeightKg,
          note: 'Starting onboarding baseline',
        };
        await addWeightHistoryEntry(baselineWeight);
        nextWeightHistory = [baselineWeight];
      }

      let nextMeasurements = state.measurements;
      if (nextMeasurements.length === 0) {
        const baselineMeasurement: MeasurementRecord = {
          id: `m-${Date.now()}`,
          date: todayIso,
          weightKg: currentWeightKg,
          bodyFatPct: 0,
          chestCm: 0,
          waistCm: 0,
          hipsCm: 0,
          armsCm: 0,
          thighsCm: 0,
          calvesCm: 0,
          note: 'Onboarding starting weight baseline',
        };
        await addMeasurementRecord(baselineMeasurement);
        nextMeasurements = [baselineMeasurement];
      }

      // 3. Seed personalized starter habits if none exist
      let nextHabits = state.habits;
      if (nextHabits.length === 0) {
        const starterHabits = generatePersonalizedHabits(finalProfile, targets);
        await Promise.all(starterHabits.map((h) => createHabitRecord(h)));
        nextHabits = starterHabits;
      }

      // 4. Sync personalized health goals to today's date-keyed daily health log
      const nextHealth = {
        date: todayIso,
        waterGoalMl: targets.recommendedWaterMl,
        sleepGoalHours: targets.recommendedSleepHours,
        stepGoal: targets.recommendedSteps,
        stepsToday: state.stepsToday,
        waterEntries: state.waterEntries,
        sleepEntries: state.sleepEntries,
        weeklySteps: state.weeklySteps,
        recoveryNote: state.recoveryNote,
      };
      await upsertDailyHealthLog(todayIso, nextHealth);

      setState((prev) => ({
        ...prev,
        onboardingCompleted: true,
        onboardingStep: 5,
        onboardingDraft: { ...draft, step: 4 },
        profile: finalProfile,
        targets,
        plannerConfig,
        weekPlan,
        weightHistory: nextWeightHistory,
        measurements: nextMeasurements,
        habits: nextHabits,
        waterGoalMl: nextHealth.waterGoalMl,
        sleepGoalHours: nextHealth.sleepGoalHours,
        stepGoal: nextHealth.stepGoal,
        activeSessionTitle: trackerSeed.title,
        trackerExercises: trackerSeed.exercises,
        conversations: createInitialConversation(finalProfile),
        notifications: createStarterNotifications(true, finalProfile),
      }));

      pushToast(`Personalized ${primaryGoal} plan ready! All 9 modules unlocked.`);
    } catch (err) {
      console.error('Failed to complete onboarding:', err);
      pushToast('Failed to save onboarding to Cloud Firestore. Please retry.', 'error');
      throw err;
    }
  };

  const reopenOnboardingWizard = () => {
    navigate('/onboarding');
  };

  // =========================================================================
  // Profile Update (Recalculates Targets & Preserves Historical Logs)
  // =========================================================================

  const updateProfile = async (updated: UserProfile) => {
    const recalculated = calculatePersonalizedTargets(updated);
    const syncedProfile: UserProfile = {
      ...updated,
      fullName: `${updated.firstName} ${updated.lastName}`.trim() || updated.fullName,
      dailyCalorieTarget: recalculated.isUnder18
        ? 0
        : updated.dailyCalorieTarget > 0 &&
          updated.primaryGoal === state.profile.primaryGoal &&
          updated.currentWeightKg === state.profile.currentWeightKg &&
          updated.activityLevel === state.profile.activityLevel &&
          updated.age === state.profile.age
        ? updated.dailyCalorieTarget
        : recalculated.dailyCalorieTarget ?? 0,
      dailyProteinTargetG: recalculated.isUnder18
        ? 0
        : updated.dailyProteinTargetG > 0 &&
          updated.primaryGoal === state.profile.primaryGoal &&
          updated.currentWeightKg === state.profile.currentWeightKg &&
          updated.activityLevel === state.profile.activityLevel &&
          updated.age === state.profile.age
        ? updated.dailyProteinTargetG
        : recalculated.dailyProteinTargetG ?? 0,
      dailyCarbTargetG: recalculated.isUnder18 ? 0 : recalculated.dailyCarbTargetG ?? 0,
      dailyFatTargetG: recalculated.isUnder18 ? 0 : recalculated.dailyFatTargetG ?? 0,
      activeBlock: `${updated.primaryGoal} · Personalized Block`,
    };

    const trainingChanged =
      updated.primaryGoal !== state.profile.primaryGoal ||
      updated.experienceLevel !== state.profile.experienceLevel ||
      updated.weeklySessionTarget !== state.profile.weeklySessionTarget ||
      updated.sessionDurationMin !== state.profile.sessionDurationMin ||
      updated.gymAccess !== state.profile.gymAccess ||
      JSON.stringify(updated.availableEquipment) !==
        JSON.stringify(state.profile.availableEquipment);

    const nextLocation: WorkoutPlannerConfig['location'] =
      syncedProfile.gymAccess === 'Home workout'
        ? 'Home'
        : syncedProfile.gymAccess === 'Both'
        ? 'Both'
        : 'Gym';

    const nextPlannerConfig: WorkoutPlannerConfig = {
      ...state.plannerConfig,
      goal: syncedProfile.primaryGoal,
      experience: syncedProfile.experienceLevel,
      daysPerWeek: syncedProfile.weeklySessionTarget,
      sessionDurationMin: syncedProfile.sessionDurationMin,
      location: nextLocation,
      equipment: syncedProfile.availableEquipment,
      split: trainingChanged
        ? recommendSplitForProfile(
            syncedProfile.weeklySessionTarget,
            syncedProfile.experienceLevel
          )
        : state.plannerConfig.split,
    };

    const nextWeekPlan = trainingChanged
      ? generatePersonalizedWeekPlan(nextPlannerConfig, syncedProfile.gymAccess)
      : state.weekPlan;

    setState((prev) => ({
      ...prev,
      profile: syncedProfile,
      targets: recalculated,
      plannerConfig: nextPlannerConfig,
      weekPlan: nextWeekPlan,
      waterGoalMl: recalculated.recommendedWaterMl,
      stepGoal: recalculated.recommendedSteps,
      sleepGoalHours: recalculated.recommendedSleepHours,
    }));

    try {
      await updateUserProfile({
        profile: syncedProfile,
        targets: recalculated,
        plannerConfig: nextPlannerConfig,
        weekPlan: nextWeekPlan,
      });
      pushToast('Profile updated! Targets & plan recalculated while preserving your history.');
    } catch (err) {
      console.error(err);
      pushToast('Failed to save profile changes to Firestore. Please retry.', 'error');
    }
  };

  const weightUnit = state.profile.units === 'imperial' ? 'lb' : 'kg';

  const formatWeight = (kg: number) => {
    if (!kg || kg <= 0) return '—';
    if (state.profile.units === 'imperial') {
      return `${(kg * 2.20462).toFixed(1)} lb`;
    }
    return `${kg.toFixed(1)} kg`;
  };

  const formatHeight = (cm: number) => {
    if (!cm || cm <= 0) return '—';
    if (state.profile.units === 'imperial') {
      const totalInches = Math.round(cm / 2.54);
      const ft = Math.floor(totalInches / 12);
      const inches = totalInches % 12;
      return `${ft}'${inches}"`;
    }
    return `${cm} cm`;
  };

  const profileCompletionPct = useMemo(() => {
    const p = state.profile;
    const checks = [
      Boolean(p.firstName.trim()),
      Boolean(p.email.trim()),
      p.age > 0,
      p.heightCm > 0,
      p.currentWeightKg > 0,
      p.targetWeightKg > 0,
      Boolean(p.country.trim()),
      Boolean(p.primaryGoal),
      Boolean(p.experienceLevel),
      Boolean(p.activityLevel),
      Boolean(p.dietaryPreference),
      state.onboardingCompleted,
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [state.profile, state.onboardingCompleted]);

  // =========================================================================
  // Workout Planner Mutations
  // =========================================================================

  const updatePlannerConfig = (cfg: WorkoutPlannerConfig) => {
    setState((prev) => ({ ...prev, plannerConfig: cfg }));
    runCloudWrite(
      () => updateUserTrainingPlan({ plannerConfig: cfg }),
      'Could not sync planner configuration to Firestore.'
    );
  };

  const regenerateWeekPlan = (cfg?: WorkoutPlannerConfig) => {
    const activeCfg = cfg ?? state.plannerConfig;
    const generated = generatePersonalizedWeekPlan(activeCfg, state.profile.gymAccess);
    setState((prev) => ({
      ...prev,
      plannerConfig: activeCfg,
      weekPlan: generated,
    }));
    runCloudWrite(
      () => updateUserTrainingPlan({ plannerConfig: activeCfg, weekPlan: generated }),
      'Could not save updated weekly workout plan.'
    );
    pushToast(`Generated ${activeCfg.split} plan matched to your equipment & ${activeCfg.goal} goal.`);
  };

  const updateWeekPlan = (plan: WorkoutDayPlan[]) => {
    setState((prev) => ({ ...prev, weekPlan: plan }));
    runCloudWrite(
      () => updateUserTrainingPlan({ weekPlan: plan }),
      'Could not save weekly workout schedule.'
    );
  };

  const loadDayIntoTracker = (day: WorkoutDayPlan) => {
    if (day.exercises.length === 0) {
      pushToast('Rest days have no exercises to load into the tracker.', 'info');
      return;
    }
    const seeded = buildTrackerFromDay(day);
    setState((prev) => ({
      ...prev,
      activeSessionTitle: seeded.title,
      trackerExercises: seeded.exercises,
    }));
    pushToast(`Loaded "${day.title}" into Workout Tracker.`);
    navigate('/workout-tracker');
  };

  // =========================================================================
  // Nutrition Mutations (users/{uid}/nutritionLogs)
  // =========================================================================

  const persistNutritionMetaEntries = useCallback(
    (entries: FoodLogItem[]) => {
      if (!authUser) return;
      const existing = loadLocalNutritionMeta(authUser.uid);
      let changed = false;
      for (const entry of entries) {
        if (
          entry.provenance ||
          entry.fiberG !== undefined ||
          entry.sourceName ||
          entry.servingUnit
        ) {
          existing[entry.id] = {
            fiberG: entry.fiberG ?? entry.provenance?.fiberG,
            servingUnit: entry.servingUnit ?? entry.provenance?.servingUnit,
            servingWeightGrams: entry.servingWeightGrams ?? entry.provenance?.servingWeightGrams,
            sourceName: entry.sourceName ?? entry.provenance?.sourceName,
            sourceReference: entry.sourceReference ?? entry.provenance?.sourceReference,
            dataType: entry.dataType ?? entry.provenance?.dataType,
            confidence: entry.confidence ?? entry.provenance?.confidence,
            loggedAt: entry.loggedAt ?? entry.provenance?.loggedAt,
            provenance: entry.provenance,
          };
          changed = true;
        }
      }
      if (changed) {
        saveLocalNutritionMeta(authUser.uid, existing);
      }
    },
    [authUser]
  );

  const addFoodLog = (item: Omit<FoodLogItem, 'id'>) => {
    const id = `food-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const todayIso = isValidIsoDate(item.date) ? item.date : getLocalDateIso();
    const created = normalizeLegacyNutritionLog({
      ...item,
      id,
      date: todayIso,
      loggedAt: item.loggedAt || new Date().toISOString(),
    });
    setState((prev) => ({ ...prev, foodLogs: [created, ...prev.foodLogs] }));
    persistNutritionMetaEntries([created]);
    runCloudWrite(async () => {
      const res = await createNutritionLog(created);
      if (res.rulePending) setNutritionSchemaRulePending(true);
    }, 'Could not save food entry to Cloud Firestore.');
    pushToast(`Logged ${item.name} (${Math.round(item.calories * item.quantity)} kcal).`);
  };

  const addFoodLogsBatch = async (items: Array<Omit<FoodLogItem, 'id'>>) => {
    if (items.length === 0) return;
    const baseTs = Date.now();
    const nowIso = new Date().toISOString();
    const createdList: FoodLogItem[] = items.map((item, idx) =>
      normalizeLegacyNutritionLog({
        ...item,
        id: `food-${baseTs}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        date: isValidIsoDate(item.date) ? item.date : getLocalDateIso(),
        loggedAt: item.loggedAt || nowIso,
      })
    );

    setState((prev) => ({
      ...prev,
      foodLogs: [...createdList, ...prev.foodLogs],
    }));
    persistNutritionMetaEntries(createdList);

    if (authUser && emailVerified) {
      try {
        const results = await Promise.all(createdList.map((entry) => createNutritionLog(entry)));
        if (results.some((r) => r.rulePending)) {
          setNutritionSchemaRulePending(true);
        }
      } catch (err) {
        console.error(err);
        pushToast('Some food entries could not sync to Cloud Firestore. Please retry.', 'error');
        return;
      }
    }

    const totalKcal = createdList.reduce(
      (sum, f) => sum + Math.round(f.calories * f.quantity),
      0
    );
    pushToast(
      `Added ${createdList.length} food item${createdList.length > 1 ? 's' : ''} (${totalKcal} kcal) to your log.`
    );
  };

  const updateFoodLog = (item: FoodLogItem) => {
    const normalized = normalizeLegacyNutritionLog(item);
    setState((prev) => ({
      ...prev,
      foodLogs: prev.foodLogs.map((f) => (f.id === normalized.id ? normalized : f)),
    }));
    persistNutritionMetaEntries([normalized]);
    runCloudWrite(async () => {
      const res = await updateNutritionLogDoc(normalized);
      if (res.rulePending) setNutritionSchemaRulePending(true);
    }, 'Could not update food entry in Cloud Firestore.');
    pushToast(`Updated ${normalized.name}.`);
  };

  const deleteFoodLog = (id: string) => {
    setState((prev) => ({
      ...prev,
      foodLogs: prev.foodLogs.filter((f) => f.id !== id),
    }));
    if (authUser) {
      const existing = loadLocalNutritionMeta(authUser.uid);
      if (id in existing) {
        delete existing[id];
        saveLocalNutritionMeta(authUser.uid, existing);
      }
    }
    runCloudWrite(
      () => deleteNutritionLogDoc(id),
      'Could not delete food entry from Cloud Firestore.'
    );
    pushToast('Food entry removed from your log.', 'info');
  };

  const getNutritionTotalsForDate = useCallback(
    (dateIso: string) => {
      const todayIso = getLocalDateIso();
      return state.foodLogs
        .filter((f) => (f.date ? f.date === dateIso : dateIso === todayIso))
        .reduce(
          (acc, f) => ({
            calories: acc.calories + Math.round(f.calories * f.quantity),
            proteinG: Math.round((acc.proteinG + f.proteinG * f.quantity) * 10) / 10,
            carbsG: Math.round((acc.carbsG + f.carbsG * f.quantity) * 10) / 10,
            fatG: Math.round((acc.fatG + f.fatG * f.quantity) * 10) / 10,
            fiberG:
              Math.round(
                (acc.fiberG +
                  (f.fiberG !== undefined
                    ? f.fiberG * f.quantity
                    : f.provenance?.fiberG ?? 0)) *
                  10
              ) / 10,
          }),
          { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }
        );
    },
    [state.foodLogs]
  );

  const dailyNutritionTotals = useMemo(() => {
    const todayIso = getLocalDateIso();
    return getNutritionTotalsForDate(todayIso);
  }, [getNutritionTotalsForDate]);

  // =========================================================================
  // Personal Food & Recipe Library Mutations (users/{uid}/recipes)
  // =========================================================================

  const persistRecipeImageIfLocal = useCallback(
    (recipeId: string, imageUrl?: string) => {
      if (!authUser) return;
      const map = loadLocalRecipeImages(authUser.uid);
      if (imageUrl && imageUrl.startsWith('data:')) {
        map[recipeId] = imageUrl;
        saveLocalRecipeImages(authUser.uid, map);
      } else if (!imageUrl && recipeId in map) {
        delete map[recipeId];
        saveLocalRecipeImages(authUser.uid, map);
      }
    },
    [authUser]
  );

  const saveRecipe = async (draft: RecipeDraftInput): Promise<UserRecipe | null> => {
    if (!authUser || !emailVerified) {
      pushToast('Please sign in with a verified account to save recipes.', 'error');
      return null;
    }
    const id = `rcp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const built = buildUserRecipeObject({ id, userId: authUser.uid, draft });

    persistRecipeImageIfLocal(built.id, built.imageUrl);
    setState((prev) => {
      const next = [built, ...prev.recipes];
      saveLocalRecipes(authUser.uid, next);
      return { ...prev, recipes: next };
    });

    try {
      const res = await createRecipeDoc(built);
      setRecipesRulePending(res.rulePending);
      pushToast(
        `Saved "${built.recipeName}" (${built.perServingNutrition.calories} kcal/serving).`
      );
    } catch (err) {
      console.error(err);
      pushToast('Could not save recipe to Cloud Firestore.', 'error');
    }
    return built;
  };

  const updateRecipe = async (
    recipeId: string,
    draft: RecipeDraftInput
  ): Promise<UserRecipe | null> => {
    if (!authUser || !emailVerified) return null;
    const existing = state.recipes.find((r) => r.id === recipeId);
    const updated = buildUserRecipeObject({
      id: recipeId,
      userId: authUser.uid,
      draft: {
        ...draft,
        isFavorite: draft.isFavorite ?? existing?.isFavorite ?? false,
      },
      createdAt: existing?.createdAt,
    });
    persistRecipeImageIfLocal(updated.id, updated.imageUrl);
    setState((prev) => {
      const next = prev.recipes.map((r) => (r.id === recipeId ? updated : r));
      saveLocalRecipes(authUser.uid, next);
      return { ...prev, recipes: next };
    });

    try {
      const res = await updateRecipeDoc(updated);
      setRecipesRulePending(res.rulePending);
      pushToast(
        `Updated "${updated.recipeName}" (${updated.perServingNutrition.calories} kcal/serving).`
      );
    } catch (err) {
      console.error(err);
      pushToast('Could not update recipe in Cloud Firestore.', 'error');
    }
    return updated;
  };

  const deleteRecipe = async (recipeId: string): Promise<void> => {
    if (!authUser || !emailVerified) return;
    persistRecipeImageIfLocal(recipeId, '');
    setState((prev) => {
      const next = prev.recipes.filter((r) => r.id !== recipeId);
      saveLocalRecipes(authUser.uid, next);
      return { ...prev, recipes: next };
    });

    try {
      const res = await deleteRecipeDoc(recipeId);
      setRecipesRulePending(res.rulePending);
      pushToast('Recipe deleted from your library.', 'info');
    } catch (err) {
      console.error(err);
      pushToast('Could not delete recipe from Cloud Firestore.', 'error');
    }
  };

  const duplicateRecipe = async (recipeId: string): Promise<UserRecipe | null> => {
    const source = state.recipes.find((r) => r.id === recipeId);
    if (!source) return null;
    const copyName = `${source.recipeName} (Copy)`.slice(0, 120);
    return saveRecipe({
      recipeName: copyName,
      description: source.description,
      foodCategory: source.foodCategory,
      servingCount: source.servingCount,
      preparationMethod: source.preparationMethod,
      imageUrl: source.imageUrl,
      isFavorite: false,
      ingredients: source.ingredients.map((ing, idx) => ({
        ...ing,
        id: `ing_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      })),
    });
  };

  const toggleFavoriteRecipe = async (recipeId: string): Promise<void> => {
    const target = state.recipes.find((r) => r.id === recipeId);
    if (!target || !authUser) return;
    const toggled: UserRecipe = {
      ...target,
      isFavorite: !target.isFavorite,
      updatedAt: new Date().toISOString(),
    };
    setState((prev) => {
      const next = prev.recipes.map((r) => (r.id === recipeId ? toggled : r));
      saveLocalRecipes(authUser.uid, next);
      return { ...prev, recipes: next };
    });
    try {
      const res = await updateRecipeDoc(toggled);
      setRecipesRulePending(res.rulePending);
    } catch (err) {
      console.error(err);
    }
  };

  const toggleFavoriteFood = (foodId: string) => {
    if (!authUser) return;
    setState((prev) => {
      const exists = prev.favoriteFoodIds.includes(foodId);
      const next = exists
        ? prev.favoriteFoodIds.filter((id) => id !== foodId)
        : [foodId, ...prev.favoriteFoodIds];
      saveLocalFavoriteFoods(authUser.uid, next);
      return { ...prev, favoriteFoodIds: next };
    });
  };

  // =========================================================================
  // Body Transformation Mutations (weightHistory & measurements)
  // =========================================================================

  const addMeasurement = (entry: Omit<MeasurementRecord, 'id'>) => {
    const id = `m-${Date.now()}`;
    const weightId = `wt-${Date.now()}`;
    const created: MeasurementRecord = { ...entry, id };
    const weightEntry: WeightHistoryEntry = {
      id: weightId,
      date: entry.date,
      weightKg: entry.weightKg,
      note: entry.note,
    };

    const nextProfile: UserProfile = {
      ...state.profile,
      currentWeightKg: entry.weightKg,
    };
    const nextTargets = calculatePersonalizedTargets(nextProfile);

    setState((prev) => ({
      ...prev,
      measurements: [created, ...prev.measurements],
      weightHistory: [weightEntry, ...prev.weightHistory],
      profile: nextProfile,
      targets: nextTargets,
    }));

    runCloudWrite(async () => {
      await Promise.all([
        addMeasurementRecord(created),
        addWeightHistoryEntry(weightEntry),
        updateUserProfile({ profile: nextProfile, targets: nextTargets }),
      ]);
    }, 'Could not sync body check-in to Cloud Firestore.');

    pushToast(`Saved check-in (${formatWeight(entry.weightKg)}) to your cloud history.`);
  };

  const addProgressPhoto = (photo: Omit<ProgressPhoto, 'id'>) => {
    const created: ProgressPhoto = {
      ...photo,
      id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      date: isValidIsoDate(photo.date) ? photo.date : getLocalDateIso(),
      label: photo.label.trim().slice(0, 80) || 'Front Check-In',
      imageUrl: photo.imageUrl || photo.dataUrl,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => {
      const next = [created, ...prev.progressPhotos];
      if (authUser) saveLocalPhotos(authUser.uid, next);
      return { ...prev, progressPhotos: next };
    });
    pushToast('Check-in photo saved privately on this device.');
  };

  const deleteProgressPhoto = (id: string) => {
    setState((prev) => {
      const next = prev.progressPhotos.filter((p) => p.id !== id);
      if (authUser) saveLocalPhotos(authUser.uid, next);
      return { ...prev, progressPhotos: next };
    });
    pushToast('Check-in photo removed from this device.', 'info');
  };

  // =========================================================================
  // Workout Tracker Mutations (users/{uid}/workouts)
  // =========================================================================

  const setTrackerExercises: React.Dispatch<React.SetStateAction<TrackedExercise[]>> = (
    updater
  ) => {
    setState((prev) => ({
      ...prev,
      trackerExercises:
        typeof updater === 'function' ? updater(prev.trackerExercises) : updater,
    }));
  };

  const addExerciseToTracker = (exercise: PlannedExercise) => {
    const parsedReps = parseInt(exercise.reps, 10) || 10;
    const newItem: TrackedExercise = {
      id: `tr-${Date.now()}`,
      name: exercise.name,
      muscleGroup: exercise.muscleGroup,
      restSeconds: exercise.restSeconds || 90,
      notes: exercise.notes,
      sets: Array.from({ length: exercise.sets }, (_, i) => ({
        setNumber: i + 1,
        weightKg: exercise.suggestedWeightKg,
        reps: parsedReps,
        completed: false,
      })),
    };
    setState((prev) => ({
      ...prev,
      trackerExercises: [...prev.trackerExercises, newItem],
    }));
    pushToast(`Added ${exercise.name} to active workout.`);
  };

  const removeExerciseFromTracker = (exerciseId: string) => {
    setState((prev) => ({
      ...prev,
      trackerExercises: prev.trackerExercises.filter((e) => e.id !== exerciseId),
    }));
    pushToast('Exercise removed from active workout.', 'info');
  };

  const completeWorkoutSession = (
    durationMin: number,
    notes = ''
  ): CompletedWorkoutRecord => {
    const exercisesSnapshot: TrackedExercise[] = state.trackerExercises.map((ex) => ({
      ...ex,
      sets: ex.sets.map((s) => ({ ...s })),
    }));
    const completedSets = exercisesSnapshot.reduce(
      (sum, ex) => sum + ex.sets.filter((s) => s.completed).length,
      0
    );
    const totalVolumeKg = Math.round(
      exercisesSnapshot.reduce(
        (sum, ex) =>
          sum +
          ex.sets
            .filter((s) => s.completed)
            .reduce((sSum, s) => sSum + s.weightKg * s.reps, 0),
        0
      )
    );
    const muscleGroups = Array.from(
      new Set(exercisesSnapshot.map((e) => e.muscleGroup))
    ).slice(0, 12);
    const safeDuration = Math.max(10, Math.min(600, durationMin));
    const estimatedKcal = Math.round(safeDuration * 8.5 + completedSets * 6);
    const todayIso = getLocalDateIso();
    const dayShort = getDayShortFromLocalIso(todayIso);
    const id = `wh-${Date.now()}`;

    const record: CompletedWorkoutRecord = {
      id,
      date: todayIso,
      dayShort,
      title: state.activeSessionTitle.slice(0, 140),
      muscleGroups,
      durationMin: safeDuration,
      calories: estimatedKcal,
      totalVolumeKg,
      completedSets,
      totalExercises: exercisesSnapshot.length,
      personalRecords:
        totalVolumeKg > 4000
          ? [`${exercisesSnapshot[0]?.name ?? 'Session'} volume milestone`]
          : [],
      exercises: exercisesSnapshot,
      notes: notes.trim().slice(0, 1000),
      updatedAt: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      workoutHistory: [record, ...prev.workoutHistory],
    }));

    if (authUser) {
      const cache = loadLocalWorkoutDetails(authUser.uid);
      cache[record.id] = { exercises: record.exercises, notes: record.notes };
      saveLocalWorkoutDetails(authUser.uid, cache);
    }

    runCloudWrite(async () => {
      const res = await saveWorkoutRecord(record);
      if (res.rulePending) setWorkoutsRulePending(true);
    }, 'Could not save completed workout to Cloud Firestore.');

    pushToast('Workout saved with full exercise details! Dashboard & Analytics updated.');
    return record;
  };

  const updateWorkoutSession = async (edited: CompletedWorkoutRecord): Promise<void> => {
    const recalculated: CompletedWorkoutRecord = {
      ...recalculateWorkoutMetrics(edited),
      updatedAt: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      workoutHistory: prev.workoutHistory.map((w) =>
        w.id === recalculated.id ? recalculated : w
      ),
    }));

    if (authUser) {
      const cache = loadLocalWorkoutDetails(authUser.uid);
      cache[recalculated.id] = {
        exercises: recalculated.exercises,
        notes: recalculated.notes,
        patched: recalculated,
      };
      saveLocalWorkoutDetails(authUser.uid, cache);
    }

    if (authUser && emailVerified) {
      try {
        const res = await updateWorkoutRecord(recalculated);
        if (res.rulePending) {
          setWorkoutsRulePending(true);
          pushToast(
            'Workout edits saved locally (cloud update awaits Phase P2 Firestore rules deployment).',
            'info'
          );
          return;
        }
        setWorkoutsRulePending(false);
        pushToast('Workout history updated and synced to Cloud Firestore.');
      } catch (err) {
        console.error(err);
        pushToast('Could not update workout in Cloud Firestore.', 'error');
      }
    }
  };

  const deleteWorkoutSession = async (workoutId: string): Promise<void> => {
    setState((prev) => ({
      ...prev,
      workoutHistory: prev.workoutHistory.filter((w) => w.id !== workoutId),
    }));

    if (authUser) {
      const cache = loadLocalWorkoutDetails(authUser.uid);
      if (workoutId in cache) {
        delete cache[workoutId];
        saveLocalWorkoutDetails(authUser.uid, cache);
      }
    }

    if (authUser && emailVerified) {
      try {
        await deleteWorkoutRecord(workoutId);
        pushToast('Workout removed from history.', 'info');
      } catch (err) {
        console.error(err);
        pushToast('Could not delete workout from Cloud Firestore.', 'error');
      }
    }
  };

  // =========================================================================
  // Date-Based Daily Health & Habits Mutations
  // (users/{uid}/healthLogs/{YYYY-MM-DD} & users/{uid}/habits/{habitId})
  // =========================================================================

  const buildDayRecordForDate = useCallback(
    (
      dateIso: string,
      byDate: Record<string, DailyHealthLogRecord>,
      goals: { waterGoalMl: number; sleepGoalHours: number; stepGoal: number }
    ): DailyHealthLogRecord => {
      const existing = byDate[dateIso];
      if (existing) return existing;
      return {
        id: dateIso,
        date: dateIso,
        waterGoalMl: goals.waterGoalMl,
        sleepGoalHours: goals.sleepGoalHours,
        stepGoal: goals.stepGoal,
        stepsToday: 0,
        waterEntries: [],
        sleepEntries: [],
        recoveryNote: '',
        habitCompletions: {},
      };
    },
    []
  );

  const setSelectedHealthDate = useCallback(
    (dateIso: string) => {
      const safeDate = isValidIsoDate(dateIso) ? dateIso : getLocalDateIso();
      setSelectedHealthDateState(safeDate);
      setState((prev) => {
        const dayDoc = buildDayRecordForDate(safeDate, prev.dailyHealthLogsByDate, {
          waterGoalMl: prev.waterGoalMl,
          sleepGoalHours: prev.sleepGoalHours,
          stepGoal: prev.stepGoal,
        });
        return {
          ...prev,
          waterEntries: dayDoc.waterEntries,
          sleepEntries: dayDoc.sleepEntries,
          stepsToday: dayDoc.stepsToday,
          recoveryNote: dayDoc.recoveryNote ?? '',
          weeklySteps: deriveWeeklyStepsFromDailyLogs(
            prev.dailyHealthLogsByDate,
            getLocalDateIso()
          ),
        };
      });
    },
    [buildDayRecordForDate]
  );

  const waterTotalMl = useMemo(
    () => state.waterEntries.reduce((sum, w) => sum + w.amountMl, 0),
    [state.waterEntries]
  );

  const commitDailyHealthUpdate = (
    targetDateIso: string,
    updater: (currentDay: DailyHealthLogRecord) => DailyHealthLogRecord
  ) => {
    const safeDate = isValidIsoDate(targetDateIso) ? targetDateIso : getLocalDateIso();
    const todayIso = getLocalDateIso();
    const currentDay = buildDayRecordForDate(safeDate, state.dailyHealthLogsByDate, {
      waterGoalMl: state.waterGoalMl,
      sleepGoalHours: state.sleepGoalHours,
      stepGoal: state.stepGoal,
    });
    const nextDay = updater(currentDay);
    const nextByDate: Record<string, DailyHealthLogRecord> = {
      ...state.dailyHealthLogsByDate,
      [safeDate]: nextDay,
    };
    const nextWeekly = deriveWeeklyStepsFromDailyLogs(nextByDate, todayIso);

    setState((prev) => ({
      ...prev,
      dailyHealthLogsByDate: nextByDate,
      weeklySteps: nextWeekly,
      ...(safeDate === selectedHealthDate
        ? {
            waterGoalMl: nextDay.waterGoalMl,
            sleepGoalHours: nextDay.sleepGoalHours,
            stepGoal: nextDay.stepGoal,
            stepsToday: nextDay.stepsToday,
            waterEntries: nextDay.waterEntries,
            sleepEntries: nextDay.sleepEntries,
            recoveryNote: nextDay.recoveryNote ?? '',
          }
        : {}),
    }));

    runCloudWrite(async () => {
      const res = await upsertDailyHealthLog(safeDate, {
        date: safeDate,
        waterGoalMl: nextDay.waterGoalMl,
        sleepGoalHours: nextDay.sleepGoalHours,
        stepGoal: nextDay.stepGoal,
        stepsToday: nextDay.stepsToday,
        waterEntries: nextDay.waterEntries,
        sleepEntries: nextDay.sleepEntries,
        weeklySteps: nextWeekly,
        recoveryScore: nextDay.recoveryScore,
        recoveryNote: nextDay.recoveryNote ?? '',
        habitCompletions: nextDay.habitCompletions ?? {},
      });
      if (res.rulePending) setHealthSchemaRulePending(true);
    }, 'Could not save daily health metrics to Cloud Firestore.');
  };

  const addWaterEntry = (amountMl: number) => {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    commitDailyHealthUpdate(selectedHealthDate, (day) => ({
      ...day,
      waterEntries: [{ id: `w-${Date.now()}`, time, amountMl }, ...day.waterEntries],
    }));
    pushToast(`Added ${amountMl} ml water (${selectedHealthDate}).`);
  };

  const removeWaterEntry = (id: string) => {
    commitDailyHealthUpdate(selectedHealthDate, (day) => ({
      ...day,
      waterEntries: day.waterEntries.filter((w) => w.id !== id),
    }));
    pushToast('Water entry removed.', 'info');
  };

  const setWaterGoalMl = (goalMl: number) => {
    const clamped = Math.max(1000, Math.min(10000, goalMl));
    commitDailyHealthUpdate(selectedHealthDate, (day) => ({
      ...day,
      waterGoalMl: clamped,
    }));
  };

  const addSleepEntry = (entry: Omit<SleepEntry, 'id'>) => {
    const targetDate = isValidIsoDate(entry.date) ? entry.date : selectedHealthDate;
    commitDailyHealthUpdate(targetDate, (day) => ({
      ...day,
      sleepEntries: [{ ...entry, date: targetDate, id: `sl-${Date.now()}` }, ...day.sleepEntries],
    }));
    pushToast(`Logged ${entry.durationHours.toFixed(1)}h sleep (${targetDate}).`);
  };

  const setSleepGoalHours = (hours: number) => {
    const clamped = Math.max(5, Math.min(12, hours));
    commitDailyHealthUpdate(selectedHealthDate, (day) => ({
      ...day,
      sleepGoalHours: clamped,
    }));
  };

  const updateStepsToday = (steps: number) => {
    const clamped = Math.max(0, Math.min(100000, steps));
    commitDailyHealthUpdate(selectedHealthDate, (day) => ({
      ...day,
      stepsToday: clamped,
    }));
  };

  const setStepGoal = (goal: number) => {
    const clamped = Math.max(2000, Math.min(50000, goal));
    commitDailyHealthUpdate(selectedHealthDate, (day) => ({
      ...day,
      stepGoal: clamped,
    }));
  };

  const updateRecoveryNote = (note: string) => {
    commitDailyHealthUpdate(selectedHealthDate, (day) => ({
      ...day,
      recoveryNote: note.slice(0, 400),
    }));
    pushToast('Daily recovery note saved.');
  };

  const getHabitCompletedForDate = useCallback(
    (habitId: string, dateIso: string = selectedHealthDate): boolean => {
      const todayIso = getLocalDateIso();
      const dayDoc = state.dailyHealthLogsByDate[dateIso];
      if (dayDoc?.habitCompletions && habitId in dayDoc.habitCompletions) {
        return Boolean(dayDoc.habitCompletions[habitId]);
      }
      if (dateIso === todayIso) {
        // Only reflect legacy habit.completed for today if today's log hasn't started yet
        if (!dayDoc) return false;
        const h = state.habits.find((item) => item.id === habitId);
        return Boolean(h?.completed);
      }
      return false;
    },
    [selectedHealthDate, state.dailyHealthLogsByDate, state.habits]
  );

  const toggleHabit = (id: string) => {
    const existing = state.habits.find((h) => h.id === id);
    if (!existing) return;
    const todayIso = getLocalDateIso();
    const currentlyDone = getHabitCompletedForDate(id, selectedHealthDate);
    const nextCompleted = !currentlyDone;

    // Record per-day completion on healthLogs/{selectedHealthDate}
    commitDailyHealthUpdate(selectedHealthDate, (day) => ({
      ...day,
      habitCompletions: {
        ...(day.habitCompletions ?? {}),
        [id]: nextCompleted,
      },
    }));

    // Update habit streak & current flag when toggling today
    if (selectedHealthDate === todayIso) {
      const nextStreak = nextCompleted
        ? existing.streakDays + 1
        : Math.max(0, existing.streakDays - 1);
      const nextWeekHistory = existing.weekHistory.map((v, idx) =>
        idx === 6 ? nextCompleted : v
      );

      setState((prev) => ({
        ...prev,
        habits: prev.habits.map((h) =>
          h.id === id
            ? { ...h, completed: nextCompleted, streakDays: nextStreak, weekHistory: nextWeekHistory }
            : h
        ),
      }));

      runCloudWrite(
        () =>
          updateHabitRecord(id, {
            completed: nextCompleted,
            streakDays: nextStreak,
            weekHistory: nextWeekHistory,
          }),
        'Could not update habit progress in Cloud Firestore.'
      );
    }
  };

  const addHabit = (name: string, category: string, targetLabel: string) => {
    const id = `hab-${Date.now()}`;
    const created: DailyHabit = {
      id,
      name: name.slice(0, 100),
      category: category.slice(0, 40),
      targetLabel: (targetLabel || 'Daily').slice(0, 80),
      streakDays: 0,
      completed: false,
      weekHistory: [false, false, false, false, false, false, false],
    };
    setState((prev) => ({ ...prev, habits: [...prev.habits, created] }));
    runCloudWrite(
      () => createHabitRecord(created),
      'Could not save new habit to Cloud Firestore.'
    );
    pushToast(`Added habit "${created.name}".`);
  };

  const updateHabit = (id: string, name: string, targetLabel: string) => {
    const cleanName = name.slice(0, 100);
    const cleanTarget = (targetLabel || 'Daily').slice(0, 80);
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) =>
        h.id === id ? { ...h, name: cleanName, targetLabel: cleanTarget } : h
      ),
    }));
    runCloudWrite(
      () => updateHabitRecord(id, { name: cleanName, targetLabel: cleanTarget }),
      'Could not update habit in Cloud Firestore.'
    );
    pushToast('Habit updated.');
  };

  const deleteHabit = (id: string) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.filter((h) => h.id !== id),
    }));
    runCloudWrite(
      () => deleteHabitRecord(id),
      'Could not delete habit from Cloud Firestore.'
    );
    pushToast('Habit removed.', 'info');
  };

  const recoveryEstimateScore = useMemo(() => {
    const latestSleep = state.sleepEntries[0]?.durationHours ?? 0;
    const sleepScore =
      latestSleep > 0 ? Math.min(100, (latestSleep / Math.max(1, state.sleepGoalHours)) * 100) : 50;
    const hydrationScore = Math.min(100, (waterTotalMl / Math.max(1, state.waterGoalMl)) * 100);
    const completedCount = state.habits.filter((h) =>
      getHabitCompletedForDate(h.id, selectedHealthDate)
    ).length;
    const habitRatio =
      state.habits.length > 0 ? (completedCount / state.habits.length) * 100 : 0;
    return Math.round(sleepScore * 0.45 + hydrationScore * 0.3 + habitRatio * 0.25);
  }, [
    state.sleepEntries,
    state.sleepGoalHours,
    waterTotalMl,
    state.waterGoalMl,
    state.habits,
    getHabitCompletedForDate,
    selectedHealthDate,
  ]);

  const setConversations: React.Dispatch<React.SetStateAction<AssistantConversation[]>> = (
    updater
  ) => {
    setState((prev) => {
      const next = typeof updater === 'function' ? updater(prev.conversations) : updater;
      if (authUser) {
        saveLocalConversations(authUser.uid, next);
      }
      return {
        ...prev,
        conversations: next,
      };
    });
  };

  const saveConversationToCloud = useCallback(
    async (conversation: AssistantConversation) => {
      if (!authUser || !emailVerified) return;
      try {
        const res = await upsertAssistantConversationDoc(conversation);
        setConversationsRulePending(res.rulePending);
      } catch (err) {
        console.error('Failed to persist assistant conversation:', err);
      }
    },
    [authUser, emailVerified]
  );

  const deleteConversation = useCallback(
    async (conversationId: string) => {
      setState((prev) => {
        const remaining = prev.conversations.filter((c) => c.id !== conversationId);
        const next = remaining.length > 0 ? remaining : createInitialConversation(prev.profile);
        if (authUser) {
          saveLocalConversations(authUser.uid, next);
        }
        return { ...prev, conversations: next };
      });
      if (!authUser || !emailVerified) return;
      try {
        const res = await deleteAssistantConversationDoc(conversationId);
        setConversationsRulePending(res.rulePending);
        pushToast('Conversation deleted.', 'info');
      } catch (err) {
        console.error('Failed to delete assistant conversation:', err);
      }
    },
    [authUser, emailVerified, pushToast]
  );

  const markAllNotificationsRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  };

  const markNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  return (
    <FitMindContext.Provider
      value={{
        ...state,
        authReady,
        authUser,
        emailVerified,
        cloudLoading,
        cloudError,
        retryCloudSync,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        resendVerification,
        refreshEmailVerification,
        signOutUser,
        route,
        navigate,
        navigateToModule,
        isModuleUnlocked,
        lockedModalOpen,
        lockedModuleName,
        openLockedModal,
        closeLockedModal,
        saveOnboardingDraft,
        completeOnboarding,
        reopenOnboardingWizard,
        toasts,
        pushToast,
        dismissToast,
        updateProfile,
        formatWeight,
        formatHeight,
        weightUnit,
        profileCompletionPct,
        updatePlannerConfig,
        regenerateWeekPlan,
        updateWeekPlan,
        loadDayIntoTracker,
        nutritionSchemaRulePending,
        addFoodLog,
        addFoodLogsBatch,
        updateFoodLog,
        deleteFoodLog,
        getNutritionTotalsForDate,
        dailyNutritionTotals,
        recipesRulePending,
        saveRecipe,
        updateRecipe,
        deleteRecipe,
        duplicateRecipe,
        toggleFavoriteRecipe,
        toggleFavoriteFood,
        addMeasurement,
        addProgressPhoto,
        deleteProgressPhoto,
        workoutsRulePending,
        setTrackerExercises,
        addExerciseToTracker,
        removeExerciseFromTracker,
        completeWorkoutSession,
        updateWorkoutSession,
        deleteWorkoutSession,
        selectedHealthDate,
        setSelectedHealthDate,
        healthSchemaRulePending,
        waterTotalMl,
        addWaterEntry,
        removeWaterEntry,
        setWaterGoalMl,
        addSleepEntry,
        setSleepGoalHours,
        updateStepsToday,
        setStepGoal,
        updateRecoveryNote,
        toggleHabit,
        getHabitCompletedForDate,
        addHabit,
        updateHabit,
        deleteHabit,
        recoveryEstimateScore,
        conversationsRulePending,
        setConversations,
        saveConversationToCloud,
        deleteConversation,
        markAllNotificationsRead,
        markNotificationRead,
      }}
    >
      {children}
    </FitMindContext.Provider>
  );
};

export function useFitMind() {
  const ctx = useContext(FitMindContext);
  if (!ctx) throw new Error('useFitMind must be used inside FitMindProvider');
  return ctx;
}
