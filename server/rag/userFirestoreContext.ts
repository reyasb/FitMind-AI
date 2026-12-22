import {
  getFirebaseAdminFirestore,
  getFirebaseProjectId,
  getFirestoreDatabaseId,
} from '../firebaseAdmin';
import { calculatePersonalizedTargets } from '../../src/lib/fitnessEngine';
import {
  ActivityLevel,
  CompletedWorkoutRecord,
  DietaryPreference,
  ExperienceLevel,
  FitnessGoal,
  FoodLogItem,
  GymAccess,
  MeasurementRecord,
  PersonalizedTargets,
  TargetPace,
  WorkoutDayPlan,
} from '../../src/types/fitness';

export interface ServerUserProfileSummary {
  firstName: string;
  age: number;
  gender: string;
  heightCm: number;
  currentWeightKg: number;
  targetWeightKg: number;
  units: 'metric' | 'imperial';
  experienceLevel: ExperienceLevel;
  activityLevel: ActivityLevel;
  gymAccess: GymAccess;
  availableEquipment: string[];
  primaryGoal: FitnessGoal | '';
  targetPace: TargetPace;
  weeklySessionTarget: number;
  sessionDurationMin: number;
  dietaryPreference: DietaryPreference;
  allergies: string[];
  foodRestrictions: string[];
  mealsPerDay: number;
  preferredFoods: string[];
  foodsToAvoid: string[];
  dailyCalorieTarget: number;
  dailyProteinTargetG: number;
  dailyCarbTargetG: number;
  dailyFatTargetG: number;
}

export interface ServerHealthSummary {
  date: string;
  waterGoalMl: number;
  waterLoggedMl: number;
  sleepGoalHours: number;
  latestSleepHours: number | null;
  stepGoal: number;
  stepsToday: number;
  recoveryScore?: number;
  recoveryNote?: string;
}

export interface TodayNutritionSummary {
  date: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
  itemCount: number;
  items: Array<{
    slot: string;
    name: string;
    servingSize: string;
    quantity: number;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG?: number;
  }>;
}

export interface AuthenticatedUserFitnessContext {
  status: 'ok' | 'empty' | 'unavailable';
  source: 'firestore-admin' | 'firestore-rest' | 'unavailable';
  notice?: string;
  onboardingCompleted: boolean;
  profile: ServerUserProfileSummary | null;
  targets: PersonalizedTargets | null;
  weekPlanSummary: Array<{
    dayName: string;
    title: string;
    isRestDay: boolean;
    exercises: Array<{ name: string; sets: number; reps: string; equipment: string }>;
  }>;
  nutritionLogs: FoodLogItem[];
  todayNutrition: TodayNutritionSummary | null;
  recentWorkouts: CompletedWorkoutRecord[];
  recentMeasurements: MeasurementRecord[];
  healthSummary: ServerHealthSummary | null;
}

export interface LoadUserContextOptions {
  clientDate?: string;
  includeNutrition?: boolean;
  includeWorkouts?: boolean;
  includeMeasurements?: boolean;
  includeHealth?: boolean;
}

// ============================================================================
// Firestore REST Value Decoder
// ============================================================================

interface FirestoreRestValue {
  nullValue?: null;
  booleanValue?: boolean;
  integerValue?: string | number;
  doubleValue?: number;
  timestampValue?: string;
  stringValue?: string;
  arrayValue?: { values?: FirestoreRestValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
}

interface FirestoreRestDocument {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
}

function decodeRestValue(val?: FirestoreRestValue): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('stringValue' in val) return val.stringValue ?? '';
  if ('timestampValue' in val) return val.timestampValue ?? '';
  if ('arrayValue' in val) {
    return (val.arrayValue?.values ?? []).map((v) => decodeRestValue(v));
  }
  if ('mapValue' in val) {
    return decodeRestFields(val.mapValue?.fields);
  }
  return undefined;
}

function decodeRestFields(
  fields?: Record<string, FirestoreRestValue>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields) return out;
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeRestValue(v);
  }
  return out;
}

