import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile as updateFirebaseAuthProfile,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  requireAuthenticatedUid,
  requireVerifiedAuthUser,
} from '../lib/firebase';
import {
  calculatePersonalizedTargets,
  generatePersonalizedWeekPlan,
} from '../lib/fitnessEngine';
import {
  getDayShortFromLocalIso,
  getLocalDateIso,
  getPastLocalDateIsos,
  isValidIsoDate,
} from '../lib/dateUtils';
import {
  buildMigratedDailyHealthLogFromLegacy,
  normalizeLegacyNutritionLog,
  normalizeLegacyWorkoutRecord,
} from '../lib/dataMigration';
import { authenticatedFetch } from '../lib/apiClient';
import { validateExternalHttpsImageUrl } from '../lib/urlValidation';
import {
  createDefaultBlankProfile,
  createEmptyOnboardingDraft,
  DEFAULT_PLANNER_CONFIG,
} from '../data/demoData';
import {
  AssistantConversation,
  AssistantMessage,
  CompletedWorkoutRecord,
  DailyHabit,
  DailyHealthLogRecord,
  FitnessGoal,
  FoodLogItem,
  MeasurementRecord,
  OnboardingDraft,
  PersonalizedTargets,
  RagSourceSnippet,
  SleepEntry,
  TrackedExercise,
  TrackedSet,
  UserProfile,
  WaterEntry,
  WeightHistoryEntry,
  WorkoutDayPlan,
  WorkoutPlannerConfig,
} from '../types/fitness';
import { RecipeIngredient, UserRecipe } from '../types/recipeLibrary';

// ============================================================================
// Structured Firestore Document Types (Native Maps & Lists — No JSON Strings)
// ============================================================================

export interface StoredProfileMap {
  fullName: string;
  firstName: string;
  lastName: string;
  email: string;
  roleLabel: string;
  avatarUrl: string;
  country: string;
  age: number;
  gender: string;
  heightCm: number;
  currentWeightKg: number;
  targetWeightKg: number;
  startWeightKg: number;
  targetDate: string;
  targetPace: UserProfile['targetPace'];
  units: UserProfile['units'];
  activeBlock: string;
}

export interface StoredFitnessProfileMap {
  experienceLevel: UserProfile['experienceLevel'];
  activityLevel: UserProfile['activityLevel'];
  gymAccess: UserProfile['gymAccess'];
  availableEquipment: string[];
  weeklySessionTarget: number;
  sessionDurationMin: number;
  preferredTrainingStyle: string;
  dietaryPreference: UserProfile['dietaryPreference'];
  allergies: string[];
  foodRestrictions: string[];
  mealsPerDay: number;
  preferredFoods: string[];
  foodsToAvoid: string[];
  nutritionBudget: UserProfile['nutritionBudget'];
  dailyCalorieTarget: number;
  dailyProteinTargetG: number;
  dailyCarbTargetG: number;
  dailyFatTargetG: number;
}

export interface StoredHealthLogPayload {
  date?: string;
  waterGoalMl: number;
  sleepGoalHours: number;
  stepGoal: number;
  stepsToday: number;
  waterEntries: WaterEntry[];
  sleepEntries: SleepEntry[];
  weeklySteps: Array<{ day: string; steps: number }>;
  recoveryScore?: number;
  recoveryNote?: string;
  habitCompletions?: Record<string, boolean>;
}

export interface LoadedUserProfileResult {
  exists: boolean;
  uid: string;
  email: string;
  onboardingCompleted: boolean;
  onboardingStep: number;
  fitnessGoal: FitnessGoal | '';
  profile: UserProfile;
  targets: PersonalizedTargets;
  onboardingDraft: OnboardingDraft;
  plannerConfig: WorkoutPlannerConfig;
  weekPlan: WorkoutDayPlan[];
}

export interface LoadedUserWorkspace extends LoadedUserProfileResult {
  workoutHistory: CompletedWorkoutRecord[];
  foodLogs: FoodLogItem[];
  weightHistory: WeightHistoryEntry[];
  measurements: MeasurementRecord[];
  healthLog: StoredHealthLogPayload;
  dailyHealthLogsByDate: Record<string, DailyHealthLogRecord>;
  habits: DailyHabit[];
  recipes: UserRecipe[];
  recipesRulePending: boolean;
  conversations: AssistantConversation[];
  conversationsRulePending: boolean;
}

// ============================================================================
// Helpers: Conversion & Sanitization (Bounded sizes matching firestore.rules)
// ============================================================================

function clampStr(val: string | undefined | null, maxLen: number): string {
  return (val ?? '').toString().slice(0, maxLen);
}

