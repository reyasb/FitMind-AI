import {
  CompletedWorkoutRecord,
  DailyHealthLogRecord,
  FoodLogItem,
  NutritionConfidenceLevel,
  NutritionVerificationType,
  ProgressPhoto,
  TrackedExercise,
} from '../types/fitness';
import {
  getDayShortFromLocalIso,
  getLocalDateIso,
  isValidIsoDate,
} from './dateUtils';

/**
 * Pure, idempotent, non-destructive migration and normalization helpers
 * for Phase P2 Data Persistence & Integrity.
 */

export interface LegacyNutritionLocalMeta {
  fiberG?: number;
  servingUnit?: string;
  servingWeightGrams?: number;
  sourceName?: string;
  sourceReference?: string;
  dataType?: NutritionVerificationType;
  confidence?: NutritionConfidenceLevel;
  loggedAt?: string;
  provenance?: FoodLogItem['provenance'];
}

export function normalizeLegacyNutritionLog(
  raw: FoodLogItem,
  localMeta?: LegacyNutritionLocalMeta | null
): FoodLogItem {
  const fiberG =
    typeof raw.fiberG === 'number' && Number.isFinite(raw.fiberG)
      ? Math.max(0, raw.fiberG)
      : typeof raw.provenance?.fiberG === 'number' && Number.isFinite(raw.provenance.fiberG)
      ? Math.max(0, raw.provenance.fiberG)
      : typeof localMeta?.fiberG === 'number' && Number.isFinite(localMeta.fiberG)
      ? Math.max(0, localMeta.fiberG)
      : typeof localMeta?.provenance?.fiberG === 'number'
      ? Math.max(0, localMeta.provenance.fiberG)
      : 0;

  const servingUnit =
    raw.servingUnit ||
    raw.provenance?.servingUnit ||
    localMeta?.servingUnit ||
    localMeta?.provenance?.servingUnit;

  const servingWeightGrams =
    typeof raw.servingWeightGrams === 'number' && raw.servingWeightGrams > 0
      ? raw.servingWeightGrams
      : typeof raw.provenance?.servingWeightGrams === 'number' &&
        raw.provenance.servingWeightGrams > 0
      ? raw.provenance.servingWeightGrams
      : typeof localMeta?.servingWeightGrams === 'number' && localMeta.servingWeightGrams > 0
      ? localMeta.servingWeightGrams
      : typeof localMeta?.provenance?.servingWeightGrams === 'number' &&
        localMeta.provenance.servingWeightGrams > 0
      ? localMeta.provenance.servingWeightGrams
      : undefined;

  const sourceName =
    raw.sourceName ||
    raw.provenance?.sourceName ||
    localMeta?.sourceName ||
    localMeta?.provenance?.sourceName;

  const sourceReference =
    raw.sourceReference ||
    raw.provenance?.sourceReference ||
    localMeta?.sourceReference ||
    localMeta?.provenance?.sourceReference;

  const dataType =
    raw.dataType ||
    raw.provenance?.dataType ||
    localMeta?.dataType ||
    localMeta?.provenance?.dataType;

  const confidence =
    raw.confidence ||
    raw.provenance?.confidence ||
    localMeta?.confidence ||
    localMeta?.provenance?.confidence;

  const loggedAt =
    raw.loggedAt ||
    raw.provenance?.loggedAt ||
    localMeta?.loggedAt ||
    localMeta?.provenance?.loggedAt;

  const provenance: FoodLogItem['provenance'] =
    raw.provenance ??
    localMeta?.provenance ??
    (sourceName || sourceReference || dataType || confidence || fiberG > 0
      ? {
          sourceName: sourceName || 'User Log',
          sourceReference: sourceReference || '',
          dataType: dataType || 'user_provided',
          confidence: confidence || 'MEDIUM',
          servingUnit,
          servingWeightGrams,
          fiberG,
          loggedAt,
        }
      : undefined);

  return {
    ...raw,
    date: isValidIsoDate(raw.date) ? raw.date : getLocalDateIso(),
    fiberG,
    ...(servingUnit ? { servingUnit } : {}),
    ...(servingWeightGrams !== undefined ? { servingWeightGrams } : {}),
    ...(sourceName ? { sourceName } : {}),
    ...(sourceReference ? { sourceReference } : {}),
    ...(dataType ? { dataType } : {}),
    ...(confidence ? { confidence } : {}),
    ...(loggedAt ? { loggedAt } : {}),
    ...(provenance ? { provenance } : {}),
  };
}

export function normalizeLegacyWorkoutRecord(
  raw: CompletedWorkoutRecord,
  cachedDetails?: { exercises?: TrackedExercise[]; notes?: string } | null
): CompletedWorkoutRecord {
  const safeDate = isValidIsoDate(raw.date) ? raw.date : getLocalDateIso();
  const exercises =
    Array.isArray(raw.exercises) && raw.exercises.length > 0
      ? raw.exercises
      : Array.isArray(cachedDetails?.exercises) && cachedDetails.exercises.length > 0
      ? cachedDetails.exercises
      : [];
  const notes =
    typeof raw.notes === 'string' && raw.notes.trim().length > 0
      ? raw.notes
      : typeof cachedDetails?.notes === 'string'
      ? cachedDetails.notes
      : '';

  return {
    ...raw,
    date: safeDate,
    dayShort: raw.dayShort || getDayShortFromLocalIso(safeDate),
    muscleGroups: Array.isArray(raw.muscleGroups) ? raw.muscleGroups : [],
    personalRecords: Array.isArray(raw.personalRecords) ? raw.personalRecords : [],
    durationMin: Math.max(0, Number(raw.durationMin) || 0),
    calories: Math.max(0, Number(raw.calories) || 0),
    totalVolumeKg: Math.max(0, Number(raw.totalVolumeKg) || 0),
    completedSets: Math.max(0, Number(raw.completedSets) || 0),
    totalExercises: Math.max(0, Number(raw.totalExercises) || exercises.length),
    exercises,
    notes,
  };
}