function extractDocIdFromRestName(name?: string): string {
  if (!name) return '';
  const parts = name.split('/');
  return parts[parts.length - 1] || '';
}

function buildUserProfileSummary(rawDoc: Record<string, unknown>): {
  onboardingCompleted: boolean;
  profile: ServerUserProfileSummary;
  targets: PersonalizedTargets;
  weekPlanSummary: AuthenticatedUserFitnessContext['weekPlanSummary'];
} {
  const p =
    rawDoc.profile && typeof rawDoc.profile === 'object'
      ? (rawDoc.profile as Record<string, unknown>)
      : {};
  const fp =
    rawDoc.fitnessProfile && typeof rawDoc.fitnessProfile === 'object'
      ? (rawDoc.fitnessProfile as Record<string, unknown>)
      : {};

  const primaryGoal = (
    typeof rawDoc.fitnessGoal === 'string' ? rawDoc.fitnessGoal : ''
  ) as FitnessGoal | '';

  const profile: ServerUserProfileSummary = {
    firstName: String(p.firstName || 'Athlete').slice(0, 60),
    age: Number(p.age) || 0,
    gender: String(p.gender || ''),
    heightCm: Number(p.heightCm) || 0,
    currentWeightKg: Number(p.currentWeightKg) || 0,
    targetWeightKg: Number(p.targetWeightKg) || 0,
    units: p.units === 'imperial' ? 'imperial' : 'metric',
    experienceLevel: (fp.experienceLevel || 'Beginner') as ExperienceLevel,
    activityLevel: (fp.activityLevel || 'Moderately active') as ActivityLevel,
    gymAccess: (fp.gymAccess || 'Commercial gym') as GymAccess,
    availableEquipment: Array.isArray(fp.availableEquipment)
      ? fp.availableEquipment.map(String).slice(0, 20)
      : [],
    primaryGoal,
    targetPace: (p.targetPace || 'Steady') as TargetPace,
    weeklySessionTarget: Number(fp.weeklySessionTarget) || 3,
    sessionDurationMin: Number(fp.sessionDurationMin) || 45,
    dietaryPreference: (fp.dietaryPreference || 'Non-vegetarian') as DietaryPreference,
    allergies: Array.isArray(fp.allergies) ? fp.allergies.map(String).slice(0, 20) : [],
    foodRestrictions: Array.isArray(fp.foodRestrictions)
      ? fp.foodRestrictions.map(String).slice(0, 20)
      : [],
    mealsPerDay: Number(fp.mealsPerDay) || 4,
    preferredFoods: Array.isArray(fp.preferredFoods)
      ? fp.preferredFoods.map(String).slice(0, 20)
      : [],
    foodsToAvoid: Array.isArray(fp.foodsToAvoid)
      ? fp.foodsToAvoid.map(String).slice(0, 20)
      : [],
    dailyCalorieTarget: Number(fp.dailyCalorieTarget) || 0,
    dailyProteinTargetG: Number(fp.dailyProteinTargetG) || 0,
    dailyCarbTargetG: Number(fp.dailyCarbTargetG) || 0,
    dailyFatTargetG: Number(fp.dailyFatTargetG) || 0,
  };

  const targets = calculatePersonalizedTargets({
    age: profile.age,
    gender: profile.gender,
    heightCm: profile.heightCm,
    currentWeightKg: profile.currentWeightKg,
    targetWeightKg: profile.targetWeightKg,
    activityLevel: profile.activityLevel,
    experienceLevel: profile.experienceLevel,
    primaryGoal: (profile.primaryGoal || 'General Fitness') as FitnessGoal,
    targetPace: profile.targetPace,
    weeklySessionTarget: profile.weeklySessionTarget,
  });

  const rawWeekPlan = Array.isArray(rawDoc.weekPlan) ? (rawDoc.weekPlan as WorkoutDayPlan[]) : [];
  const weekPlanSummary = rawWeekPlan.slice(0, 7).map((d) => ({
    dayName: String(d.dayName || ''),
    title: String(d.title || ''),
    isRestDay: Boolean(d.isRestDay),
    exercises: Array.isArray(d.exercises)
      ? d.exercises.slice(0, 8).map((ex) => ({
          name: String(ex.name || ''),
          sets: Number(ex.sets) || 3,
          reps: String(ex.reps || '8–12'),
          equipment: String(ex.equipment || ''),
        }))
      : [],
  }));

  return {
    onboardingCompleted: Boolean(rawDoc.onboardingCompleted),
    profile,
    targets,
    weekPlanSummary,
  };
}