function clampStringList(arr: string[] | undefined, maxItems: number, maxItemLen = 60): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((item) => clampStr(item, maxItemLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function clampNumber(val: number | undefined, min: number, max: number, fallback = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function safeLegacyJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function createEmptyWeeklySteps(): Array<{ day: string; steps: number }> {
  return [
    { day: 'Mon', steps: 0 },
    { day: 'Tue', steps: 0 },
    { day: 'Wed', steps: 0 },
    { day: 'Thu', steps: 0 },
    { day: 'Fri', steps: 0 },
    { day: 'Sat', steps: 0 },
    { day: 'Sun', steps: 0 },
  ];
}

export function splitUserProfileForStorage(profile: UserProfile): {
  profileMap: StoredProfileMap;
  fitnessProfileMap: StoredFitnessProfileMap;
  fitnessGoal: FitnessGoal;
} {
  const profileMap: StoredProfileMap = {
    fullName: clampStr(profile.fullName || 'FitMind Athlete', 120),
    firstName: clampStr(profile.firstName || 'Athlete', 60),
    lastName: clampStr(profile.lastName, 60),
    email: clampStr(profile.email, 200),
    roleLabel: clampStr(profile.roleLabel || 'Athlete', 80),
    avatarUrl: clampStr(profile.avatarUrl, 500),
    country: clampStr(profile.country, 80),
    age: clampNumber(profile.age, 0, 120, 0),
    gender: clampStr(profile.gender, 40),
    heightCm: clampNumber(profile.heightCm, 0, 280, 0),
    currentWeightKg: clampNumber(profile.currentWeightKg, 0, 400, 0),
    targetWeightKg: clampNumber(profile.targetWeightKg, 0, 400, 0),
    startWeightKg: clampNumber(profile.startWeightKg, 0, 400, 0),
    targetDate: clampStr(profile.targetDate, 32),
    targetPace: profile.targetPace || 'Steady',
    units: profile.units === 'imperial' ? 'imperial' : 'metric',
    activeBlock: clampStr(profile.activeBlock, 120),
  };

  const fitnessProfileMap: StoredFitnessProfileMap = {
    experienceLevel: profile.experienceLevel || 'Beginner',
    activityLevel: profile.activityLevel || 'Moderately active',
    gymAccess: profile.gymAccess || 'Commercial gym',
    availableEquipment: clampStringList(profile.availableEquipment, 25, 60),
    weeklySessionTarget: clampNumber(profile.weeklySessionTarget, 1, 7, 4),
    sessionDurationMin: clampNumber(profile.sessionDurationMin, 15, 180, 45),
    preferredTrainingStyle: clampStr(profile.preferredTrainingStyle, 120),
    dietaryPreference: profile.dietaryPreference || 'Non-vegetarian',
    allergies: clampStringList(profile.allergies, 20, 50),
    foodRestrictions: clampStringList(profile.foodRestrictions, 20, 50),
    mealsPerDay: clampNumber(profile.mealsPerDay, 1, 8, 3),
    preferredFoods: clampStringList(profile.preferredFoods, 25, 60),
    foodsToAvoid: clampStringList(profile.foodsToAvoid, 25, 60),
    nutritionBudget: profile.nutritionBudget || '',
    dailyCalorieTarget: clampNumber(profile.dailyCalorieTarget, 0, 10000, 0),
    dailyProteinTargetG: clampNumber(profile.dailyProteinTargetG, 0, 600, 0),
    dailyCarbTargetG: clampNumber(profile.dailyCarbTargetG, 0, 1200, 0),
    dailyFatTargetG: clampNumber(profile.dailyFatTargetG, 0, 400, 0),
  };

  return {
    profileMap,
    fitnessProfileMap,
    fitnessGoal: profile.primaryGoal || 'General Fitness',
  };
}

function mergeStoredMapsToUserProfile(
  rawDoc: Record<string, unknown>,
  displayName: string,
  email: string,
  avatarUrl: string
): UserProfile {
  const fallback = createDefaultBlankProfile(displayName, email, avatarUrl);

  // Support both new native-map schema AND backward-compatible legacy profileJson docs
  if (rawDoc.profile && typeof rawDoc.profile === 'object') {
    const p = rawDoc.profile as Partial<StoredProfileMap>;
    const fp = (rawDoc.fitnessProfile && typeof rawDoc.fitnessProfile === 'object'
      ? rawDoc.fitnessProfile
      : {}) as Partial<StoredFitnessProfileMap>;
    const storedGoal =
      typeof rawDoc.fitnessGoal === 'string' && rawDoc.fitnessGoal
        ? (rawDoc.fitnessGoal as FitnessGoal)
        : fallback.primaryGoal;

    return {
      ...fallback,
      ...p,
      ...fp,
      primaryGoal: storedGoal,
      email,
      avatarUrl: p.avatarUrl || avatarUrl || fallback.avatarUrl,
    };
  }

  // Legacy migration fallback
  const legacyProfile = safeLegacyJsonParse<Partial<UserProfile>>(rawDoc.profileJson, {});
  return {
    ...fallback,
    ...legacyProfile,
    email,
    avatarUrl: legacyProfile.avatarUrl || avatarUrl || fallback.avatarUrl,
  };
}

function sanitizeOnboardingDraft(draft: OnboardingDraft): OnboardingDraft {
  return {
    step: clampNumber(draft.step, 0, 5, 0),
    fullName: clampStr(draft.fullName, 120),
    age: clampStr(draft.age, 8),
    gender: clampStr(draft.gender, 40),
    heightCm: clampStr(draft.heightCm, 12),
    heightFt: clampStr(draft.heightFt, 8),
    heightIn: clampStr(draft.heightIn, 8),
    currentWeight: clampStr(draft.currentWeight, 12),
    targetWeight: clampStr(draft.targetWeight, 12),
    country: clampStr(draft.country, 80),
    units: draft.units === 'imperial' ? 'imperial' : 'metric',
    experienceLevel: draft.experienceLevel || 'Beginner',
    activityLevel: draft.activityLevel || 'Moderately active',
    gymAccess: draft.gymAccess || 'Commercial gym',
    availableEquipment: clampStringList(draft.availableEquipment, 25, 60),
    customEquipment: clampStr(draft.customEquipment, 200),
    weeklySessionTarget: clampNumber(draft.weeklySessionTarget, 1, 7, 4),
    sessionDurationMin: clampNumber(draft.sessionDurationMin, 15, 180, 45),
    primaryGoal: draft.primaryGoal || '',
    targetPace: draft.targetPace || 'Steady',
    targetDate: clampStr(draft.targetDate, 32),
    dietaryPreference: draft.dietaryPreference || 'Non-vegetarian',
    allergies: clampStringList(draft.allergies, 20, 50),
    foodRestrictions: clampStr(draft.foodRestrictions, 200),
    mealsPerDay: clampNumber(draft.mealsPerDay, 1, 8, 3),
    preferredFoods: clampStr(draft.preferredFoods, 240),
    foodsToAvoid: clampStr(draft.foodsToAvoid, 240),
    nutritionBudget: draft.nutritionBudget || '',
  };
}

function sanitizeWeekPlan(weekPlan: WorkoutDayPlan[]): WorkoutDayPlan[] {
  return weekPlan.slice(0, 7).map((day) => ({
    dayKey: clampStr(day.dayKey, 16),
    dayName: clampStr(day.dayName, 24),
    title: clampStr(day.title, 120),
    focus: clampStr(day.focus, 120),
    isRestDay: Boolean(day.isRestDay),
    durationMin: clampNumber(day.durationMin, 0, 300, 0),
    estimatedKcal: clampNumber(day.estimatedKcal, 0, 5000, 0),
    exercises: (day.exercises || []).slice(0, 20).map((ex) => ({
      id: clampStr(ex.id, 64),
      name: clampStr(ex.name, 100),
      muscleGroup: clampStr(ex.muscleGroup, 40),
      sets: clampNumber(ex.sets, 1, 20, 3),
      reps: clampStr(ex.reps, 24),
      restSeconds: clampNumber(ex.restSeconds, 15, 600, 90),
      suggestedWeightKg: clampNumber(ex.suggestedWeightKg, 0, 500, 0),
      notes: clampStr(ex.notes, 200),
      equipment: clampStr(ex.equipment, 80),
      requiredEquipTags: clampStringList(ex.requiredEquipTags, 8, 40),
    })),
  }));
}

// ============================================================================
// 1. Firebase Authentication Service Functions
// ============================================================================

export async function loginWithGoogle(): Promise<FirebaseUser> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function loginWithEmail(email: string, password: string): Promise<FirebaseUser> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function registerWithEmail(
  fullName: string,
  email: string,
  password: string
): Promise<FirebaseUser> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = fullName.trim().slice(0, 120);
  if (cleanName) {
    await updateFirebaseAuthProfile(cred.user, { displayName: cleanName });
  }
  await sendEmailVerification(cred.user);
  return cred.user;
}

export async function resetUserPassword(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('No signed-in user found.');
  await sendEmailVerification(user);
}

export async function reloadCurrentUser(): Promise<FirebaseUser | null> {
  const user = auth.currentUser;
  if (!user) return null;
  await user.reload();
  // Force-refresh ID token so Firestore rules immediately see email_verified == true
  await user.getIdToken(true);
  return auth.currentUser;
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

// ============================================================================
// 2. User Account & Onboarding Service Functions (users/{uid})
// ============================================================================

/**
 * Creates a brand-new user document under users/{auth.currentUser.uid}
 * with onboardingCompleted = false and native map structures.
 */
export async function createUserDocument(): Promise<LoadedUserProfileResult> {
  const user = requireVerifiedAuthUser();
  const uid = user.uid;
  const displayName = user.displayName?.trim() || user.email?.split('@')[0] || 'FitMind Athlete';
  const email = user.email || `${uid}@fitmind.user`;

  const blankProfile = createDefaultBlankProfile(displayName, email, user.photoURL || '');
  const targets = calculatePersonalizedTargets(blankProfile);
  const onboardingDraft = createEmptyOnboardingDraft(displayName);
  const plannerConfig = DEFAULT_PLANNER_CONFIG;
  const { profileMap, fitnessProfileMap } = splitUserProfileForStorage(blankProfile);

  const payload = {
    uid,
    email,
    profile: profileMap,
    fitnessProfile: fitnessProfileMap,
    fitnessGoal: '',
    onboardingCompleted: false,
    onboardingStep: 0,
    targets,
    onboardingDraft: sanitizeOnboardingDraft(onboardingDraft),
    plannerConfig,
    weekPlan: [] as WorkoutDayPlan[],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
  }

  return {
    exists: true,
    uid,
    email,
    onboardingCompleted: false,
    onboardingStep: 0,
    fitnessGoal: '',
    profile: blankProfile,
    targets,
    onboardingDraft,
    plannerConfig,
    weekPlan: [],
  };
}

const pendingProfileCreations = new Map<string, Promise<LoadedUserProfileResult>>();

/**
 * Idempotently ensures the authenticated verified user has a profile document in `users/{uid}`.
 * Deduplicates concurrent calls per UID so first sign-in never races on document creation.
 */
export async function ensureUserProfileDocument(): Promise<{
  profileDoc: LoadedUserProfileResult;
  created: boolean;
}> {
  const user = requireVerifiedAuthUser();
  const existing = await getUserProfile();
  if (existing.exists) {
    return { profileDoc: existing, created: false };
  }

  let inFlight = pendingProfileCreations.get(user.uid);
  if (!inFlight) {
    inFlight = createUserDocument().finally(() => {
      pendingProfileCreations.delete(user.uid);
    });
    pendingProfileCreations.set(user.uid, inFlight);
  }
  const createdDoc = await inFlight;
  return { profileDoc: createdDoc, created: true };
}

/**
 * Reads the authenticated user's profile document from users/{auth.currentUser.uid}.
 * Automatically handles backward-compatible reads from legacy JSON-string docs.
 */
export async function getUserProfile(): Promise<LoadedUserProfileResult> {
  const user = requireVerifiedAuthUser();
  const uid = user.uid;
  const displayName = user.displayName?.trim() || user.email?.split('@')[0] || 'FitMind Athlete';
  const email = user.email || `${uid}@fitmind.user`;

  let snap;
  try {
    snap = await getDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  if (!snap.exists()) {
    const blankProfile = createDefaultBlankProfile(displayName, email, user.photoURL || '');
    return {
      exists: false,
      uid,
      email,
      onboardingCompleted: false,
      onboardingStep: 0,
      fitnessGoal: '',
      profile: blankProfile,
      targets: calculatePersonalizedTargets(blankProfile),
      onboardingDraft: createEmptyOnboardingDraft(displayName),
      plannerConfig: DEFAULT_PLANNER_CONFIG,
      weekPlan: [],
    };
  }

  const data = snap.data() as Record<string, unknown>;
  const onboardingCompleted = Boolean(data.onboardingCompleted);
  const onboardingStep = typeof data.onboardingStep === 'number' ? data.onboardingStep : 0;
  const profile = mergeStoredMapsToUserProfile(data, displayName, email, user.photoURL || '');

  const targets = onboardingCompleted
    ? calculatePersonalizedTargets(profile)
    : data.targets && typeof data.targets === 'object'
    ? (data.targets as PersonalizedTargets)
    : safeLegacyJsonParse<PersonalizedTargets>(
        data.targetsJson,
        calculatePersonalizedTargets(profile)
      );

  const rawDraft =
    data.onboardingDraft && typeof data.onboardingDraft === 'object'
      ? (data.onboardingDraft as Partial<OnboardingDraft>)
      : safeLegacyJsonParse<Partial<OnboardingDraft>>(data.onboardingDraftJson, {});
  const onboardingDraft: OnboardingDraft = {
    ...createEmptyOnboardingDraft(profile.fullName),
    ...rawDraft,
  };

  const rawPlanner =
    data.plannerConfig && typeof data.plannerConfig === 'object'
      ? (data.plannerConfig as Partial<WorkoutPlannerConfig>)
      : safeLegacyJsonParse<Partial<WorkoutPlannerConfig>>(data.plannerConfigJson, {});
  const plannerConfig: WorkoutPlannerConfig = {
    ...DEFAULT_PLANNER_CONFIG,
    ...rawPlanner,
  };

  let weekPlan: WorkoutDayPlan[] = Array.isArray(data.weekPlan)
    ? (data.weekPlan as WorkoutDayPlan[])
    : safeLegacyJsonParse<WorkoutDayPlan[]>(data.weekPlanJson, []);

  if (onboardingCompleted && weekPlan.length === 0) {
    weekPlan = generatePersonalizedWeekPlan(plannerConfig, profile.gymAccess);
  }

  const fitnessGoal =
    typeof data.fitnessGoal === 'string' && data.fitnessGoal
      ? (data.fitnessGoal as FitnessGoal)
      : typeof data.selectedGoal === 'string' && data.selectedGoal
      ? (data.selectedGoal as FitnessGoal)
      : onboardingCompleted
      ? profile.primaryGoal
      : '';

  // One-time silent schema migration if legacy JSON fields exist on an old account doc
  if ('profileJson' in data || !('profile' in data)) {
    const { profileMap, fitnessProfileMap } = splitUserProfileForStorage(profile);
    const preservedCreatedAt =
      data.createdAt instanceof Timestamp ? data.createdAt : serverTimestamp();
    try {
      await setDoc(doc(db, 'users', uid), {
        uid,
        email,
        profile: profileMap,
        fitnessProfile: fitnessProfileMap,
        fitnessGoal,
        onboardingCompleted,
        onboardingStep,
        targets,
        onboardingDraft: sanitizeOnboardingDraft(onboardingDraft),
        plannerConfig,
        weekPlan: sanitizeWeekPlan(weekPlan),
        createdAt: preservedCreatedAt,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal: reads still succeed in memory and next save will persist
    }
  }

  return {
    exists: true,
    uid,
    email,
    onboardingCompleted,
    onboardingStep,
    fitnessGoal,
    profile,
    targets,
    onboardingDraft,
    plannerConfig,
    weekPlan,
  };
}

/**
 * Updates the authenticated user's profile, fitnessProfile, goal, targets, and training plan.
 */
export async function updateUserProfile(params: {
  profile: UserProfile;
  targets: PersonalizedTargets;
  plannerConfig?: WorkoutPlannerConfig;
  weekPlan?: WorkoutDayPlan[];
}): Promise<void> {
  const uid = requireAuthenticatedUid();
  const { profileMap, fitnessProfileMap, fitnessGoal } = splitUserProfileForStorage(params.profile);

  const patch: Record<string, unknown> = {
    profile: profileMap,
    fitnessProfile: fitnessProfileMap,
    fitnessGoal,
    targets: params.targets,
    updatedAt: serverTimestamp(),
  };

  if (params.plannerConfig) {
    patch.plannerConfig = params.plannerConfig;
  }
  if (params.weekPlan) {
    patch.weekPlan = sanitizeWeekPlan(params.weekPlan);
  }

  try {
    await updateDoc(doc(db, 'users', uid), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

/**
 * Persists an in-progress onboarding draft step so the user can resume later.
 */
export async function saveOnboardingDraftDoc(draft: OnboardingDraft): Promise<void> {
  const uid = requireAuthenticatedUid();
  try {
    await updateDoc(doc(db, 'users', uid), {
      onboardingStep: clampNumber(draft.step, 0, 4, 0),
      onboardingDraft: sanitizeOnboardingDraft(draft),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

/**
 * Completes onboarding for the authenticated user and marks onboardingCompleted = true.
 */
export async function saveFitnessOnboarding(params: {
  profile: UserProfile;
  targets: PersonalizedTargets;
  draft: OnboardingDraft;
  plannerConfig: WorkoutPlannerConfig;
  weekPlan: WorkoutDayPlan[];
}): Promise<void> {
  const uid = requireAuthenticatedUid();
  const { profileMap, fitnessProfileMap, fitnessGoal } = splitUserProfileForStorage(params.profile);

  try {
    await updateDoc(doc(db, 'users', uid), {
      profile: profileMap,
      fitnessProfile: fitnessProfileMap,
      fitnessGoal,
      onboardingCompleted: true,
      onboardingStep: 5,
      targets: params.targets,
      onboardingDraft: sanitizeOnboardingDraft({ ...params.draft, step: 4 }),
      plannerConfig: params.plannerConfig,
      weekPlan: sanitizeWeekPlan(params.weekPlan),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserTrainingPlan(params: {
  plannerConfig?: WorkoutPlannerConfig;
  weekPlan?: WorkoutDayPlan[];
}): Promise<void> {
  const uid = requireAuthenticatedUid();
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (params.plannerConfig) patch.plannerConfig = params.plannerConfig;
  if (params.weekPlan) patch.weekPlan = sanitizeWeekPlan(params.weekPlan);

  try {
    await updateDoc(doc(db, 'users', uid), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

// ============================================================================
// 3. Workout Records Service Functions (users/{uid}/workouts/{workoutId})
// ============================================================================

function sanitizeTrackedExercisesForFirestore(
  exercises?: TrackedExercise[]
): Array<Record<string, unknown>> {
  if (!Array.isArray(exercises)) return [];
  return exercises.slice(0, 35).map((ex, idx) => ({
    id: clampStr(ex.id || `ex-${idx + 1}`, 80),
    name: clampStr(ex.name || 'Exercise', 120),
    muscleGroup: clampStr(ex.muscleGroup || 'Full Body', 60),
    restSeconds: clampNumber(ex.restSeconds, 0, 600, 60),
    notes: clampStr(ex.notes || '', 240),
    sets: Array.isArray(ex.sets)
      ? ex.sets.slice(0, 20).map((s, sIdx) => ({
          setNumber: clampNumber(s.setNumber ?? sIdx + 1, 1, 50, sIdx + 1),
          weightKg: clampNumber(s.weightKg, 0, 1000, 0),
          reps: clampNumber(s.reps, 0, 500, 0),
          completed: Boolean(s.completed),
        }))
      : [],
  }));
}

function hydrateTrackedExercises(raw: unknown): TrackedExercise[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 35).map((item, idx) => {
    const ex = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const rawSets = Array.isArray(ex.sets) ? ex.sets : [];
    const sets: TrackedSet[] = rawSets.slice(0, 20).map((sItem, sIdx) => {
      const s = (sItem && typeof sItem === 'object' ? sItem : {}) as Record<string, unknown>;
      return {
        setNumber: Number(s.setNumber) || sIdx + 1,
        weightKg: Number(s.weightKg) || 0,
        reps: Number(s.reps) || 0,
        completed: Boolean(s.completed),
      };
    });
    return {
      id: String(ex.id || `ex-${idx + 1}`),
      name: String(ex.name || 'Exercise'),
      muscleGroup: String(ex.muscleGroup || 'Full Body'),
      restSeconds: Number(ex.restSeconds) || 60,
      notes: String(ex.notes || ''),
      sets,
    };
  });
}

export async function getWorkouts(maxItems = 60): Promise<CompletedWorkoutRecord[]> {
  const uid = requireAuthenticatedUid();
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'workouts'), orderBy('createdAt', 'desc'), limit(maxItems))
    );
    return snap.docs.map((d) => {
      const w = d.data();
      const updatedIso =
        w.updatedAt instanceof Timestamp
          ? w.updatedAt.toDate().toISOString()
          : typeof w.updatedAt === 'string'
          ? w.updatedAt
          : undefined;

      return normalizeLegacyWorkoutRecord({
        id: w.id || d.id,
        date: w.date || getLocalDateIso(),
        dayShort: w.dayShort || getDayShortFromLocalIso(w.date || getLocalDateIso()),
        title: w.title || 'Workout',
        muscleGroups: Array.isArray(w.muscleGroups) ? w.muscleGroups : [],
        durationMin: Number(w.durationMin) || 0,
        calories: Number(w.calories) || 0,
        totalVolumeKg: Number(w.totalVolumeKg) || 0,
        completedSets: Number(w.completedSets) || 0,
        totalExercises: Number(w.totalExercises) || 0,
        personalRecords: Array.isArray(w.personalRecords) ? w.personalRecords : [],
        exercises: hydrateTrackedExercises(w.exercises),
        notes: typeof w.notes === 'string' ? w.notes : '',
        updatedAt: updatedIso,
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/workouts`);
  }
}

export async function saveWorkoutRecord(
  record: CompletedWorkoutRecord
): Promise<{ rulePending: boolean }> {
  const uid = requireAuthenticatedUid();
  const safeDate = isValidIsoDate(record.date) ? record.date : getLocalDateIso();
  const legacyPayload = {
    id: clampStr(record.id, 128),
    userId: uid,
    date: clampStr(safeDate, 20),
    dayShort: clampStr(record.dayShort || getDayShortFromLocalIso(safeDate), 10),
    title: clampStr(record.title, 140),
    muscleGroups: clampStringList(record.muscleGroups, 12, 40),
    durationMin: clampNumber(record.durationMin, 0, 600, 0),
    calories: clampNumber(record.calories, 0, 10000, 0),
    totalVolumeKg: clampNumber(record.totalVolumeKg, 0, 500000, 0),
    completedSets: clampNumber(record.completedSets, 0, 250, 0),
    totalExercises: clampNumber(record.totalExercises, 0, 50, 0),
    personalRecords: clampStringList(record.personalRecords, 20, 120),
    createdAt: serverTimestamp(),
  };

  const fullPayload = {
    ...legacyPayload,
    exercises: sanitizeTrackedExercisesForFirestore(record.exercises),
    notes: clampStr(record.notes || '', 1000),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'workouts', legacyPayload.id), fullPayload);
    return { rulePending: false };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      // Backward compatibility: deployed firestore.rules may still enforce Phase-1 keys only
      try {
        await setDoc(doc(db, 'users', uid, 'workouts', legacyPayload.id), legacyPayload);
        return { rulePending: true };
      } catch (legacyErr) {
        handleFirestoreError(
          legacyErr,
          OperationType.CREATE,
          `users/${uid}/workouts/${legacyPayload.id}`
        );
      }
    }
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/workouts/${legacyPayload.id}`);
  }
}

export async function updateWorkoutRecord(
  record: CompletedWorkoutRecord
): Promise<{ rulePending: boolean }> {
  const uid = requireAuthenticatedUid();
  const safeDate = isValidIsoDate(record.date) ? record.date : getLocalDateIso();

  try {
    await updateDoc(doc(db, 'users', uid, 'workouts', record.id), {
      date: clampStr(safeDate, 20),
      dayShort: clampStr(record.dayShort || getDayShortFromLocalIso(safeDate), 10),
      title: clampStr(record.title, 140),
      muscleGroups: clampStringList(record.muscleGroups, 12, 40),
      durationMin: clampNumber(record.durationMin, 0, 600, 0),
      calories: clampNumber(record.calories, 0, 10000, 0),
      totalVolumeKg: clampNumber(record.totalVolumeKg, 0, 500000, 0),
      completedSets: clampNumber(record.completedSets, 0, 250, 0),
      totalExercises: clampNumber(record.totalExercises, 0, 50, 0),
      personalRecords: clampStringList(record.personalRecords, 20, 120),
      exercises: sanitizeTrackedExercisesForFirestore(record.exercises),
      notes: clampStr(record.notes || '', 1000),
      updatedAt: serverTimestamp(),
    });
    return { rulePending: false };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      return { rulePending: true };
    }
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/workouts/${record.id}`);
  }
}

export async function deleteWorkoutRecord(workoutId: string): Promise<void> {
  const uid = requireAuthenticatedUid();
  try {
    await deleteDoc(doc(db, 'users', uid, 'workouts', workoutId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/workouts/${workoutId}`);
  }
}

// ============================================================================
// 4. Nutrition Logs Service Functions (users/{uid}/nutritionLogs/{logId})
// ============================================================================

const VALID_NUTRITION_DATA_TYPES = new Set([
  'verified_composition',
  'standard_recipe_estimate',
  'user_recipe',
  'approximate_estimate',
  'user_provided',
]);

const VALID_CONFIDENCE_LEVELS = new Set(['HIGH', 'MEDIUM', 'LOW']);

function buildExtendedNutritionFields(item: FoodLogItem): Record<string, unknown> {
  const fiberVal = item.fiberG ?? item.provenance?.fiberG;
  const servingUnit = item.servingUnit || item.provenance?.servingUnit;
  const servingWeightGrams = item.servingWeightGrams ?? item.provenance?.servingWeightGrams;
  const sourceName = item.sourceName || item.provenance?.sourceName;
  const sourceReference = item.sourceReference || item.provenance?.sourceReference;
  const dataType = item.dataType || item.provenance?.dataType;
  const confidence = item.confidence || item.provenance?.confidence;
  const loggedAt = item.loggedAt || item.provenance?.loggedAt || new Date().toISOString();

  const extra: Record<string, unknown> = {
    fiberG: clampNumber(fiberVal, 0, 300, 0),
    loggedAt: clampStr(loggedAt, 40),
  };

  if (servingUnit) {
    extra.servingUnit = clampStr(servingUnit, 32);
  }
  if (typeof servingWeightGrams === 'number' && Number.isFinite(servingWeightGrams) && servingWeightGrams >= 0) {
    extra.servingWeightGrams = clampNumber(servingWeightGrams, 0, 10000, 0);
  }
  if (sourceName) {
    extra.sourceName = clampStr(sourceName, 140);
  }
  if (sourceReference) {
    extra.sourceReference = clampStr(sourceReference, 180);
  }
  if (dataType && VALID_NUTRITION_DATA_TYPES.has(dataType)) {
    extra.dataType = dataType;
  }
  if (confidence && VALID_CONFIDENCE_LEVELS.has(confidence)) {
    extra.confidence = confidence;
  }
  return extra;
}

export async function getNutritionLogs(maxItems = 120): Promise<FoodLogItem[]> {
  const uid = requireAuthenticatedUid();
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'nutritionLogs'),
        orderBy('createdAt', 'desc'),
        limit(maxItems)
      )
    );
    return snap.docs.map((d) => {
      const f = d.data();
      const createdIso =
        f.createdAt instanceof Timestamp
          ? f.createdAt.toDate().toISOString()
          : typeof f.loggedAt === 'string'
          ? f.loggedAt
          : undefined;
      return normalizeLegacyNutritionLog({
        id: f.id || d.id,
        date: isValidIsoDate(f.date) ? f.date : getLocalDateIso(),
        slot: f.slot || 'Lunch',
        name: f.name || '',
        category: f.category || 'Complete Meal',
        servingSize: f.servingSize || '1 serving',
        quantity: Number(f.quantity) || 1,
        calories: Number(f.calories) || 0,
        proteinG: Number(f.proteinG) || 0,
        carbsG: Number(f.carbsG) || 0,
        fatG: Number(f.fatG) || 0,
        fiberG: typeof f.fiberG === 'number' ? Number(f.fiberG) : undefined,
        servingUnit: typeof f.servingUnit === 'string' ? f.servingUnit : undefined,
        servingWeightGrams:
          typeof f.servingWeightGrams === 'number' ? Number(f.servingWeightGrams) : undefined,
        sourceName: typeof f.sourceName === 'string' ? f.sourceName : undefined,
        sourceReference: typeof f.sourceReference === 'string' ? f.sourceReference : undefined,
        dataType:
          typeof f.dataType === 'string' && VALID_NUTRITION_DATA_TYPES.has(f.dataType)
            ? (f.dataType as FoodLogItem['dataType'])
            : undefined,
        confidence:
          typeof f.confidence === 'string' && VALID_CONFIDENCE_LEVELS.has(f.confidence)
            ? (f.confidence as FoodLogItem['confidence'])
            : undefined,
        loggedAt: typeof f.loggedAt === 'string' ? f.loggedAt : createdIso,
        time: f.time || '12:00 PM',
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/nutritionLogs`);
  }
}

export async function createNutritionLog(
  item: FoodLogItem
): Promise<{ rulePending: boolean }> {
  const uid = requireAuthenticatedUid();
  const safeDate = isValidIsoDate(item.date) ? item.date : getLocalDateIso();
  const legacyPayload = {
    id: clampStr(item.id, 128),
    userId: uid,
    date: clampStr(safeDate, 20),
    slot: item.slot,
    name: clampStr(item.name, 140),
    category: clampStr(item.category, 40),
    servingSize: clampStr(item.servingSize, 80),
    quantity: clampNumber(item.quantity, 0, 50, 1),
    calories: clampNumber(item.calories, 0, 10000, 0),
    proteinG: clampNumber(item.proteinG, 0, 500, 0),
    carbsG: clampNumber(item.carbsG, 0, 1000, 0),
    fatG: clampNumber(item.fatG, 0, 500, 0),
    time: clampStr(item.time, 24),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const fullPayload = {
    ...legacyPayload,
    category: clampStr(item.category, 60),
    servingSize: clampStr(item.servingSize, 100),
    ...buildExtendedNutritionFields(item),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'nutritionLogs', legacyPayload.id), fullPayload);
    return { rulePending: false };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      try {
        await setDoc(doc(db, 'users', uid, 'nutritionLogs', legacyPayload.id), legacyPayload);
        return { rulePending: true };
      } catch (legacyErr) {
        handleFirestoreError(
          legacyErr,
          OperationType.CREATE,
          `users/${uid}/nutritionLogs/${legacyPayload.id}`
        );
      }
    }
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/nutritionLogs/${legacyPayload.id}`);
  }
}

export async function updateNutritionLogDoc(
  item: FoodLogItem
): Promise<{ rulePending: boolean }> {
  const uid = requireAuthenticatedUid();
  const legacyPatch = {
    slot: item.slot,
    name: clampStr(item.name, 140),
    category: clampStr(item.category, 40),
    servingSize: clampStr(item.servingSize, 80),
    quantity: clampNumber(item.quantity, 0, 50, 1),
    calories: clampNumber(item.calories, 0, 10000, 0),
    proteinG: clampNumber(item.proteinG, 0, 500, 0),
    carbsG: clampNumber(item.carbsG, 0, 1000, 0),
    fatG: clampNumber(item.fatG, 0, 500, 0),
    time: clampStr(item.time, 24),
    updatedAt: serverTimestamp(),
  };

  const fullPatch = {
    ...legacyPatch,
    ...(isValidIsoDate(item.date) ? { date: item.date } : {}),
    category: clampStr(item.category, 60),
    servingSize: clampStr(item.servingSize, 100),
    ...buildExtendedNutritionFields(item),
  };

  try {
    await updateDoc(doc(db, 'users', uid, 'nutritionLogs', item.id), fullPatch);
    return { rulePending: false };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      try {
        await updateDoc(doc(db, 'users', uid, 'nutritionLogs', item.id), legacyPatch);
        return { rulePending: true };
      } catch (legacyErr) {
        handleFirestoreError(
          legacyErr,
          OperationType.UPDATE,
          `users/${uid}/nutritionLogs/${item.id}`
        );
      }
    }
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/nutritionLogs/${item.id}`);
  }
}

export async function deleteNutritionLogDoc(logId: string): Promise<void> {
  const uid = requireAuthenticatedUid();
  try {
    await deleteDoc(doc(db, 'users', uid, 'nutritionLogs', logId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/nutritionLogs/${logId}`);
  }
}

// ============================================================================
// 5. Body Tracking Service Functions (weightHistory & measurements)
// ============================================================================

export async function getWeightHistory(
  fallbackWeightKg = 0,
  maxItems = 40
): Promise<WeightHistoryEntry[]> {
  const uid = requireAuthenticatedUid();
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'weightHistory'),
        orderBy('createdAt', 'desc'),
        limit(maxItems)
      )
    );
    return snap.docs.map((d) => {
      const w = d.data();
      return {
        id: w.id || d.id,
        date: w.date || '',
        weightKg: Number(w.weightKg) || fallbackWeightKg,
        note: w.note || '',
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/weightHistory`);
  }
}

export async function addWeightHistoryEntry(entry: WeightHistoryEntry): Promise<void> {
  const uid = requireAuthenticatedUid();
  const payload = {
    id: clampStr(entry.id, 128),
    userId: uid,
    date: clampStr(entry.date, 20),
    weightKg: clampNumber(entry.weightKg, 16, 400, 70),
    note: clampStr(entry.note, 240),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'weightHistory', payload.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/weightHistory/${payload.id}`);
  }
}

export async function getMeasurements(
  fallbackWeightKg = 0,
  maxItems = 40
): Promise<MeasurementRecord[]> {
  const uid = requireAuthenticatedUid();
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'measurements'),
        orderBy('createdAt', 'desc'),
        limit(maxItems)
      )
    );
    return snap.docs.map((d) => {
      const m = d.data();
      return {
        id: m.id || d.id,
        date: m.date || '',
        weightKg: Number(m.weightKg) || fallbackWeightKg,
        bodyFatPct: Number(m.bodyFatPct) || 0,
        chestCm: Number(m.chestCm) || 0,
        waistCm: Number(m.waistCm) || 0,
        hipsCm: Number(m.hipsCm) || 0,
        armsCm: Number(m.armsCm) || 0,
        thighsCm: Number(m.thighsCm) || 0,
        calvesCm: Number(m.calvesCm) || 0,
        note: m.note || '',
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/measurements`);
  }
}

export async function addMeasurementRecord(entry: MeasurementRecord): Promise<void> {
  const uid = requireAuthenticatedUid();
  const payload = {
    id: clampStr(entry.id, 128),
    userId: uid,
    date: clampStr(entry.date, 20),
    weightKg: clampNumber(entry.weightKg, 16, 400, 70),
    bodyFatPct: clampNumber(entry.bodyFatPct, 0, 75, 0),
    chestCm: clampNumber(entry.chestCm, 0, 250, 0),
    waistCm: clampNumber(entry.waistCm, 0, 250, 0),
    hipsCm: clampNumber(entry.hipsCm, 0, 250, 0),
    armsCm: clampNumber(entry.armsCm, 0, 100, 0),
    thighsCm: clampNumber(entry.thighsCm, 0, 150, 0),
    calvesCm: clampNumber(entry.calvesCm, 0, 100, 0),
    note: clampStr(entry.note, 240),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'measurements', payload.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/measurements/${payload.id}`);
  }
}

// ============================================================================
// 6. Date-Based Health Logs & Habits Service Functions
//    (users/{uid}/healthLogs/{YYYY-MM-DD} + legacy fallback for 'current')
// ============================================================================

function parseDailyHealthLogDoc(
  docId: string,
  data: Record<string, unknown>,
  defaults: { waterGoalMl: number; sleepGoalHours: number; stepGoal: number }
): DailyHealthLogRecord {
  const waterEntries: WaterEntry[] = Array.isArray(data.waterEntries)
    ? (data.waterEntries as WaterEntry[])
    : safeLegacyJsonParse<WaterEntry[]>(data.waterEntriesJson, []);
  const sleepEntries: SleepEntry[] = Array.isArray(data.sleepEntries)
    ? (data.sleepEntries as SleepEntry[])
    : safeLegacyJsonParse<SleepEntry[]>(data.sleepEntriesJson, []);
  const weeklySteps: Array<{ day: string; steps: number }> | undefined =
    Array.isArray(data.weeklySteps) && data.weeklySteps.length === 7
      ? (data.weeklySteps as Array<{ day: string; steps: number }>)
      : typeof data.weeklyStepsJson === 'string'
      ? safeLegacyJsonParse<Array<{ day: string; steps: number }>>(
          data.weeklyStepsJson,
          createEmptyWeeklySteps()
        )
      : undefined;

  const rawCompletions =
    data.habitCompletions && typeof data.habitCompletions === 'object'
      ? (data.habitCompletions as Record<string, unknown>)
      : {};
  const habitCompletions: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(rawCompletions)) {
    habitCompletions[k] = Boolean(v);
  }

  const resolvedDate = isValidIsoDate(String(data.date || ''))
    ? String(data.date)
    : isValidIsoDate(docId)
    ? docId
    : getLocalDateIso();

  return {
    id: isValidIsoDate(docId) ? docId : resolvedDate,
    date: resolvedDate,
    waterGoalMl: Number(data.waterGoalMl) || defaults.waterGoalMl,
    sleepGoalHours: Number(data.sleepGoalHours) || defaults.sleepGoalHours,
    stepGoal: Number(data.stepGoal) || defaults.stepGoal,
    stepsToday: Number(data.stepsToday) || 0,
    waterEntries,
    sleepEntries,
    weeklySteps,
    recoveryScore: typeof data.recoveryScore === 'number' ? Number(data.recoveryScore) : undefined,
    recoveryNote: typeof data.recoveryNote === 'string' ? data.recoveryNote : '',
    habitCompletions,
    updatedAt:
      data.updatedAt instanceof Timestamp
        ? data.updatedAt.toDate().toISOString()
        : typeof data.updatedAt === 'string'
        ? data.updatedAt
        : undefined,
  };
}

export function deriveWeeklyStepsFromDailyLogs(
  byDate: Record<string, DailyHealthLogRecord>,
  endDateIso: string = getLocalDateIso()
): Array<{ day: string; steps: number }> {
  const last7Dates = getPastLocalDateIsos(7, endDateIso);
  return last7Dates.map((dateIso) => ({
    day: getDayShortFromLocalIso(dateIso),
    steps: byDate[dateIso]?.stepsToday ?? 0,
  }));
}

export async function getDailyHealthLogs(
  defaults: {
    waterGoalMl: number;
    sleepGoalHours: number;
    stepGoal: number;
  },
  maxDays = 35
): Promise<{
  byDate: Record<string, DailyHealthLogRecord>;
  todayLog: StoredHealthLogPayload;
}> {
  const uid = requireAuthenticatedUid();
  const todayIso = getLocalDateIso();

  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'healthLogs'), limit(Math.min(60, maxDays + 5)))
    );

    const byDate: Record<string, DailyHealthLogRecord> = {};
    let legacyCurrentDoc: DailyHealthLogRecord | null = null;

    for (const d of snap.docs) {
      const data = d.data() as Record<string, unknown>;
      if (d.id === 'current') {
        legacyCurrentDoc = parseDailyHealthLogDoc(d.id, data, defaults);
      } else if (isValidIsoDate(d.id)) {
        byDate[d.id] = parseDailyHealthLogDoc(d.id, data, defaults);
      }
    }

    // Non-destructive, idempotent migration from legacy `healthLogs/current`
    if (legacyCurrentDoc) {
      const migrated = buildMigratedDailyHealthLogFromLegacy(
        legacyCurrentDoc,
        byDate,
        todayIso
      );
      if (migrated) {
        byDate[migrated.date] = migrated;
        // Persist migrated date-keyed doc asynchronously without deleting `current`
        void upsertDailyHealthLog(migrated.date, {
          ...migrated,
          weeklySteps: deriveWeeklyStepsFromDailyLogs(byDate, todayIso),
        }).catch(() => {});
      }
    }

    const derivedWeekly = deriveWeeklyStepsFromDailyLogs(byDate, todayIso);
    const todayRecord = byDate[todayIso];

    const todayLog: StoredHealthLogPayload = todayRecord
      ? {
          date: todayIso,
          waterGoalMl: todayRecord.waterGoalMl,
          sleepGoalHours: todayRecord.sleepGoalHours,
          stepGoal: todayRecord.stepGoal,
          stepsToday: todayRecord.stepsToday,
          waterEntries: todayRecord.waterEntries,
          sleepEntries: todayRecord.sleepEntries,
          weeklySteps: derivedWeekly,
          recoveryScore: todayRecord.recoveryScore,
          recoveryNote: todayRecord.recoveryNote ?? '',
          habitCompletions: todayRecord.habitCompletions ?? {},
        }
      : {
          date: todayIso,
          waterGoalMl: defaults.waterGoalMl,
          sleepGoalHours: defaults.sleepGoalHours,
          stepGoal: defaults.stepGoal,
          stepsToday: 0,
          waterEntries: [],
          sleepEntries: [],
          weeklySteps: derivedWeekly,
          recoveryNote: '',
          habitCompletions: {},
        };

    return { byDate, todayLog };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/healthLogs`);
  }
}

export async function getHealthLog(defaults: {
  waterGoalMl: number;
  sleepGoalHours: number;
  stepGoal: number;
}): Promise<StoredHealthLogPayload> {
  const { todayLog } = await getDailyHealthLogs(defaults);
  return todayLog;
}

export async function upsertDailyHealthLog(
  dateIso: string,
  next: StoredHealthLogPayload
): Promise<{ rulePending: boolean }> {
  const uid = requireAuthenticatedUid();
  const safeDate = isValidIsoDate(dateIso) ? dateIso : getLocalDateIso();
  const ref = doc(db, 'users', uid, 'healthLogs', safeDate);

  const sanitizedWater = next.waterEntries.slice(0, 40).map((w) => ({
    id: clampStr(w.id, 64),
    time: clampStr(w.time, 24),
    amountMl: clampNumber(w.amountMl, 0, 5000, 0),
  }));

  const sanitizedSleep = next.sleepEntries.slice(0, 30).map((s) => ({
    id: clampStr(s.id, 64),
    date: clampStr(s.date || safeDate, 20),
    bedtime: clampStr(s.bedtime, 16),
    wakeTime: clampStr(s.wakeTime, 16),
    durationHours: clampNumber(s.durationHours, 0, 24, 0),
    quality: s.quality || 'Good',
  }));

  const sanitizedWeeklySteps =
    Array.isArray(next.weeklySteps) && next.weeklySteps.length === 7
      ? next.weeklySteps.map((s) => ({
          day: clampStr(s.day, 10),
          steps: clampNumber(s.steps, 0, 150000, 0),
        }))
      : createEmptyWeeklySteps();

  const sanitizedHabitCompletions: Record<string, boolean> = {};
  if (next.habitCompletions && typeof next.habitCompletions === 'object') {
    for (const [k, v] of Object.entries(next.habitCompletions).slice(0, 40)) {
      sanitizedHabitCompletions[clampStr(k, 80)] = Boolean(v);
    }
  }

  const legacyBasePayload = {
    id: safeDate,
    userId: uid,
    date: safeDate,
    waterGoalMl: clampNumber(next.waterGoalMl, 0, 15000, 2500),
    sleepGoalHours: clampNumber(next.sleepGoalHours, 0, 18, 7.5),
    stepGoal: clampNumber(next.stepGoal, 0, 100000, 8500),
    stepsToday: clampNumber(next.stepsToday, 0, 150000, 0),
    waterEntries: sanitizedWater,
    sleepEntries: sanitizedSleep,
    weeklySteps: sanitizedWeeklySteps,
    updatedAt: serverTimestamp(),
  };

  const fullPayload = {
    ...legacyBasePayload,
    ...(typeof next.recoveryScore === 'number'
      ? { recoveryScore: clampNumber(next.recoveryScore, 0, 100, 0) }
      : {}),
    recoveryNote: clampStr(next.recoveryNote || '', 400),
    habitCompletions: sanitizedHabitCompletions,
  };

  try {
    const existing = await getDoc(ref);
    const createdAtVal =
      existing.exists() && existing.data().createdAt instanceof Timestamp
        ? existing.data().createdAt
        : serverTimestamp();

    try {
      await setDoc(ref, {
        ...fullPayload,
        createdAt: createdAtVal,
      });
      return { rulePending: false };
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        // Fallback for deployed Phase-1 rules: still writes per-day doc `healthLogs/{YYYY-MM-DD}`!
        await setDoc(ref, {
          ...legacyBasePayload,
          createdAt: createdAtVal,
        });
        return { rulePending: true };
      }
      throw err;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/healthLogs/${safeDate}`);
  }
}

export async function upsertHealthLog(
  next: StoredHealthLogPayload
): Promise<{ rulePending: boolean }> {
  const targetDate = isValidIsoDate(next.date) ? next.date : getLocalDateIso();
  return upsertDailyHealthLog(targetDate, next);
}

export async function getHabits(maxItems = 30): Promise<DailyHabit[]> {
  const uid = requireAuthenticatedUid();
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'habits'), limit(maxItems)));
    return snap.docs.map((d) => {
      const h = d.data();
      return {
        id: h.id || d.id,
        name: h.name || '',
        category: h.category || 'Recovery',
        targetLabel: h.targetLabel || 'Daily',
        streakDays: Number(h.streakDays) || 0,
        completed: Boolean(h.completed),
        weekHistory:
          Array.isArray(h.weekHistory) && h.weekHistory.length === 7
            ? h.weekHistory.map(Boolean)
            : [false, false, false, false, false, false, false],
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/habits`);
  }
}

export async function createHabitRecord(habit: DailyHabit): Promise<void> {
  const uid = requireAuthenticatedUid();
  const payload = {
    id: clampStr(habit.id, 128),
    userId: uid,
    name: clampStr(habit.name, 100),
    category: clampStr(habit.category, 40),
    targetLabel: clampStr(habit.targetLabel || 'Daily', 80),
    streakDays: clampNumber(habit.streakDays, 0, 5000, 0),
    completed: Boolean(habit.completed),
    weekHistory:
      habit.weekHistory.length === 7
        ? habit.weekHistory.map(Boolean)
        : [false, false, false, false, false, false, false],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'habits', payload.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/habits/${payload.id}`);
  }
}

export async function updateHabitRecord(
  habitId: string,
  updates: Partial<Pick<DailyHabit, 'name' | 'category' | 'targetLabel' | 'streakDays' | 'completed' | 'weekHistory'>>
): Promise<void> {
  const uid = requireAuthenticatedUid();
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.name !== undefined) patch.name = clampStr(updates.name, 100);
  if (updates.category !== undefined) patch.category = clampStr(updates.category, 40);
  if (updates.targetLabel !== undefined) patch.targetLabel = clampStr(updates.targetLabel || 'Daily', 80);
  if (updates.streakDays !== undefined) patch.streakDays = clampNumber(updates.streakDays, 0, 5000, 0);
  if (updates.completed !== undefined) patch.completed = Boolean(updates.completed);
  if (updates.weekHistory !== undefined && updates.weekHistory.length === 7) {
    patch.weekHistory = updates.weekHistory.map(Boolean);
  }

  try {
    await updateDoc(doc(db, 'users', uid, 'habits', habitId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/habits/${habitId}`);
  }
}

export async function deleteHabitRecord(habitId: string): Promise<void> {
  const uid = requireAuthenticatedUid();
  try {
    await deleteDoc(doc(db, 'users', uid, 'habits', habitId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/habits/${habitId}`);
  }
}

// ============================================================================
// 7. Personal Recipes Service Functions (users/{uid}/recipes/{recipeId})
// ============================================================================

function sanitizeRecipeIngredientForFirestore(ing: RecipeIngredient): Record<string, unknown> {
  return {
    id: clampStr(ing.id, 80),
    query: clampStr(ing.query, 120),
    foodId: ing.foodId ? clampStr(ing.foodId, 80) : '',
    foodName: clampStr(ing.foodName, 120),
    quantity: clampNumber(ing.quantity, 0, 5000, 1),
    servingUnit: clampStr(ing.servingUnit, 16),
    portionSize: clampStr(ing.portionSize, 16),
    preparationStyle: clampStr(ing.preparationStyle, 20),
    consumedWeightGrams: clampNumber(ing.consumedWeightGrams, 0, 50000, 0),
    weightResolutionNote: clampStr(ing.weightResolutionNote, 180),
    calories: clampNumber(ing.calories, 0, 50000, 0),
    proteinG: clampNumber(ing.proteinG, 0, 2000, 0),
    carbsG: clampNumber(ing.carbsG, 0, 4000, 0),
    fatG: clampNumber(ing.fatG, 0, 2000, 0),
    fiberG: clampNumber(ing.fiberG, 0, 1000, 0),
    sourceName: clampStr(ing.sourceName, 140),
    sourceReference: clampStr(ing.sourceReference, 200),
    dataType: clampStr(ing.dataType, 40),
    confidence: clampStr(ing.confidence, 12),
    assumptions: clampStringList(ing.assumptions, 5, 160),
    status: clampStr(ing.status, 24),
  };
}

function sanitizeRecipeImageForFirestore(imageUrl?: string): string {
  const clean = (imageUrl ?? '').trim();
  // Never store base64 data URLs inside Firestore documents (1MB doc limit)
  if (!clean || clean.startsWith('data:')) return '';
  const result = validateExternalHttpsImageUrl(clean);
  return result.valid ? result.sanitizedUrl : '';
}

function isPermissionDeniedError(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  const msg = err instanceof Error ? err.message : String(err);
  return (
    code === 'permission-denied' ||
    msg.includes('permission-denied') ||
    msg.includes('Missing or insufficient permissions')
  );
}

export async function getUserRecipes(
  maxItems = 60
): Promise<{ recipes: UserRecipe[]; rulePending: boolean }> {
  const uid = requireAuthenticatedUid();
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'recipes'),
        orderBy('updatedAt', 'desc'),
        limit(maxItems)
      )
    );
    const recipes: UserRecipe[] = snap.docs.map((d) => {
      const r = d.data();
      const per = (r.perServingNutrition && typeof r.perServingNutrition === 'object'
        ? r.perServingNutrition
        : {}) as Record<string, unknown>;
      const rawIngredients = Array.isArray(r.ingredients) ? r.ingredients : [];
      const ingredients: RecipeIngredient[] = rawIngredients.map((ing: Record<string, unknown>) => ({
        id: String(ing.id || `ing-${Math.random().toString(36).slice(2, 6)}`),
        query: String(ing.query || ing.foodName || ''),
        foodId: typeof ing.foodId === 'string' && ing.foodId ? ing.foodId : null,
        foodName: String(ing.foodName || ''),
        quantity: Number(ing.quantity) || 1,
        servingUnit: (ing.servingUnit || 'g') as RecipeIngredient['servingUnit'],
        portionSize: (ing.portionSize || 'medium') as RecipeIngredient['portionSize'],
        preparationStyle: (ing.preparationStyle || 'standard') as RecipeIngredient['preparationStyle'],
        consumedWeightGrams: Number(ing.consumedWeightGrams) || 0,
        weightResolutionNote: String(ing.weightResolutionNote || ''),
        calories: Number(ing.calories) || 0,
        proteinG: Number(ing.proteinG) || 0,
        carbsG: Number(ing.carbsG) || 0,
        fatG: Number(ing.fatG) || 0,
        fiberG: Number(ing.fiberG) || 0,
        sourceName: String(ing.sourceName || ''),
        sourceReference: String(ing.sourceReference || ''),
        dataType: (ing.dataType || 'standard_recipe_estimate') as RecipeIngredient['dataType'],
        confidence: (ing.confidence || 'MEDIUM') as RecipeIngredient['confidence'],
        assumptions: Array.isArray(ing.assumptions) ? ing.assumptions.map(String) : [],
        status: (ing.status || 'matched') as RecipeIngredient['status'],
      }));

      const createdIso =
        r.createdAt instanceof Timestamp
          ? r.createdAt.toDate().toISOString()
          : typeof r.createdAt === 'string'
          ? r.createdAt
          : new Date().toISOString();
      const updatedIso =
        r.updatedAt instanceof Timestamp
          ? r.updatedAt.toDate().toISOString()
          : typeof r.updatedAt === 'string'
          ? r.updatedAt
          : createdIso;

      return {
        id: String(r.id || d.id),
        userId: String(r.userId || uid),
        recipeName: String(r.recipeName || 'Untitled Recipe'),
        description: String(r.description || ''),
        foodCategory: (r.foodCategory || 'Indian Meals') as UserRecipe['foodCategory'],
        ingredients,
        totalWeightGrams: Number(r.totalWeightGrams) || 0,
        totalCalories: Number(r.totalCalories) || 0,
        totalProtein: Number(r.totalProtein) || 0,
        totalCarbohydrates: Number(r.totalCarbohydrates) || 0,
        totalFat: Number(r.totalFat) || 0,
        totalFiber: Number(r.totalFiber) || 0,
        servingCount: Math.max(1, Number(r.servingCount) || 1),
        perServingNutrition: {
          weightGrams: Number(per.weightGrams) || 0,
          calories: Number(per.calories) || 0,
          proteinG: Number(per.proteinG) || 0,
          carbsG: Number(per.carbsG) || 0,
          fatG: Number(per.fatG) || 0,
          fiberG: Number(per.fiberG) || 0,
        },
        preparationMethod: String(r.preparationMethod || ''),
        imageUrl: typeof r.imageUrl === 'string' ? r.imageUrl : '',
        isFavorite: Boolean(r.isFavorite),
        provenanceSummary: (r.provenanceSummary || 'standard_estimates') as UserRecipe['provenanceSummary'],
        createdAt: createdIso,
        updatedAt: updatedIso,
      };
    });
    return { recipes, rulePending: false };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      return { recipes: [], rulePending: true };
    }
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/recipes`);
  }
}

async function readApiErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: unknown };
    if (typeof data?.error === 'string' && data.error.trim().length > 0) {
      return data.error.trim();
    }
  } catch {
    // Non-JSON error body
  }
  return fallback;
}

function buildRecipeApiPayload(
  recipe: UserRecipe,
  includeId: boolean
): Record<string, unknown> {
  const safeId = clampStr(recipe.id, 128);
  const payload: Record<string, unknown> = {
    recipeName: clampStr(recipe.recipeName, 120),
    description: clampStr(recipe.description, 400),
    foodCategory: clampStr(recipe.foodCategory, 40),
    ingredients: recipe.ingredients.slice(0, 30).map(sanitizeRecipeIngredientForFirestore),
    totalWeightGrams: clampNumber(recipe.totalWeightGrams, 0, 50000, 0),
    totalCalories: clampNumber(recipe.totalCalories, 0, 50000, 0),
    totalProtein: clampNumber(recipe.totalProtein, 0, 3000, 0),
    totalCarbohydrates: clampNumber(recipe.totalCarbohydrates, 0, 6000, 0),
    totalFat: clampNumber(recipe.totalFat, 0, 3000, 0),
    totalFiber: clampNumber(recipe.totalFiber, 0, 1500, 0),
    servingCount: clampNumber(recipe.servingCount, 1, 50, 1),
    perServingNutrition: {
      weightGrams: clampNumber(recipe.perServingNutrition.weightGrams, 0, 25000, 0),
      calories: clampNumber(recipe.perServingNutrition.calories, 0, 15000, 0),
      proteinG: clampNumber(recipe.perServingNutrition.proteinG, 0, 1000, 0),
      carbsG: clampNumber(recipe.perServingNutrition.carbsG, 0, 2000, 0),
      fatG: clampNumber(recipe.perServingNutrition.fatG, 0, 1000, 0),
      fiberG: clampNumber(recipe.perServingNutrition.fiberG, 0, 500, 0),
    },
    preparationMethod: clampStr(recipe.preparationMethod, 600),
    imageUrl: sanitizeRecipeImageForFirestore(recipe.imageUrl),
    isFavorite: Boolean(recipe.isFavorite),
    provenanceSummary: clampStr(recipe.provenanceSummary, 40),
  };

  if (includeId && safeId) {
    payload.id = safeId;
  }

  return payload;
}

export async function createRecipeDoc(recipe: UserRecipe): Promise<{ rulePending: boolean }> {
  requireAuthenticatedUid();
  const payload = buildRecipeApiPayload(recipe, true);

  const res = await authenticatedFetch('/api/recipes', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const message = await readApiErrorMessage(res, 'Could not save recipe right now.');
    throw new Error(message);
  }

  return { rulePending: false };
}

export async function updateRecipeDoc(recipe: UserRecipe): Promise<{ rulePending: boolean }> {
  requireAuthenticatedUid();
  const safeId = clampStr(recipe.id, 128);
  const payload = buildRecipeApiPayload(recipe, false);

  const res = await authenticatedFetch(`/api/recipes/${encodeURIComponent(safeId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const message = await readApiErrorMessage(res, 'Could not update recipe right now.');
    throw new Error(message);
  }

  return { rulePending: false };
}