export function recalculateWorkoutMetrics(
  record: CompletedWorkoutRecord
): CompletedWorkoutRecord {
  const safeDate = isValidIsoDate(record.date) ? record.date : getLocalDateIso();
  const dayShort = getDayShortFromLocalIso(safeDate);
  const exercises = Array.isArray(record.exercises) ? record.exercises : [];

  if (exercises.length === 0) {
    return {
      ...record,
      date: safeDate,
      dayShort,
      durationMin: Math.max(1, Math.round(Number(record.durationMin) || 0)),
      calories: Math.max(0, Math.round(Number(record.calories) || 0)),
      totalVolumeKg: Math.max(0, Math.round(Number(record.totalVolumeKg) || 0)),
      completedSets: Math.max(0, Math.round(Number(record.completedSets) || 0)),
      totalExercises: Math.max(0, Math.round(Number(record.totalExercises) || 0)),
      updatedAt: new Date().toISOString(),
    };
  }

  let completedSets = 0;
  let totalVolumeKg = 0;
  const muscleSet = new Set<string>();

  for (const ex of exercises) {
    if (ex.muscleGroup && ex.muscleGroup.trim()) {
      muscleSet.add(ex.muscleGroup.trim());
    }
    for (const s of ex.sets ?? []) {
      if (s.completed) {
        completedSets += 1;
        const reps = Math.max(0, Number(s.reps) || 0);
        const weight = Math.max(0, Number(s.weightKg) || 0);
        totalVolumeKg += reps * weight;
      }
    }
  }

  const durationMin = Math.max(1, Math.round(Number(record.durationMin) || 0));
  return {
    ...record,
    date: safeDate,
    dayShort,
    muscleGroups:
      muscleSet.size > 0
        ? Array.from(muscleSet).slice(0, 12)
        : record.muscleGroups.length > 0
        ? record.muscleGroups
        : ['Full Body'],
    durationMin,
    calories: Math.max(0, Math.round(Number(record.calories) || durationMin * 7)),
    totalVolumeKg: Math.round(totalVolumeKg),
    completedSets,
    totalExercises: exercises.length,
    exercises,
    updatedAt: new Date().toISOString(),
  };
}

export function buildMigratedDailyHealthLogFromLegacy(
  legacyDoc: Partial<DailyHealthLogRecord> | null | undefined,
  existingByDate: Record<string, DailyHealthLogRecord>,
  fallbackDateIso: string = getLocalDateIso()
): DailyHealthLogRecord | null {
  if (!legacyDoc) return null;
  const targetDate = isValidIsoDate(legacyDoc.date)
    ? legacyDoc.date
    : fallbackDateIso;

  if (existingByDate[targetDate]) {
    return null;
  }

  return {
    id: targetDate,
    date: targetDate,
    waterGoalMl: Math.max(500, Number(legacyDoc.waterGoalMl) || 3000),
    sleepGoalHours: Math.max(4, Number(legacyDoc.sleepGoalHours) || 7.5),
    stepGoal: Math.max(1000, Number(legacyDoc.stepGoal) || 10000),
    stepsToday: Math.max(0, Number(legacyDoc.stepsToday) || 0),
    waterEntries: Array.isArray(legacyDoc.waterEntries) ? legacyDoc.waterEntries : [],
    sleepEntries: Array.isArray(legacyDoc.sleepEntries) ? legacyDoc.sleepEntries : [],
    weeklySteps: Array.isArray(legacyDoc.weeklySteps) ? legacyDoc.weeklySteps : undefined,
    recoveryScore:
      typeof legacyDoc.recoveryScore === 'number' ? legacyDoc.recoveryScore : undefined,
    recoveryNote: typeof legacyDoc.recoveryNote === 'string' ? legacyDoc.recoveryNote : '',
    habitCompletions:
      legacyDoc.habitCompletions && typeof legacyDoc.habitCompletions === 'object'
        ? { ...legacyDoc.habitCompletions }
        : {},
  };
}

export function mergeRecordsByIdIdempotent<T extends { id: string }>(
  cloudRecords: T[],
  localRecords: T[]
): T[] {
  const byId = new Map<string, T>();
  for (const item of localRecords) {
    if (item && item.id) {
      byId.set(item.id, item);
    }
  }
  for (const item of cloudRecords) {
    if (item && item.id) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values());
}

export function normalizeLegacyLocalProgressPhoto(raw: unknown): ProgressPhoto | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
  const imageUrl =
    typeof obj.imageUrl === 'string' && obj.imageUrl.trim()
      ? obj.imageUrl.trim()
      : typeof obj.dataUrl === 'string' && obj.dataUrl.trim()
      ? obj.dataUrl.trim()
      : '';
  if (!id || !imageUrl) return null;

  const label =
    typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim().slice(0, 80) : 'Front Pose';
  const weightKg = Math.max(0, Number(obj.weightKg) || 0);

  return {
    id,
    date: isValidIsoDate(String(obj.date || '')) ? String(obj.date) : getLocalDateIso(),
    label,
    weightKg,
    dataUrl: imageUrl,
    imageUrl,
    contentType:
      obj.contentType === 'image/png' || obj.contentType === 'image/webp'
        ? obj.contentType
        : obj.contentType === 'image/jpeg'
        ? 'image/jpeg'
        : undefined,
    sizeBytes: typeof obj.sizeBytes === 'number' ? obj.sizeBytes : undefined,
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : undefined,
  };
}