function summarizeTodayNutrition(
  logs: FoodLogItem[],
  targetDate: string
): TodayNutritionSummary | null {
  const todays = logs.filter((l) => l.date === targetDate);
  if (todays.length === 0) return null;

  const totals = todays.reduce(
    (acc, item) => ({
      calories: acc.calories + item.calories * item.quantity,
      proteinG: acc.proteinG + item.proteinG * item.quantity,
      carbsG: acc.carbsG + item.carbsG * item.quantity,
      fatG: acc.fatG + item.fatG * item.quantity,
      fiberG: acc.fiberG + (item.fiberG ?? item.provenance?.fiberG ?? 0) * item.quantity,
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }
  );

  return {
    date: targetDate,
    calories: Math.round(totals.calories),
    proteinG: Math.round(totals.proteinG * 10) / 10,
    carbsG: Math.round(totals.carbsG * 10) / 10,
    fatG: Math.round(totals.fatG * 10) / 10,
    fiberG: Math.round(totals.fiberG * 10) / 10,
    itemCount: todays.length,
    items: todays.slice(0, 20).map((item) => ({
      slot: item.slot,
      name: item.name,
      servingSize: item.servingSize,
      quantity: item.quantity,
      calories: Math.round(item.calories * item.quantity),
      proteinG: Math.round(item.proteinG * item.quantity * 10) / 10,
      carbsG: Math.round(item.carbsG * item.quantity * 10) / 10,
      fatG: Math.round(item.fatG * item.quantity * 10) / 10,
      fiberG:
        Math.round((item.fiberG ?? item.provenance?.fiberG ?? 0) * item.quantity * 10) / 10,
    })),
  };
}

function parseFoodLogs(docs: Array<Record<string, unknown>>): FoodLogItem[] {
  return docs
    .map((d) => ({
      id: String(d.id || ''),
      date: String(d.date || ''),
      slot: (d.slot || 'Lunch') as FoodLogItem['slot'],
      name: String(d.name || ''),
      category: String(d.category || ''),
      servingSize: String(d.servingSize || ''),
      quantity: Number(d.quantity) || 1,
      calories: Number(d.calories) || 0,
      proteinG: Number(d.proteinG) || 0,
      carbsG: Number(d.carbsG) || 0,
      fatG: Number(d.fatG) || 0,
      fiberG: typeof d.fiberG === 'number' ? Number(d.fiberG) : 0,
      servingUnit: typeof d.servingUnit === 'string' ? d.servingUnit : undefined,
      servingWeightGrams:
        typeof d.servingWeightGrams === 'number' ? Number(d.servingWeightGrams) : undefined,
      sourceName: typeof d.sourceName === 'string' ? d.sourceName : undefined,
      sourceReference: typeof d.sourceReference === 'string' ? d.sourceReference : undefined,
      dataType: typeof d.dataType === 'string' ? (d.dataType as FoodLogItem['dataType']) : undefined,
      confidence:
        typeof d.confidence === 'string' ? (d.confidence as FoodLogItem['confidence']) : undefined,
      loggedAt: typeof d.loggedAt === 'string' ? d.loggedAt : undefined,
      time: String(d.time || ''),
    }))
    .filter((l) => Boolean(l.name))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

function parseWorkouts(docs: Array<Record<string, unknown>>): CompletedWorkoutRecord[] {
  return docs
    .map((d) => ({
      id: String(d.id || ''),
      date: String(d.date || ''),
      dayShort: String(d.dayShort || ''),
      title: String(d.title || ''),
      muscleGroups: Array.isArray(d.muscleGroups) ? d.muscleGroups.map(String) : [],
      durationMin: Number(d.durationMin) || 0,
      calories: Number(d.calories) || 0,
      totalVolumeKg: Number(d.totalVolumeKg) || 0,
      completedSets: Number(d.completedSets) || 0,
      totalExercises: Number(d.totalExercises) || 0,
      personalRecords: Array.isArray(d.personalRecords) ? d.personalRecords.map(String) : [],
      exercises: Array.isArray(d.exercises)
        ? (d.exercises as CompletedWorkoutRecord['exercises'])
        : undefined,
      notes: typeof d.notes === 'string' ? d.notes : undefined,
    }))
    .filter((w) => Boolean(w.title))
    .sort((a, b) => b.date.localeCompare(a.date));
}

function parseMeasurements(docs: Array<Record<string, unknown>>): MeasurementRecord[] {
  return docs
    .map((d) => ({
      id: String(d.id || ''),
      date: String(d.date || ''),
      weightKg: Number(d.weightKg) || 0,
      bodyFatPct: Number(d.bodyFatPct) || 0,
      chestCm: Number(d.chestCm) || 0,
      waistCm: Number(d.waistCm) || 0,
      hipsCm: Number(d.hipsCm) || 0,
      armsCm: Number(d.armsCm) || 0,
      thighsCm: Number(d.thighsCm) || 0,
      calvesCm: Number(d.calvesCm) || 0,
      note: String(d.note || ''),
    }))
    .filter((m) => m.weightKg > 0)
    .sort((a, b) => b.date.localeCompare(a.date));
}

function parseHealthSummary(
  docs: Array<Record<string, unknown>>,
  targetDate: string
): ServerHealthSummary | null {
  if (docs.length === 0) return null;
  // Prefer exact local targetDate daily doc, then latest YYYY-MM-DD doc, then legacy `current`
  const exactDoc = docs.find((d) => String(d.id || '') === targetDate || String(d.date || '') === targetDate);
  const datedDocs = docs
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d.id || d.date || '')))
    .sort((a, b) => String(b.date || b.id || '').localeCompare(String(a.date || a.id || '')));
  const latest = exactDoc ?? datedDocs[0] ?? docs[0];
  const waterEntries = Array.isArray(latest.waterEntries)
    ? (latest.waterEntries as Array<Record<string, unknown>>)
    : [];
  const sleepEntries = Array.isArray(latest.sleepEntries)
    ? (latest.sleepEntries as Array<Record<string, unknown>>)
    : [];

  const waterLoggedMl = waterEntries.reduce((s, e) => s + (Number(e.amountMl) || 0), 0);
  const latestSleepHours =
    sleepEntries.length > 0 ? Number(sleepEntries[0].durationHours) || null : null;

  return {
    date: String(latest.date || latest.id || ''),
    waterGoalMl: Number(latest.waterGoalMl) || 2500,
    waterLoggedMl,
    sleepGoalHours: Number(latest.sleepGoalHours) || 7.5,
    latestSleepHours,
    stepGoal: Number(latest.stepGoal) || 8500,
    stepsToday: Number(latest.stepsToday) || 0,
    recoveryScore: typeof latest.recoveryScore === 'number' ? Number(latest.recoveryScore) : undefined,
    recoveryNote: typeof latest.recoveryNote === 'string' && latest.recoveryNote ? latest.recoveryNote : undefined,
  };
}