export async function deleteRecipeDoc(recipeId: string): Promise<{ rulePending: boolean }> {
  requireAuthenticatedUid();
  const safeId = clampStr(recipeId, 128);

  const res = await authenticatedFetch(`/api/recipes/${encodeURIComponent(safeId)}`, {
    method: 'DELETE',
  });

  if (res.status === 404) {
    return { rulePending: false };
  }

  if (!res.ok) {
    const message = await readApiErrorMessage(res, 'Could not delete recipe right now.');
    throw new Error(message);
  }

  return { rulePending: false };
}

// ============================================================================
// 8. Assistant Conversations Service Functions
//    (users/{uid}/assistantConversations/{conversationId})
// ============================================================================

/**
 * Redacts obvious PII patterns (emails, phone numbers) from stored conversation text
 * so sensitive personal identifiers are not persisted unnecessarily in chat history.
 */
function redactSensitiveChatPii(text: string): string {
  return text
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted-email]')
    .replace(/\b(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b/g, '[redacted-phone]');
}

function sanitizeSourceForFirestore(s: RagSourceSnippet): Record<string, unknown> {
  return {
    id: clampStr(s.id, 80),
    docId: clampStr(s.docId ?? '', 80),
    title: clampStr(s.title, 160),
    section: clampStr(s.section ?? '', 120),
    category: clampStr(s.category, 60),
    organization: clampStr(s.organization ?? '', 100),
    reference: clampStr(s.reference ?? '', 260),
    publicationYear: clampStr(s.publicationYear ?? '', 12),
    excerpt: clampStr(s.excerpt, 260),
    relevanceScore: clampNumber(s.relevanceScore ?? 0, 0, 1, 0),
  };
}

