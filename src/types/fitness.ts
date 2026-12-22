export type ModuleId =
  | 'dashboard'
  | 'workout-planner'
  | 'nutrition-planner'
  | 'ai-assistant'
  | 'body-transformation'
  | 'workout-tracker'
  | 'health-habits'
  | 'ai-analytics'
  | 'profile';

export type AppRoute =
  | '/'
  | '/login'
  | '/signup'
  | '/forgot-password'
  | '/onboarding'
  | '/dashboard'
  | '/workout-planner'
  | '/nutrition'
  | '/ai-assistant'
  | '/transformation'
  | '/workout-tracker'
  | '/health-habits'
  | '/analytics'
  | '/profile';

export type FitnessGoal =
  | 'Bulk / Muscle Gain'
  | 'Cut / Fat Loss'
  | 'Body Recomposition'
  | 'Strength'
  | 'Endurance'
  | 'General Fitness';

export type ExperienceLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type ActivityLevel =
  | 'Sedentary'
  | 'Lightly active'
  | 'Moderately active'
  | 'Very active'
  | 'Extremely active';

export type GymAccess = 'Commercial gym' | 'Home workout' | 'Both';

export type TrainingSplit =
  | 'Push/Pull/Legs'
  | 'Upper/Lower'
  | 'Full Body'
  | 'Bro Split'
  | 'Custom';

export type TrainingLocation = 'Gym' | 'Home' | 'Both';

export type DietaryPreference =
  | 'Vegetarian'
  | 'Vegan'
  | 'Eggetarian'
  | 'Non-vegetarian'
  | 'Other';

export type TargetPace = 'Conservative' | 'Steady' | 'Ambitious' | 'Flexible';

export type NutritionBudget = '' | 'Budget-friendly' | 'Balanced' | 'Premium';

export type UnitSystem = 'metric' | 'imperial';

export interface PersonalizedTargets {
  bmi: number | null;
  bmiCategory: string;
  bmrEstimate: number | null;
  tdeeEstimate: number | null;
  dailyCalorieTarget: number | null;
  calorieRangeMin: number | null;
  calorieRangeMax: number | null;
  dailyProteinTargetG: number | null;
  dailyCarbTargetG: number | null;
  dailyFatTargetG: number | null;
  targetWeightDeltaKg: number;
  recommendedWaterMl: number;
  recommendedSteps: number;
  recommendedSleepHours: number;
  recommendedSplit: TrainingSplit;
  isUnder18: boolean;
  guidanceNote: string;
  missingFields: string[];
}

export interface UserProfile {
  fullName: string;
  firstName: string;
  lastName: string;
  email: string;
  roleLabel: string;
  avatarUrl: string;
  country: string;
  age: number;
  gender?: string;
  heightCm: number;
  currentWeightKg: number;
  targetWeightKg: number;
  startWeightKg: number;
  targetDate: string;
  targetPace: TargetPace;
  experienceLevel: ExperienceLevel;
  activityLevel: ActivityLevel;
  gymAccess: GymAccess;
  availableEquipment: string[];
  primaryGoal: FitnessGoal;
  weeklySessionTarget: number;
  sessionDurationMin: number;
  preferredTrainingStyle: string;
  dietaryPreference: DietaryPreference;
  allergies: string[];
  foodRestrictions: string[];
  mealsPerDay: number;
  preferredFoods: string[];
  foodsToAvoid: string[];
  nutritionBudget: NutritionBudget;
  units: UnitSystem;
  dailyCalorieTarget: number;
  dailyProteinTargetG: number;
  dailyCarbTargetG: number;
  dailyFatTargetG: number;
  activeBlock: string;
}

export interface OnboardingDraft {
  step: number;
  fullName: string;
  age: string;
  gender: string;
  heightCm: string;
  heightFt: string;
  heightIn: string;
  currentWeight: string;
  targetWeight: string;
  country: string;
  units: UnitSystem;
  experienceLevel: ExperienceLevel;
  activityLevel: ActivityLevel;
  gymAccess: GymAccess;
  availableEquipment: string[];
  customEquipment: string;
  weeklySessionTarget: number;
  sessionDurationMin: number;
  primaryGoal: FitnessGoal | '';
  targetPace: TargetPace;
  targetDate: string;
  dietaryPreference: DietaryPreference;
  allergies: string[];
  foodRestrictions: string;
  mealsPerDay: number;
  preferredFoods: string;
  foodsToAvoid: string;
  nutritionBudget: NutritionBudget;
}

export interface WorkoutPlannerConfig {
  goal: FitnessGoal;
  experience: ExperienceLevel;
  daysPerWeek: number;
  sessionDurationMin: number;
  location: TrainingLocation;
  equipment: string[];
  preferredMuscles: string[];
  split: TrainingSplit;
}

export interface PlannedExercise {
  id: string;
  name: string;
  muscleGroup: string;
  sets: number;
  reps: string;
  restSeconds: number;
  suggestedWeightKg: number;
  notes: string;
  equipment: string;
  requiredEquipTags?: string[];
}

export interface WorkoutDayPlan {
  dayKey: string;
  dayName: string;
  title: string;
  focus: string;
  isRestDay: boolean;
  durationMin: number;
  estimatedKcal: number;
  exercises: PlannedExercise[];
}

export type MealSlot = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';