// ============================================================================
// Path A: Firebase Admin SDK Reader (Strictly scoped to users/{verifiedUid})
// ============================================================================

async function loadViaAdminFirestore(
  verifiedUid: string,
  options: LoadUserContextOptions,
  targetDate: string
): Promise<AuthenticatedUserFitnessContext> {
  const db = getFirebaseAdminFirestore();
  if (!db) {
    throw new Error('Admin Firestore unavailable');
  }

  const userRef = db.collection('users').doc(verifiedUid);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    return {
      status: 'empty',
      source: 'firestore-admin',
      notice: 'No FitMind profile document found yet for this account.',
      onboardingCompleted: false,
      profile: null,
      targets: null,
      weekPlanSummary: [],
      nutritionLogs: [],
      todayNutrition: null,
      recentWorkouts: [],
      recentMeasurements: [],
      healthSummary: null,
    };
  }

  const userData = (userSnap.data() ?? {}) as Record<string, unknown>;
  const { onboardingCompleted, profile, targets, weekPlanSummary } =
    buildUserProfileSummary(userData);

  const [nutrDocs, workoutDocs, measDocs, healthDocs] = await Promise.all([
    options.includeNutrition
      ? userRef
          .collection('nutritionLogs')
          .limit(40)
          .get()
          .then((s) => s.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) })))
      : Promise.resolve([]),
    options.includeWorkouts
      ? userRef
          .collection('workouts')
          .limit(20)
          .get()
          .then((s) => s.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) })))
      : Promise.resolve([]),
    options.includeMeasurements
      ? userRef
          .collection('measurements')
          .limit(12)
          .get()
          .then((s) => s.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) })))
      : Promise.resolve([]),
    options.includeHealth
      ? userRef
          .collection('healthLogs')
          .limit(14)
          .get()
          .then((s) => s.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) })))
      : Promise.resolve([]),
  ]);

  const nutritionLogs = parseFoodLogs(nutrDocs);
  const recentWorkouts = parseWorkouts(workoutDocs);
  const recentMeasurements = parseMeasurements(measDocs);
  const healthSummary = parseHealthSummary(healthDocs, targetDate);

  return {
    status: 'ok',
    source: 'firestore-admin',
    onboardingCompleted,
    profile,
    targets,
    weekPlanSummary,
    nutritionLogs,
    todayNutrition: summarizeTodayNutrition(nutritionLogs, targetDate),
    recentWorkouts,
    recentMeasurements,
    healthSummary,
  };
}