function sanitizeAssistantMessageForFirestore(msg: AssistantMessage): Record<string, unknown> {
  return {
    id: clampStr(msg.id, 80),
    sender: msg.sender === 'user' ? 'user' : 'assistant',
    content: clampStr(redactSensitiveChatPii(msg.content), 3600),
    timestamp: clampStr(msg.timestamp, 32),
    createdAtIso: clampStr(msg.createdAtIso ?? new Date().toISOString(), 40),
    highlights: clampStringList(msg.highlights, 6, 200),
    sources: Array.isArray(msg.sources)
      ? msg.sources.slice(0, 5).map(sanitizeSourceForFirestore)
      : [],
    noRelevantKnowledge: Boolean(msg.noRelevantKnowledge),
  };
}

function formatConversationUpdatedLabel(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return 'Recent';
  const todayIso = getLocalDateIso();
  if (getLocalDateIso(parsed) === todayIso) {
    return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return parsed.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function hydrateAssistantConversationDoc(
  docId: string,
  c: Record<string, unknown>
): AssistantConversation {
  const createdIso =
    c.createdAt instanceof Timestamp
      ? c.createdAt.toDate().toISOString()
      : typeof c.createdAt === 'string'
      ? c.createdAt
      : new Date().toISOString();
  const updatedIso =
    c.updatedAt instanceof Timestamp
      ? c.updatedAt.toDate().toISOString()
      : typeof c.updatedAt === 'string'
      ? c.updatedAt
      : createdIso;

  const rawMsgs = Array.isArray(c.messages) ? c.messages : [];
  const messages: AssistantMessage[] = rawMsgs.map((m: Record<string, unknown>) => {
    const rawSources = Array.isArray(m.sources) ? m.sources : [];
    const sources: RagSourceSnippet[] = rawSources.map((s: Record<string, unknown>) => ({
      id: String(s.id || ''),
      docId: typeof s.docId === 'string' && s.docId ? s.docId : undefined,
      title: String(s.title || ''),
      section: typeof s.section === 'string' && s.section ? s.section : undefined,
      category: String(s.category || 'Fitness Knowledge'),
      organization: typeof s.organization === 'string' && s.organization ? s.organization : undefined,
      reference: typeof s.reference === 'string' && s.reference ? s.reference : undefined,
      publicationYear:
        typeof s.publicationYear === 'string' && s.publicationYear ? s.publicationYear : undefined,
      excerpt: String(s.excerpt || ''),
      relevanceScore: typeof s.relevanceScore === 'number' ? s.relevanceScore : undefined,
    }));

    return {
      id: String(m.id || `msg-${Math.random().toString(36).slice(2, 6)}`),
      sender: m.sender === 'user' ? 'user' : 'assistant',
      content: String(m.content || ''),
      timestamp: String(m.timestamp || ''),
      createdAtIso: typeof m.createdAtIso === 'string' ? m.createdAtIso : undefined,
      highlights: Array.isArray(m.highlights) ? m.highlights.map(String) : undefined,
      sources: sources.length > 0 ? sources : undefined,
      noRelevantKnowledge: Boolean(m.noRelevantKnowledge),
    };
  });

  return {
    id: String(c.id || docId),
    title: String(c.title || 'Fitness Coaching Chat'),
    updatedAt: formatConversationUpdatedLabel(updatedIso),
    updatedAtIso: updatedIso,
    createdAt: createdIso,
    messageCount: Number(c.messageCount) || messages.length,
    messages,
  };
}

export async function getAssistantConversations(
  maxItems = 25
): Promise<{ conversations: AssistantConversation[]; rulePending: boolean }> {
  const uid = requireAuthenticatedUid();
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'assistantConversations'),
        orderBy('updatedAt', 'desc'),
        limit(maxItems)
      )
    );
    const conversations = snap.docs.map((d) =>
      hydrateAssistantConversationDoc(d.id, d.data() as Record<string, unknown>)
    );
    return { conversations, rulePending: false };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      return { conversations: [], rulePending: true };
    }
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/assistantConversations`);
  }
}

/**
 * Real-time bounded listener (`limit(25)`) for cross-device conversation sync.
 * Gracefully reports `onRulePending()` if `assistantConversations` rules are not deployed yet.
 */
export function subscribeAssistantConversations(
  onUpdate: (conversations: AssistantConversation[]) => void,
  onRulePending: () => void,
  maxItems = 25
): Unsubscribe {
  const uid = requireAuthenticatedUid();
  const q = query(
    collection(db, 'users', uid, 'assistantConversations'),
    orderBy('updatedAt', 'desc'),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) =>
        hydrateAssistantConversationDoc(d.id, d.data() as Record<string, unknown>)
      );
      onUpdate(list);
    },
    (err) => {
      if (isPermissionDeniedError(err)) {
        onRulePending();
      }
    }
  );
}

export async function upsertAssistantConversationDoc(
  conversation: AssistantConversation
): Promise<{ rulePending: boolean }> {
  requireAuthenticatedUid();
  const safeId =
    clampStr(conversation.id.replace(/[^a-zA-Z0-9_-]/g, '_'), 128) || `conv_${Date.now()}`;

  const boundedMessages = conversation.messages.slice(-40).map(sanitizeAssistantMessageForFirestore);
  const lastAssistant = [...conversation.messages].reverse().find((m) => m.sender === 'assistant');
  const lastQuestion = [...conversation.messages].reverse().find((m) => m.sender === 'user');
  const summarySourceIds = Array.from(
    new Set(
      conversation.messages
        .slice(-40)
        .flatMap((m) => m.sources ?? [])
        .map((s) => s.id)
        .filter(Boolean)
    )
  ).slice(0, 20);

  const payload = {
    title: clampStr(redactSensitiveChatPii(conversation.title || 'Fitness Coaching Chat'), 120),
    messages: boundedMessages,
    messageCount: clampNumber(boundedMessages.length, 0, 40, boundedMessages.length),
    lastQuestionPreview: clampStr(redactSensitiveChatPii(lastQuestion?.content ?? ''), 180),
    lastAnswerPreview: clampStr(redactSensitiveChatPii(lastAssistant?.content ?? ''), 200),
    sourceIds: clampStringList(summarySourceIds, 20, 80),
  };

  const res = await authenticatedFetch(
    `/api/assistant/conversations/${encodeURIComponent(safeId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );

  if (!res.ok) {
    const message = await readApiErrorMessage(res, 'Could not save conversation right now.');
    throw new Error(message);
  }

  return { rulePending: false };
}