export type NutritionVerificationType =
  | 'verified_composition'
  | 'standard_recipe_estimate'
  | 'user_recipe'
  | 'approximate_estimate'
  | 'user_provided';

export type NutritionConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW';

export interface FoodLogItem {
  id: string;
  /** User local ISO date YYYY-MM-DD */
  date?: string;
  slot: MealSlot;
  name: string;
  category: string;
  servingSize: string;
  quantity: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
  servingUnit?: string;
  servingWeightGrams?: number;
  sourceName?: string;
  sourceReference?: string;
  dataType?: NutritionVerificationType;
  confidence?: NutritionConfidenceLevel;
  loggedAt?: string;
  time: string;
  provenance?: {
    foodId?: string;
    normalizedFoodName?: string;
    servingUnit?: string;
    servingWeightGrams?: number;
    fiberG?: number;
    sourceName?: string;
    sourceReference?: string;
    dataType?: NutritionVerificationType;
    confidence?: NutritionConfidenceLevel;
    assumptions?: string[];
    loggedAt?: string;
  };
}

export interface CatalogFoodItem {
  id: string;
  name: string;
  category: 'Protein' | 'Carbs' | 'Fats' | 'Produce' | 'Complete Meal' | 'Snack';
  servingSize: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  dietTags: DietaryPreference[];
  allergens: string[];
  budgetTier?: 'Budget-friendly' | 'Balanced' | 'Premium';
}

export interface WeightHistoryEntry {
  id: string;
  date: string;
  weightKg: number;
  note: string;
}

export interface MeasurementRecord {
  id: string;
  date: string;
  weightKg: number;
  bodyFatPct: number;
  chestCm: number;
  waistCm: number;
  hipsCm: number;
  armsCm: number;
  thighsCm: number;
  calvesCm: number;
  note: string;
}

export interface ProgressPhoto {
  id: string;
  date: string;
  label: string;
  weightKg: number;
  /** Local-only compressed data URL stored privately on this device */
  dataUrl: string;
  imageUrl?: string;
  contentType?: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes?: number;
  createdAt?: string;
}

export interface TrackedSet {
  setNumber: number;
  weightKg: number;
  reps: number;
  completed: boolean;
}

export interface TrackedExercise {
  id: string;
  name: string;
  muscleGroup: string;
  restSeconds: number;
  notes: string;
  sets: TrackedSet[];
}

export interface CompletedWorkoutRecord {
  id: string;
  date: string;
  dayShort: string;
  title: string;
  muscleGroups: string[];
  durationMin: number;
  calories: number;
  totalVolumeKg: number;
  completedSets: number;
  totalExercises: number;
  personalRecords: string[];
  /** Detailed exercises, sets, reps, weight lifted, rest, and notes (Phase P2) */
  exercises?: TrackedExercise[];
  /** Optional session reflection notes (Phase P2) */
  notes?: string;
  updatedAt?: string;
}

export interface WaterEntry {
  id: string;
  time: string;
  amountMl: number;
}

export interface SleepEntry {
  id: string;
  date: string;
  bedtime: string;
  wakeTime: string;
  durationHours: number;
  quality: 'Optimal' | 'Good' | 'Fair';
}

export interface DailyHealthLogRecord {
  id: string;
  date: string;
  waterGoalMl: number;
  sleepGoalHours: number;
  stepGoal: number;
  stepsToday: number;
  waterEntries: WaterEntry[];
  sleepEntries: SleepEntry[];
  weeklySteps?: { day: string; steps: number }[];
  recoveryScore?: number;
  recoveryNote?: string;
  habitCompletions?: Record<string, boolean>;
  updatedAt?: string;
}

export interface DailyHabit {
  id: string;
  name: string;
  category: string;
  targetLabel: string;
  streakDays: number;
  completed: boolean;
  weekHistory: boolean[];
}

export interface RagSourceSnippet {
  id: string;
  docId?: string;
  title: string;
  section?: string;
  category: string;
  organization?: string;
  reference?: string;
  referenceUrl?: string;
  publicationYear?: string;
  contentType?: string;
  excerpt: string;
  relevanceScore?: number;
}

export interface AssistantUserDataSummary {
  profileUsed: boolean;
  onboardingCompleted: boolean;
  nutritionLogsCount: number;
  todayNutritionSummary: {
    date: string;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    itemCount: number;
  } | null;
  workoutsCount: number;
  measurementsCount: number;
  healthLogIncluded: boolean;
  deterministicFoodMatches: string[];
  personalDataSource: 'firestore-admin' | 'firestore-rest' | 'unavailable';
  personalDataNotice?: string;
}

export interface AssistantMessage {
  id: string;
  sender: 'assistant' | 'user';
  content: string;
  timestamp: string;
  createdAtIso?: string;
  highlights?: string[];
  sources?: RagSourceSnippet[];
  noRelevantKnowledge?: boolean;
  userDataUsed?: AssistantUserDataSummary;
}

export interface AssistantConversation {
  id: string;
  title: string;
  updatedAt: string;
  updatedAtIso?: string;
  createdAt?: string;
  messageCount?: number;
  messages: AssistantMessage[];
}

export interface AppNotification {
  id: string;
  title: string;
  detail: string;
  time: string;
  read: boolean;
  targetModule: ModuleId;
}

export interface ToastMessage {
  id: string;
  tone: 'success' | 'info' | 'error';
  text: string;
}