// ============================================================================
// Path B: Authenticated Firestore REST API (Enforces firestore.rules via ID Token)
// ============================================================================

async function fetchFirestoreRestDoc(
  baseUrl: string,
  docPath: string,
  idToken: string
): Promise<Record<string, unknown> | null> {
  const res = await fetch(`${baseUrl}/${docPath}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/json',
    },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Firestore REST get failed (${res.status})`);
  }
  const body = (await res.json()) as FirestoreRestDocument;
  return {
    id: extractDocIdFromRestName(body.name),
    ...decodeRestFields(body.fields),
  };
}

async function fetchFirestoreRestCollection(
  baseUrl: string,
  collectionPath: string,
  idToken: string,
  pageSize: number
): Promise<Array<Record<string, unknown>>> {
  const res = await fetch(`${baseUrl}/${collectionPath}?pageSize=${pageSize}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/json',
    },
  });
  if (res.status === 404) return [];
  if (!res.ok) {
    throw new Error(`Firestore REST list failed (${res.status})`);
  }
  const body = (await res.json()) as { documents?: FirestoreRestDocument[] };
  return (body.documents ?? []).map((doc) => ({
    id: extractDocIdFromRestName(doc.name),
    ...decodeRestFields(doc.fields),
  }));
}

async function loadViaAuthenticatedFirestoreRest(
  verifiedUid: string,
  verifiedIdToken: string,
  options: LoadUserContextOptions,
  targetDate: string
): Promise<AuthenticatedUserFitnessContext> {
  const projectId = getFirebaseProjectId();
  const databaseId = getFirestoreDatabaseId() || '(default)';
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents`;

  const encodedUid = encodeURIComponent(verifiedUid);
  const userData = await fetchFirestoreRestDoc(baseUrl, `users/${encodedUid}`, verifiedIdToken);

  if (!userData) {
    return {
      status: 'empty',
      source: 'firestore-rest',
      notice: 'No FitMind profile document found yet for this account.',
      onboardingCompleted: false,
      profile: null,
      targets: null,
      weekPlanSummary: [],
      nutritionLogs: [],
      todayNutrition: null,
      recentWorkouts: [],
      recentMeasurements: [],
      healthSummary: null,
    };
  }

  const { onboardingCompleted, profile, targets, weekPlanSummary } =
    buildUserProfileSummary(userData);

  const [nutrDocs, workoutDocs, measDocs, healthDocs] = await Promise.all([
    options.includeNutrition
      ? fetchFirestoreRestCollection(
          baseUrl,
          `users/${encodedUid}/nutritionLogs`,
          verifiedIdToken,
          40
        )
      : Promise.resolve([]),
    options.includeWorkouts
      ? fetchFirestoreRestCollection(baseUrl, `users/${encodedUid}/workouts`, verifiedIdToken, 20)
      : Promise.resolve([]),
    options.includeMeasurements
      ? fetchFirestoreRestCollection(
          baseUrl,
          `users/${encodedUid}/measurements`,
          verifiedIdToken,
          12
        )
      : Promise.resolve([]),
    options.includeHealth
      ? fetchFirestoreRestCollection(baseUrl, `users/${encodedUid}/healthLogs`, verifiedIdToken, 14)
      : Promise.resolve([]),
  ]);

  const nutritionLogs = parseFoodLogs(nutrDocs);
  const recentWorkouts = parseWorkouts(workoutDocs);
  const recentMeasurements = parseMeasurements(measDocs);
  const healthSummary = parseHealthSummary(healthDocs, targetDate);

  return {
    status: 'ok',
    source: 'firestore-rest',
    onboardingCompleted,
    profile,
    targets,
    weekPlanSummary,
    nutritionLogs,
    todayNutrition: summarizeTodayNutrition(nutritionLogs, targetDate),
    recentWorkouts,
    recentMeasurements,
    healthSummary,
  };
}

/**
 * Loads personal fitness records STRICTLY from `users/{verifiedUid}` in Cloud Firestore.
 * 1. Uses Firebase Admin Firestore when server admin credentials / ADC are active.
 * 2. Otherwise authenticates directly against the Cloud Firestore REST API using the
 *    verified user's own Firebase ID token (enforced by `firestore.rules`).
 * 3. NEVER fabricates user data when Firestore access fails or records do not exist.
 */
export async function loadAuthenticatedUserFitnessContext(
  verifiedUid: string,
  verifiedIdToken: string | undefined,
  options: LoadUserContextOptions = {}
): Promise<AuthenticatedUserFitnessContext> {
  const targetDate =
    options.clientDate && /^\d{4}-\d{2}-\d{2}$/.test(options.clientDate)
      ? options.clientDate
      : new Date().toISOString().slice(0, 10);

  if (getFirebaseAdminFirestore()) {
    try {
      return await loadViaAdminFirestore(verifiedUid, options, targetDate);
    } catch (err) {
      console.error(
        '[FitMind UserContext] Admin Firestore read failed:',
        err instanceof Error ? err.message : 'unknown'
      );
    }
  }

  if (verifiedIdToken) {
    try {
      return await loadViaAuthenticatedFirestoreRest(
        verifiedUid,
        verifiedIdToken,
        options,
        targetDate
      );
    } catch (err) {
      console.error(
        '[FitMind UserContext] Authenticated Firestore REST read failed:',
        err instanceof Error ? err.message : 'unknown'
      );
    }
  }

  return {
    status: 'unavailable',
    source: 'unavailable',
    notice:
      'Could not load your Cloud Firestore personal records for this request. Answers below rely only on verified fitness knowledge sources and do not fabricate personal logs.',
    onboardingCompleted: false,
    profile: null,
    targets: null,
    weekPlanSummary: [],
    nutritionLogs: [],
    todayNutrition: null,
    recentWorkouts: [],
    recentMeasurements: [],
    healthSummary: null,
  };
}