export async function deleteAssistantConversationDoc(
  conversationId: string
): Promise<{ rulePending: boolean }> {
  requireAuthenticatedUid();
  const safeId = clampStr(conversationId.replace(/[^a-zA-Z0-9_-]/g, '_'), 128);

  const res = await authenticatedFetch(
    `/api/assistant/conversations/${encodeURIComponent(safeId)}`,
    {
      method: 'DELETE',
    }
  );

  if (res.status === 404) {
    return { rulePending: false };
  }

  if (!res.ok) {
    const message = await readApiErrorMessage(res, 'Could not delete conversation right now.');
    throw new Error(message);
  }

  return { rulePending: false };
}

// ============================================================================
// 9. Full Workspace Hydrator (Creates User Doc if First Sign-In)
// ============================================================================

export async function loadFullUserWorkspace(): Promise<LoadedUserWorkspace> {
  const { profileDoc, created } = await ensureUserProfileDocument();
  const todayIso = getLocalDateIso();
  if (created) {
    return {
      ...profileDoc,
      workoutHistory: [],
      foodLogs: [],
      weightHistory: [],
      measurements: [],
      healthLog: {
        date: todayIso,
        waterGoalMl: profileDoc.targets.recommendedWaterMl,
        sleepGoalHours: profileDoc.targets.recommendedSleepHours,
        stepGoal: profileDoc.targets.recommendedSteps,
        stepsToday: 0,
        waterEntries: [],
        sleepEntries: [],
        weeklySteps: deriveWeeklyStepsFromDailyLogs({}, todayIso),
        recoveryNote: '',
        habitCompletions: {},
      },
      dailyHealthLogsByDate: {},
      habits: [],
      recipes: [],
      recipesRulePending: false,
      conversations: [],
      conversationsRulePending: false,
    };
  }

  const [
    workoutHistory,
    foodLogs,
    weightHistory,
    measurements,
    dailyHealthResult,
    habits,
    recipeResult,
    conversationsResult,
  ] = await Promise.all([
    getWorkouts(60),
    getNutritionLogs(120),
    getWeightHistory(profileDoc.profile.currentWeightKg, 40),
    getMeasurements(profileDoc.profile.currentWeightKg, 40),
    getDailyHealthLogs({
      waterGoalMl: profileDoc.targets.recommendedWaterMl,
      sleepGoalHours: profileDoc.targets.recommendedSleepHours,
      stepGoal: profileDoc.targets.recommendedSteps,
    }),
    getHabits(30),
    getUserRecipes(60),
    getAssistantConversations(25),
  ]);

  return {
    ...profileDoc,
    workoutHistory,
    foodLogs,
    weightHistory,
    measurements,
    healthLog: dailyHealthResult.todayLog,
    dailyHealthLogsByDate: dailyHealthResult.byDate,
    habits,
    recipes: recipeResult.recipes,
    recipesRulePending: recipeResult.rulePending,
    conversations: conversationsResult.conversations,
    conversationsRulePending: conversationsResult.rulePending,
  };
}
