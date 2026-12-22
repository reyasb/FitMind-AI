import {
  ActivityLevel,
  CatalogFoodItem,
  DailyHabit,
  DietaryPreference,
  ExperienceLevel,
  FitnessGoal,
  GymAccess,
  OnboardingDraft,
  PersonalizedTargets,
  PlannedExercise,
  TrainingSplit,
  UserProfile,
  WorkoutDayPlan,
  WorkoutPlannerConfig,
} from '../types/fitness';

// ============================================================================
// Unit Conversions
// ============================================================================

export const KG_TO_LB = 2.20462;

export function kgToLb(kg: number): number {
  return Number((kg * KG_TO_LB).toFixed(1));
}

export function lbToKg(lb: number): number {
  return Number((lb / KG_TO_LB).toFixed(1));
}

export function cmToFtIn(cm: number): { feet: number; inches: number } {
  const totalInches = Math.round(cm / 2.54);
  return {
    feet: Math.floor(totalInches / 12),
    inches: totalInches % 12,
  };
}

export function ftInToCm(feet: number, inches: number): number {
  return Math.round((feet * 12 + inches) * 2.54);
}

// ============================================================================
// Equipment Normalization & Complete Exercise Library
// ============================================================================

export const FULL_EXERCISE_LIBRARY: PlannedExercise[] = [
  // Bodyweight (Always available)
  { id: 'ex-bw-1', name: 'Incline / Standard Push-Ups', muscleGroup: 'Chest', sets: 3, reps: '10–15', restSeconds: 75, suggestedWeightKg: 0, notes: 'Maintain a rigid plank line; lower chest with a controlled 2-second tempo.', equipment: 'Bodyweight', requiredEquipTags: ['Bodyweight'] },
  { id: 'ex-bw-2', name: 'Deficit Tempo Push-Ups', muscleGroup: 'Chest', sets: 3, reps: '10–14', restSeconds: 75, suggestedWeightKg: 0, notes: 'Deep chest stretch at bottom, smooth press without shrugging shoulders.', equipment: 'Bodyweight', requiredEquipTags: ['Bodyweight'] },
  { id: 'ex-bw-3', name: 'Pike Push-Ups', muscleGroup: 'Shoulders', sets: 3, reps: '8–12', restSeconds: 90, suggestedWeightKg: 0, notes: 'Hips high, lower crown of head forward of hands to target anterior/medial delts.', equipment: 'Bodyweight', requiredEquipTags: ['Bodyweight'] },
  { id: 'ex-bw-4', name: 'Bodyweight Tempo Squats', muscleGroup: 'Quads', sets: 4, reps: '15–20', restSeconds: 75, suggestedWeightKg: 0, notes: '3-second descent, pause 1 second at parallel, drive through midfoot.', equipment: 'Bodyweight', requiredEquipTags: ['Bodyweight'] },
  { id: 'ex-bw-5', name: 'Reverse Lunges', muscleGroup: 'Quads', sets: 3, reps: '12 / leg', restSeconds: 75, suggestedWeightKg: 0, notes: 'Keep front shin vertical and brace core for clean balance.', equipment: 'Bodyweight', requiredEquipTags: ['Bodyweight'] },
  { id: 'ex-bw-6', name: 'Single-Leg Glute Bridge', muscleGroup: 'Hamstrings', sets: 3, reps: '12–15 / leg', restSeconds: 60, suggestedWeightKg: 0, notes: 'Squeeze glutes at the top for 1 second without overarching lower back.', equipment: 'Bodyweight', requiredEquipTags: ['Bodyweight'] },
  { id: 'ex-bw-7', name: 'Bench / Chair Tricep Dips', muscleGroup: 'Arms', sets: 3, reps: '10–15', restSeconds: 60, suggestedWeightKg: 0, notes: 'Keep back close to support and elbows tracking backward.', equipment: 'Bodyweight', requiredEquipTags: ['Bodyweight'] },
  { id: 'ex-bw-8', name: 'Prone Y-T-W Back Raises', muscleGroup: 'Back', sets: 3, reps: '12–15', restSeconds: 60, suggestedWeightKg: 0, notes: 'Squeeze shoulder blades down and back to strengthen mid-back and rear delts.', equipment: 'Bodyweight', requiredEquipTags: ['Bodyweight'] },
  { id: 'ex-bw-9', name: 'Dead Bug Core Press', muscleGroup: 'Core', sets: 3, reps: '12 / side', restSeconds: 60, suggestedWeightKg: 0, notes: 'Press lower back gently into floor while extending opposite arm and leg.', equipment: 'Bodyweight', requiredEquipTags: ['Bodyweight'] },
  { id: 'ex-bw-10', name: 'Plank Shoulder Taps', muscleGroup: 'Core', sets: 3, reps: '16–20 taps', restSeconds: 60, suggestedWeightKg: 0, notes: 'Resist hip rotation while tapping opposite shoulder steadily.', equipment: 'Bodyweight', requiredEquipTags: ['Bodyweight'] },
  { id: 'ex-bw-11', name: 'Standing Bodyweight Calf Raises', muscleGroup: 'Calves', sets: 3, reps: '15–20', restSeconds: 45, suggestedWeightKg: 0, notes: 'Pause 2 seconds at top contraction and full stretch on a step.', equipment: 'Bodyweight', requiredEquipTags: ['Bodyweight'] },
  { id: 'ex-bw-12', name: 'Doorframe / Towel Isometric Row', muscleGroup: 'Back', sets: 3, reps: '10–12', restSeconds: 75, suggestedWeightKg: 0, notes: 'Lean back with straight body and pull chest smoothly toward anchor.', equipment: 'Bodyweight', requiredEquipTags: ['Bodyweight'] },

  // Resistance Bands
  { id: 'ex-rb-1', name: 'Resistance Band Chest Press', muscleGroup: 'Chest', sets: 3, reps: '12–15', restSeconds: 75, suggestedWeightKg: 0, notes: 'Anchor band at chest height; squeeze pecs through full extension.', equipment: 'Resistance bands', requiredEquipTags: ['Resistance bands'] },
  { id: 'ex-rb-2', name: 'Resistance Band Seated Row', muscleGroup: 'Back', sets: 4, reps: '12–15', restSeconds: 75, suggestedWeightKg: 0, notes: 'Pull handles toward lower ribs and pause 1 second at contraction.', equipment: 'Resistance bands', requiredEquipTags: ['Resistance bands'] },
  { id: 'ex-rb-3', name: 'Banded Romanian Deadlift', muscleGroup: 'Hamstrings', sets: 3, reps: '12–15', restSeconds: 90, suggestedWeightKg: 0, notes: 'Stand on band, hinge hips back with neutral spine, drive hips through.', equipment: 'Resistance bands', requiredEquipTags: ['Resistance bands'] },
  { id: 'ex-rb-4', name: 'Banded Lateral Raise', muscleGroup: 'Shoulders', sets: 3, reps: '14–18', restSeconds: 60, suggestedWeightKg: 0, notes: 'Lead with elbows to shoulder height; avoid shrugging traps.', equipment: 'Resistance bands', requiredEquipTags: ['Resistance bands'] },
  { id: 'ex-rb-5', name: 'Banded Face Pulls', muscleGroup: 'Shoulders', sets: 3, reps: '15–18', restSeconds: 60, suggestedWeightKg: 0, notes: 'Pull band toward forehead with external shoulder rotation.', equipment: 'Resistance bands', requiredEquipTags: ['Resistance bands'] },
  { id: 'ex-rb-6', name: 'Banded Bicep Curl', muscleGroup: 'Arms', sets: 3, reps: '12–15', restSeconds: 60, suggestedWeightKg: 0, notes: 'Pin elbows to sides and control the lowering phase.', equipment: 'Resistance bands', requiredEquipTags: ['Resistance bands'] },

  // Dumbbells
  { id: 'ex-db-1', name: 'Flat Dumbbell Press', muscleGroup: 'Chest', sets: 3, reps: '8–10', restSeconds: 120, suggestedWeightKg: 24, notes: 'Retract shoulder blades and press along a slight inward arc.', equipment: 'Dumbbells', requiredEquipTags: ['Dumbbells'] },
  { id: 'ex-db-2', name: 'Seated Dumbbell Shoulder Press', muscleGroup: 'Shoulders', sets: 3, reps: '8–10', restSeconds: 105, suggestedWeightKg: 18, notes: 'Keep elbows angled ~30° forward for shoulder comfort.', equipment: 'Dumbbells', requiredEquipTags: ['Dumbbells'] },
  { id: 'ex-db-3', name: 'Single-Arm Dumbbell Row', muscleGroup: 'Back', sets: 4, reps: '8–12 / side', restSeconds: 90, suggestedWeightKg: 24, notes: 'Drive elbow toward hip pocket without twisting torso.', equipment: 'Dumbbells', requiredEquipTags: ['Dumbbells'] },
  { id: 'ex-db-4', name: 'Dumbbell Goblet Squat', muscleGroup: 'Quads', sets: 4, reps: '10–12', restSeconds: 90, suggestedWeightKg: 22, notes: 'Upright torso with elbows tracking inside knees at depth.', equipment: 'Dumbbells', requiredEquipTags: ['Dumbbells'] },
  { id: 'ex-db-5', name: 'Dumbbell Bulgarian Split Squat', muscleGroup: 'Quads', sets: 3, reps: '8–10 / leg', restSeconds: 90, suggestedWeightKg: 16, notes: 'Controlled descent, drive evenly through front foot.', equipment: 'Dumbbells', requiredEquipTags: ['Dumbbells'] },
  { id: 'ex-db-6', name: 'Dumbbell Romanian Deadlift', muscleGroup: 'Hamstrings', sets: 4, reps: '8–12', restSeconds: 105, suggestedWeightKg: 22, notes: 'Keep dumbbells brushing thighs; hinge until strong hamstring stretch.', equipment: 'Dumbbells', requiredEquipTags: ['Dumbbells'] },
  { id: 'ex-db-7', name: 'Dumbbell Lateral Raise', muscleGroup: 'Shoulders', sets: 3, reps: '12–15', restSeconds: 60, suggestedWeightKg: 10, notes: 'Soft elbow bend, raise to shoulder level without momentum.', equipment: 'Dumbbells', requiredEquipTags: ['Dumbbells'] },
  { id: 'ex-db-8', name: 'Incline / Alternating Dumbbell Curl', muscleGroup: 'Arms', sets: 3, reps: '10–12', restSeconds: 60, suggestedWeightKg: 12, notes: 'Keep upper arms stationary and squeeze biceps at top.', equipment: 'Dumbbells', requiredEquipTags: ['Dumbbells'] },
  { id: 'ex-db-9', name: 'Overhead Dumbbell Tricep Extension', muscleGroup: 'Arms', sets: 3, reps: '10–14', restSeconds: 75, suggestedWeightKg: 18, notes: 'Full long-head stretch behind head with elbows tucked.', equipment: 'Dumbbells', requiredEquipTags: ['Dumbbells'] },

  // Commercial Gym / Barbell / Cables / Machine / Pull-Up Bar
  { id: 'ex-gym-1', name: 'Incline Barbell Press', muscleGroup: 'Chest', sets: 4, reps: '6–8', restSeconds: 150, suggestedWeightKg: 65, notes: 'Controlled 2-second eccentric, touch upper chest cleanly.', equipment: 'Barbell', requiredEquipTags: ['Full gym equipment', 'Barbell'] },
  { id: 'ex-gym-2', name: 'Barbell Back Squat', muscleGroup: 'Quads', sets: 4, reps: '5–8', restSeconds: 180, suggestedWeightKg: 90, notes: 'Brace core tightly, break parallel with balanced foot pressure.', equipment: 'Barbell', requiredEquipTags: ['Full gym equipment', 'Barbell'] },
  { id: 'ex-gym-3', name: 'Barbell Romanian Deadlift', muscleGroup: 'Hamstrings', sets: 4, reps: '6–10', restSeconds: 150, suggestedWeightKg: 85, notes: 'Push hips straight back while maintaining a flat neutral spine.', equipment: 'Barbell', requiredEquipTags: ['Full gym equipment', 'Barbell'] },
  { id: 'ex-gym-4', name: 'Barbell Bent-Over Row', muscleGroup: 'Back', sets: 4, reps: '6–10', restSeconds: 120, suggestedWeightKg: 65, notes: 'Pull barbell toward lower ribcage with controlled lower.', equipment: 'Barbell', requiredEquipTags: ['Full gym equipment', 'Barbell'] },
  { id: 'ex-gym-5', name: 'Lat Pulldown (Wide / Neutral Grip)', muscleGroup: 'Back', sets: 4, reps: '8–12', restSeconds: 90, suggestedWeightKg: 55, notes: 'Drive elbows downward toward hips without leaning excessively.', equipment: 'Cables', requiredEquipTags: ['Full gym equipment', 'Cables'] },
  { id: 'ex-gym-6', name: 'Seated Cable Row', muscleGroup: 'Back', sets: 3, reps: '10–12', restSeconds: 90, suggestedWeightKg: 52.5, notes: 'Pause 1 second at mid-back squeeze on every rep.', equipment: 'Cables', requiredEquipTags: ['Full gym equipment', 'Cables'] },
  { id: 'ex-gym-7', name: 'Cable Lateral Raise', muscleGroup: 'Shoulders', sets: 4, reps: '12–15', restSeconds: 60, suggestedWeightKg: 10, notes: 'Constant medial delt tension from hip across body.', equipment: 'Cables', requiredEquipTags: ['Full gym equipment', 'Cables'] },
  { id: 'ex-gym-8', name: 'Cable Rope Tricep Pressdown', muscleGroup: 'Arms', sets: 3, reps: '12–15', restSeconds: 75, suggestedWeightKg: 25, notes: 'Keep elbows glued to ribs and separate rope at lockout.', equipment: 'Cables', requiredEquipTags: ['Full gym equipment', 'Cables'] },
  { id: 'ex-gym-9', name: 'Cable Face Pulls', muscleGroup: 'Shoulders', sets: 3, reps: '15–18', restSeconds: 60, suggestedWeightKg: 20, notes: 'Pull toward forehead with thumbs rotating backward.', equipment: 'Cables', requiredEquipTags: ['Full gym equipment', 'Cables'] },
  { id: 'ex-gym-10', name: 'Seated Leg Curl Machine', muscleGroup: 'Hamstrings', sets: 3, reps: '10–12', restSeconds: 75, suggestedWeightKg: 50, notes: 'Lock thigh pad snugly for maximal hamstring isolation.', equipment: 'Machine', requiredEquipTags: ['Full gym equipment', 'Machine'] },
  { id: 'ex-gym-11', name: 'Leg Press Machine', muscleGroup: 'Quads', sets: 4, reps: '8–12', restSeconds: 120, suggestedWeightKg: 130, notes: 'Control knee depth without letting lower back peel off pad.', equipment: 'Machine', requiredEquipTags: ['Full gym equipment', 'Machine'] },
  { id: 'ex-gym-12', name: 'Standing Calf Raise Machine', muscleGroup: 'Calves', sets: 4, reps: '12–15', restSeconds: 60, suggestedWeightKg: 60, notes: 'Full 2-second stretch at bottom, crisp top pause.', equipment: 'Machine', requiredEquipTags: ['Full gym equipment', 'Machine'] },
  { id: 'ex-gym-13', name: 'Pull-Ups / Assisted Pull-Ups', muscleGroup: 'Back', sets: 4, reps: '6–10', restSeconds: 120, suggestedWeightKg: 0, notes: 'Full dead hang to chest-to-bar; use band or machine assistance as needed.', equipment: 'Pull-Up Bar', requiredEquipTags: ['Full gym equipment', 'Pull-Up Bar'] },
  { id: 'ex-gym-14', name: 'Hanging Leg Raises', muscleGroup: 'Core', sets: 3, reps: '10–15', restSeconds: 60, suggestedWeightKg: 0, notes: 'Curl pelvis upward smoothly without swinging torso.', equipment: 'Pull-Up Bar', requiredEquipTags: ['Full gym equipment', 'Pull-Up Bar'] },
];

export function resolveAllowedEquipmentTags(
  gymAccess: GymAccess | 'Gym' | 'Home' | 'Both',
  selectedEquipment: string[]
): Set<string> {
  const tags = new Set<string>(['Bodyweight']);
  const lowerList = selectedEquipment.map((e) => e.toLowerCase());

  if (
    gymAccess === 'Commercial gym' ||
    gymAccess === 'Both' ||
    gymAccess === 'Gym' ||
    lowerList.some((e) => e.includes('full gym'))
  ) {
    tags.add('Full gym equipment');
    tags.add('Barbell');
    tags.add('Dumbbells');
    tags.add('Cables');
    tags.add('Machine');
    tags.add('Pull-Up Bar');
    tags.add('Bench');
    tags.add('Resistance bands');
  }

  for (const item of selectedEquipment) {
    const l = item.toLowerCase();
    if (l.includes('dumbbell')) tags.add('Dumbbells');
    if (l.includes('band')) tags.add('Resistance bands');
    if (l.includes('barbell')) tags.add('Barbell');
    if (l.includes('cable')) tags.add('Cables');
    if (l.includes('machine')) tags.add('Machine');
    if (l.includes('pull')) tags.add('Pull-Up Bar');
    if (l.includes('bench')) tags.add('Bench');
  }

  // Strictly enforce home-only Bodyweight selection
  if (
    (gymAccess === 'Home workout' || gymAccess === 'Home') &&
    selectedEquipment.length === 1 &&
    lowerList[0].includes('bodyweight')
  ) {
    return new Set(['Bodyweight']);
  }

  return tags;
}

export function getExercisesForUserEquipment(
  gymAccess: GymAccess | 'Gym' | 'Home' | 'Both',
  selectedEquipment: string[]
): PlannedExercise[] {
  const allowed = resolveAllowedEquipmentTags(gymAccess, selectedEquipment);
  return FULL_EXERCISE_LIBRARY.filter((ex) => {
    const req = ex.requiredEquipTags ?? [ex.equipment];
    return req.some((tag) => allowed.has(tag));
  });
}

// ============================================================================
// Personalized Fitness Engine (Validated Estimations + Under-18 Safety Guard)
// ============================================================================

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  Sedentary: 1.2,
  'Lightly active': 1.375,
  'Moderately active': 1.55,
  'Very active': 1.725,
  'Extremely active': 1.9,
};

function getBmiCategory(bmi: number): string {
  if (bmi < 18.5) return 'Below typical range (informational)';
  if (bmi < 25) return 'Typical range (informational)';
  if (bmi < 30) return 'Above typical range (informational)';
  return 'Elevated range (informational)';
}

export function recommendSplitForProfile(daysPerWeek: number, experience: ExperienceLevel): TrainingSplit {
  if (daysPerWeek <= 3) return 'Full Body';
  if (daysPerWeek === 4) return 'Upper/Lower';
  if (experience === 'Beginner' && daysPerWeek <= 4) return 'Upper/Lower';
  return 'Push/Pull/Legs';
}

export function calculatePersonalizedTargets(profile: Partial<UserProfile>): PersonalizedTargets {
  const missingFields: string[] = [];
  if (!profile.age || profile.age <= 0) missingFields.push('Age');
  if (!profile.heightCm || profile.heightCm <= 0) missingFields.push('Height');
  if (!profile.currentWeightKg || profile.currentWeightKg <= 0) missingFields.push('Current weight');
  if (!profile.targetWeightKg || profile.targetWeightKg <= 0) missingFields.push('Target weight');
  if (!profile.primaryGoal) missingFields.push('Fitness goal');
  if (!profile.activityLevel) missingFields.push('Activity level');

  const days = profile.weeklySessionTarget ?? 4;
  const experience = profile.experienceLevel ?? 'Beginner';
  const recommendedSplit = recommendSplitForProfile(days, experience);

  if (missingFields.length > 0) {
    return {
      bmi: null,
      bmiCategory: 'Pending profile data',
      bmrEstimate: null,
      tdeeEstimate: null,
      dailyCalorieTarget: null,
      calorieRangeMin: null,
      calorieRangeMax: null,
      dailyProteinTargetG: null,
      dailyCarbTargetG: null,
      dailyFatTargetG: null,
      targetWeightDeltaKg: 0,
      recommendedWaterMl: 2500,
      recommendedSteps: 8000,
      recommendedSleepHours: 8,
      recommendedSplit,
      isUnder18: (profile.age ?? 25) < 18,
      guidanceNote: `Complete required profile details (${missingFields.join(', ')}) to generate personalized estimates.`,
      missingFields,
    };
  }

  const age = profile.age!;
  const heightCm = profile.heightCm!;
  const weightKg = profile.currentWeightKg!;
  const targetWeightKg = profile.targetWeightKg!;
  const goal = profile.primaryGoal!;
  const activity = profile.activityLevel!;

  const heightM = heightCm / 100;
  const bmi = Number((weightKg / (heightM * heightM)).toFixed(1));
  const targetWeightDeltaKg = Number((targetWeightKg - weightKg).toFixed(1));
  const recommendedWaterMl = Math.min(4200, Math.max(2200, Math.round((weightKg * 35) / 100) * 100));

  // Under-18 Safety Guard: Never prescribe restrictive calorie targets or weight-loss plans
  if (age < 18) {
    return {
      bmi,
      bmiCategory: 'Informational reference only (under-18 growth varies)',
      bmrEstimate: null,
      tdeeEstimate: null,
      dailyCalorieTarget: null,
      calorieRangeMin: null,
      calorieRangeMax: null,
      dailyProteinTargetG: null,
      dailyCarbTargetG: null,
      dailyFatTargetG: null,
      targetWeightDeltaKg,
      recommendedWaterMl: Math.min(3000, Math.max(2000, recommendedWaterMl)),
      recommendedSteps: 9000,
      recommendedSleepHours: 8.5,
      recommendedSplit: days <= 3 ? 'Full Body' : 'Upper/Lower',
      isUnder18: true,
      guidanceNote:
        'Because you are under 18, FitMind AI focuses on age-appropriate movement quality, balanced whole foods, hydration, and sleep rather than calorie restriction or weight-loss targets. Please consult a parent, guardian, pediatrician, or registered dietitian for individualized nutrition advice.',
      missingFields: [],
    };
  }

  // Mifflin-St Jeor BMR estimation
  const gLower = (profile.gender ?? '').toLowerCase();
  const sexOffset = gLower.startsWith('m') ? 5 : gLower.startsWith('f') ? -161 : -78;
  const bmrEstimate = Math.round(10 * weightKg + 6.25 * heightCm - 5 * age + sexOffset);
  const tdeeEstimate = Math.round(bmrEstimate * (ACTIVITY_MULTIPLIERS[activity] ?? 1.55));

  const pace = profile.targetPace ?? 'Steady';
  const paceShift = pace === 'Conservative' ? 0.8 : pace === 'Ambitious' ? 1.15 : 1.0;

  let calorieOffset = 0;
  let rangeSpread = 100;
  let proteinPerKg = 1.8;
  let fatRatio = 0.27;
  let recommendedSteps = 8500;
  let guidanceNote = '';

  switch (goal) {
    case 'Bulk / Muscle Gain':
      calorieOffset = Math.round(280 * paceShift);
      rangeSpread = 100;
      proteinPerKg = 2.0;
      fatRatio = 0.25;
      recommendedSteps = 8000;
      guidanceNote =
        'Conservative estimated surplus paired with progressive resistance training to support lean muscle gain while limiting excess fat accumulation.';
      break;
    case 'Cut / Fat Loss':
      calorieOffset = -Math.round(375 * paceShift);
      rangeSpread = 100;
      proteinPerKg = 2.1;
      fatRatio = 0.27;
      recommendedSteps = 10000;
      guidanceNote =
        'Moderate estimated calorie deficit with elevated protein and steady daily steps to help preserve strength and lean mass.';
      break;
    case 'Body Recomposition':
      calorieOffset = -50;
      rangeSpread = 120;
      proteinPerKg = 2.1;
      fatRatio = 0.28;
      recommendedSteps = 9000;
      guidanceNote =
        'Near-maintenance estimated energy intake combined with high protein and consistent progressive overload for gradual body recomposition.';
      break;
    case 'Strength':
      calorieOffset = Math.round(125 * paceShift);
      rangeSpread = 100;
      proteinPerKg = 1.9;
      fatRatio = 0.28;
      recommendedSteps = 8000;
      guidanceNote =
        'Maintenance-to-light-surplus fueling with longer rest periods and lower-rep compound lifts to support maximal force progression.';
      break;
    case 'Endurance':
      calorieOffset = Math.round(175 * paceShift);
      rangeSpread = 120;
      proteinPerKg = 1.65;
      fatRatio = 0.24;
      recommendedSteps = 11000;
      guidanceNote =
        'Carbohydrate-supported fueling and higher-rep conditioning capacity to sustain longer training durations and recovery.';
      break;
    case 'General Fitness':
    default:
      calorieOffset = 0;
      rangeSpread = 120;
      proteinPerKg = 1.65;
      fatRatio = 0.28;
      recommendedSteps = 8500;
      guidanceNote =
        'Balanced maintenance-range estimate designed around sustainable training frequency, daily movement, and consistent sleep.';
      break;
  }

  const safeFloor = Math.max(1350, Math.round(bmrEstimate * 1.05));
  const dailyCalorieTarget = Math.max(safeFloor, Math.round((tdeeEstimate + calorieOffset) / 10) * 10);
  const calorieRangeMin = Math.max(safeFloor, dailyCalorieTarget - rangeSpread);
  const calorieRangeMax = dailyCalorieTarget + rangeSpread;

  // Protein calculated relative to sensible reference weight so targets remain realistic
  const referenceWeightKg = Math.min(weightKg, Math.max(targetWeightKg, weightKg * 0.9));
  const dailyProteinTargetG = Math.round(referenceWeightKg * proteinPerKg);
  const dailyFatTargetG = Math.max(
    Math.round(referenceWeightKg * 0.7),
    Math.round((dailyCalorieTarget * fatRatio) / 9)
  );
  const remainingCarbKcal = Math.max(
    240,
    dailyCalorieTarget - dailyProteinTargetG * 4 - dailyFatTargetG * 9
  );
  const dailyCarbTargetG = Math.round(remainingCarbKcal / 4);

  return {
    bmi,
    bmiCategory: getBmiCategory(bmi),
    bmrEstimate,
    tdeeEstimate,
    dailyCalorieTarget,
    calorieRangeMin,
    calorieRangeMax,
    dailyProteinTargetG,
    dailyCarbTargetG,
    dailyFatTargetG,
    targetWeightDeltaKg,
    recommendedWaterMl,
    recommendedSteps,
    recommendedSleepHours: goal === 'Bulk / Muscle Gain' || goal === 'Strength' ? 8.0 : 7.5,
    recommendedSplit,
    isUnder18: false,
    guidanceNote,
    missingFields: [],
  };
}

// ============================================================================
// Personalized Weekly Workout Plan Generator (Equipment-Safe)
// ============================================================================

export function generatePersonalizedWeekPlan(
  config: WorkoutPlannerConfig,
  gymAccess?: GymAccess
): WorkoutDayPlan[] {
  const effectiveAccess = gymAccess ?? (config.location === 'Home' ? 'Home workout' : config.location === 'Both' ? 'Both' : 'Commercial gym');
  const pool = getExercisesForUserEquipment(effectiveAccess, config.equipment);

  const pickForMuscles = (muscles: string[], count: number): PlannedExercise[] => {
    const selected: PlannedExercise[] = [];
    const usedIds = new Set<string>();

    const preferNonBwFirst =
      effectiveAccess === 'Commercial gym' ||
      effectiveAccess === 'Both' ||
      config.equipment.some((e) => !e.toLowerCase().includes('bodyweight'));

    const sortPool = (items: PlannedExercise[]) =>
      [...items].sort((a, b) => {
        if (!preferNonBwFirst) return 0;
        const aBw = a.equipment === 'Bodyweight' ? 1 : 0;
        const bBw = b.equipment === 'Bodyweight' ? 1 : 0;
        return aBw - bBw;
      });

    // Pass 1: pick one per target muscle in order
    for (const m of muscles) {
      if (selected.length >= count) break;
      const candidate = sortPool(pool).find(
        (e) => e.muscleGroup === m && !usedIds.has(e.id)
      );
      if (candidate) {
        usedIds.add(candidate.id);
        selected.push(candidate);
      }
    }

    // Pass 2: fill remaining slots from target muscles
    for (const m of muscles) {
      if (selected.length >= count) break;
      const candidates = sortPool(pool).filter(
        (e) => e.muscleGroup === m && !usedIds.has(e.id)
      );
      for (const c of candidates) {
        if (selected.length >= count) break;
        usedIds.add(c.id);
        selected.push(c);
      }
    }

    // Pass 3: fallback from remaining allowed pool if still short
    if (selected.length < count) {
      for (const c of sortPool(pool)) {
        if (selected.length >= count) break;
        if (!usedIds.has(c.id)) {
          usedIds.add(c.id);
          selected.push(c);
        }
      }
    }

    return selected.map((ex, i) => {
      const repRange =
        config.goal === 'Strength'
          ? '4–6'
          : config.goal === 'Endurance'
          ? '14–18'
          : config.goal === 'Bulk / Muscle Gain'
          ? '8–12'
          : config.goal === 'Cut / Fat Loss'
          ? '10–14'
          : ex.reps;

      const restSeconds =
        config.goal === 'Strength'
          ? Math.min(180, Math.max(120, ex.restSeconds + 30))
          : config.goal === 'Endurance' || config.goal === 'Cut / Fat Loss'
          ? Math.max(45, ex.restSeconds - 20)
          : ex.restSeconds;

      const sets =
        config.experience === 'Beginner'
          ? Math.max(2, Math.min(3, ex.sets))
          : config.experience === 'Advanced'
          ? Math.min(5, ex.sets + 1)
          : ex.sets;

      const weightScale =
        config.experience === 'Beginner' ? 0.65 : config.experience === 'Advanced' ? 1.2 : 1.0;

      return {
        ...ex,
        id: `${ex.id}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        sets,
        reps: repRange,
        restSeconds,
        suggestedWeightKg:
          ex.suggestedWeightKg > 0
            ? Math.round((ex.suggestedWeightKg * weightScale) / 2.5) * 2.5
            : 0,
      };
    });
  };

  const countPerSession =
    config.sessionDurationMin <= 30
      ? 4
      : config.sessionDurationMin <= 45
      ? 5
      : config.sessionDurationMin <= 60
      ? 6
      : 7;

  const kcalPerMin =
    config.goal === 'Cut / Fat Loss' || config.goal === 'Endurance' ? 9.5 : 8.2;
  const estKcal = Math.round(config.sessionDurationMin * kcalPerMin);

  const dayMeta = [
    { dayKey: 'mon', dayName: 'Mon' },
    { dayKey: 'tue', dayName: 'Tue' },
    { dayKey: 'wed', dayName: 'Wed' },
    { dayKey: 'thu', dayName: 'Thu' },
    { dayKey: 'fri', dayName: 'Fri' },
    { dayKey: 'sat', dayName: 'Sat' },
    { dayKey: 'sun', dayName: 'Sun' },
  ];

  const activeIndicesByCount: Record<number, number[]> = {
    2: [0, 3],
    3: [0, 2, 4],
    4: [0, 1, 3, 4],
    5: [0, 1, 2, 4, 5],
    6: [0, 1, 2, 3, 4, 5],
  };

  const clampedDays = Math.max(2, Math.min(6, config.daysPerWeek));
  const activeSet = new Set(activeIndicesByCount[clampedDays] ?? [0, 1, 3, 4]);

  const templatesBySplit: Record<TrainingSplit, Array<{ title: string; focus: string; muscles: string[] }>> = {
    'Full Body': [
      { title: 'Full Body A · Foundation', focus: 'Quads, Chest, Back, Core', muscles: ['Quads', 'Chest', 'Back', 'Shoulders', 'Core'] },
      { title: 'Full Body B · Posterior & Push', focus: 'Hamstrings, Shoulders, Back, Arms', muscles: ['Hamstrings', 'Shoulders', 'Back', 'Chest', 'Arms', 'Core'] },
      { title: 'Full Body C · Balanced Volume', focus: 'Quads, Back, Chest, Arms, Calves', muscles: ['Quads', 'Back', 'Chest', 'Hamstrings', 'Arms', 'Calves'] },
      { title: 'Full Body D · Conditioning & Core', focus: 'Shoulders, Core, Legs, Arms', muscles: ['Shoulders', 'Quads', 'Back', 'Core', 'Arms'] },
      { title: 'Full Body E · Strength Circuit', focus: 'Compound Full-Body', muscles: ['Chest', 'Back', 'Quads', 'Hamstrings', 'Core'] },
      { title: 'Full Body F · Accessory & Mobility', focus: 'Arms, Delts, Trunk', muscles: ['Shoulders', 'Arms', 'Core', 'Calves'] },
    ],
    'Upper/Lower': [
      { title: 'Upper Body A · Primary Strength', focus: 'Chest, Back, Shoulders, Arms', muscles: ['Chest', 'Back', 'Shoulders', 'Arms'] },
      { title: 'Lower Body A · Quad & Core', focus: 'Quads, Hamstrings, Calves, Core', muscles: ['Quads', 'Hamstrings', 'Calves', 'Core'] },
      { title: 'Upper Body B · Hypertrophy', focus: 'Back, Chest, Shoulders, Arms', muscles: ['Back', 'Chest', 'Shoulders', 'Arms'] },
      { title: 'Lower Body B · Posterior Chain', focus: 'Hamstrings, Quads, Core, Calves', muscles: ['Hamstrings', 'Quads', 'Core', 'Calves'] },
      { title: 'Upper C · Delts & Arms Focus', focus: 'Shoulders, Arms, Upper Back', muscles: ['Shoulders', 'Arms', 'Back', 'Core'] },
      { title: 'Lower C · Conditioning & Stability', focus: 'Unilateral Legs & Core', muscles: ['Quads', 'Hamstrings', 'Core', 'Calves'] },
    ],
    'Push/Pull/Legs': [
      { title: 'Push · Chest, Shoulders & Triceps', focus: 'Chest, Delts, Triceps', muscles: ['Chest', 'Shoulders', 'Arms'] },
      { title: 'Pull · Back Density & Biceps', focus: 'Back, Rear Delts, Biceps', muscles: ['Back', 'Shoulders', 'Arms', 'Core'] },
      { title: 'Legs · Strength & Posterior Chain', focus: 'Quads, Hamstrings, Calves, Core', muscles: ['Quads', 'Hamstrings', 'Calves', 'Core'] },
      { title: 'Push B · Hypertrophy Focus', focus: 'Chest, Medial Delts, Triceps', muscles: ['Chest', 'Shoulders', 'Arms', 'Core'] },
      { title: 'Pull B · Width & Posture', focus: 'Lats, Mid-Back, Biceps', muscles: ['Back', 'Arms', 'Shoulders'] },
      { title: 'Legs B · Volume & Core', focus: 'Hamstrings, Quads, Calves, Core', muscles: ['Hamstrings', 'Quads', 'Core', 'Calves'] },
    ],
    'Bro Split': [
      { title: 'Chest & Core', focus: 'Pecs & Trunk', muscles: ['Chest', 'Core'] },
      { title: 'Back & Rear Delts', focus: 'Lats & Upper Back', muscles: ['Back', 'Shoulders'] },
      { title: 'Legs Complete', focus: 'Quads, Hamstrings, Calves', muscles: ['Quads', 'Hamstrings', 'Calves'] },
      { title: 'Shoulders & Stability', focus: 'Anterior, Medial & Rear Delts', muscles: ['Shoulders', 'Core'] },
      { title: 'Arms & Conditioning', focus: 'Biceps, Triceps & Core', muscles: ['Arms', 'Core'] },
      { title: 'Full Body Weak-Point', focus: 'Priority Muscle Groups', muscles: config.preferredMuscles.length ? config.preferredMuscles : ['Back', 'Shoulders', 'Core'] },
    ],
    Custom: [
      { title: 'Session A · Priority Compound', focus: 'Custom Priority Split', muscles: config.preferredMuscles.length ? config.preferredMuscles : ['Chest', 'Back', 'Quads'] },
      { title: 'Session B · Balanced Strength', focus: 'Posterior & Upper', muscles: ['Hamstrings', 'Shoulders', 'Arms', 'Core'] },
      { title: 'Session C · Hypertrophy', focus: 'Full-Range Accessories', muscles: ['Chest', 'Back', 'Quads', 'Core'] },
      { title: 'Session D · Conditioning', focus: 'Legs, Delts, Trunk', muscles: ['Quads', 'Hamstrings', 'Shoulders', 'Core'] },
      { title: 'Session E · Upper Volume', focus: 'Chest, Back, Arms', muscles: ['Chest', 'Back', 'Arms'] },
      { title: 'Session F · Lower & Core', focus: 'Lower Body & Trunk', muscles: ['Quads', 'Hamstrings', 'Calves', 'Core'] },
    ],
  };

  const splitTemplates = templatesBySplit[config.split] ?? templatesBySplit['Upper/Lower'];
  let sessionCursor = 0;

  return dayMeta.map((d, idx) => {
    if (!activeSet.has(idx)) {
      return {
        dayKey: d.dayKey,
        dayName: d.dayName,
        title: idx === 6 ? 'Full Rest & Recovery' : 'Active Recovery & Mobility',
        focus: idx === 6 ? 'Sleep, Hydration & Nutrition Prep' : 'Light Walk & Joint Mobility',
        isRestDay: true,
        durationMin: idx === 6 ? 0 : 25,
        estimatedKcal: idx === 6 ? 0 : 160,
        exercises: [],
      };
    }

    const template = splitTemplates[sessionCursor % splitTemplates.length];
    sessionCursor += 1;
    return {
      dayKey: d.dayKey,
      dayName: d.dayName,
      title: template.title,
      focus: template.focus,
      isRestDay: false,
      durationMin: config.sessionDurationMin,
      estimatedKcal: estKcal,
      exercises: pickForMuscles(template.muscles, countPerSession),
    };
  });
}

// ============================================================================
// Dietary-Safe & Allergen-Safe Nutrition Catalog
// ============================================================================

export const EXPANDED_FOOD_CATALOG: CatalogFoodItem[] = [
  { id: 'cat-1', name: 'Grilled Herb Chicken Breast & Jasmine Rice', category: 'Complete Meal', servingSize: '1 plate (380g)', calories: 555, proteinG: 56, carbsG: 58, fatG: 9, dietTags: ['Non-vegetarian', 'Other'], allergens: [], budgetTier: 'Budget-friendly' },
  { id: 'cat-2', name: 'Wild Salmon, Quinoa & Avocado Bowl', category: 'Complete Meal', servingSize: '1 bowl (420g)', calories: 690, proteinG: 48, carbsG: 56, fatG: 28, dietTags: ['Non-vegetarian', 'Other'], allergens: ['Fish'], budgetTier: 'Premium' },
  { id: 'cat-3', name: 'Lean Turkey & Egg White Scramble with Oats', category: 'Complete Meal', servingSize: '1 plate (350g)', calories: 470, proteinG: 46, carbsG: 42, fatG: 12, dietTags: ['Non-vegetarian', 'Other'], allergens: ['Eggs'], budgetTier: 'Balanced' },
  { id: 'cat-4', name: 'Scrambled Whole Eggs & Spinach on Wholegrain Toast', category: 'Complete Meal', servingSize: '3 eggs + 2 slices', calories: 450, proteinG: 28, carbsG: 36, fatG: 20, dietTags: ['Eggetarian', 'Non-vegetarian', 'Other'], allergens: ['Eggs', 'Gluten'], budgetTier: 'Budget-friendly' },
  { id: 'cat-5', name: 'Egg White & Paneer Bhurji Bowl with Roti', category: 'Complete Meal', servingSize: '1 bowl (340g)', calories: 495, proteinG: 40, carbsG: 42, fatG: 18, dietTags: ['Eggetarian', 'Non-vegetarian', 'Other'], allergens: ['Eggs', 'Dairy', 'Gluten'], budgetTier: 'Budget-friendly' },
  { id: 'cat-6', name: 'Spiced Paneer Tikka & Brown Rice Bowl', category: 'Complete Meal', servingSize: '1 bowl (380g)', calories: 580, proteinG: 34, carbsG: 58, fatG: 22, dietTags: ['Vegetarian', 'Eggetarian', 'Non-vegetarian', 'Other'], allergens: ['Dairy'], budgetTier: 'Balanced' },
  { id: 'cat-7', name: 'Greek Yogurt, Whey & Mixed Berry Parfait', category: 'Snack', servingSize: '1 cup (280g)', calories: 330, proteinG: 36, carbsG: 32, fatG: 5, dietTags: ['Vegetarian', 'Eggetarian', 'Non-vegetarian', 'Other'], allergens: ['Dairy'], budgetTier: 'Balanced' },
  { id: 'cat-8', name: 'Cottage Cheese & Roasted Pumpkin Seeds', category: 'Snack', servingSize: '200g', calories: 260, proteinG: 26, carbsG: 10, fatG: 12, dietTags: ['Vegetarian', 'Eggetarian', 'Non-vegetarian', 'Other'], allergens: ['Dairy'], budgetTier: 'Budget-friendly' },
  { id: 'cat-9', name: 'Crispy Tofu, Edamame & Quinoa Power Bowl', category: 'Complete Meal', servingSize: '1 bowl (420g)', calories: 540, proteinG: 36, carbsG: 56, fatG: 18, dietTags: ['Vegan', 'Vegetarian', 'Eggetarian', 'Non-vegetarian', 'Other'], allergens: ['Soy'], budgetTier: 'Budget-friendly' },
  { id: 'cat-10', name: 'Red Lentil Dal, Chickpeas & Steamed Rice', category: 'Complete Meal', servingSize: '1 bowl (420g)', calories: 510, proteinG: 24, carbsG: 84, fatG: 7, dietTags: ['Vegan', 'Vegetarian', 'Eggetarian', 'Non-vegetarian', 'Other'], allergens: [], budgetTier: 'Budget-friendly' },
  { id: 'cat-11', name: 'Pea Protein, Oats, Chia & Banana Smoothie', category: 'Complete Meal', servingSize: '1 shake (450ml)', calories: 430, proteinG: 34, carbsG: 56, fatG: 8, dietTags: ['Vegan', 'Vegetarian', 'Eggetarian', 'Non-vegetarian', 'Other'], allergens: [], budgetTier: 'Balanced' },
  { id: 'cat-12', name: 'Black Bean, Roasted Sweet Potato & Avocado Bowl', category: 'Complete Meal', servingSize: '1 bowl (400g)', calories: 520, proteinG: 20, carbsG: 74, fatG: 16, dietTags: ['Vegan', 'Vegetarian', 'Eggetarian', 'Non-vegetarian', 'Other'], allergens: [], budgetTier: 'Budget-friendly' },
  { id: 'cat-13', name: 'Seared Lean Sirloin & Roasted Sweet Potato', category: 'Complete Meal', servingSize: '1 plate (400g)', calories: 640, proteinG: 52, carbsG: 58, fatG: 20, dietTags: ['Non-vegetarian', 'Other'], allergens: [], budgetTier: 'Premium' },
  { id: 'cat-14', name: 'Rolled Oats with Chia, Cinnamon & Banana', category: 'Carbs', servingSize: '1 bowl (300g)', calories: 380, proteinG: 13, carbsG: 66, fatG: 8, dietTags: ['Vegan', 'Vegetarian', 'Eggetarian', 'Non-vegetarian', 'Other'], allergens: [], budgetTier: 'Budget-friendly' },
  { id: 'cat-15', name: 'Roasted Chickpeas & Mixed Fruit Cup', category: 'Snack', servingSize: '180g', calories: 250, proteinG: 11, carbsG: 42, fatG: 4, dietTags: ['Vegan', 'Vegetarian', 'Eggetarian', 'Non-vegetarian', 'Other'], allergens: [], budgetTier: 'Budget-friendly' },
  { id: 'cat-16', name: 'Whey Isolate Protein Shake (Water)', category: 'Protein', servingSize: '1 scoop (32g)', calories: 125, proteinG: 27, carbsG: 2, fatG: 1, dietTags: ['Vegetarian', 'Eggetarian', 'Non-vegetarian', 'Other'], allergens: ['Dairy'], budgetTier: 'Balanced' },
  { id: 'cat-17', name: 'Plant Protein Shake (Pea + Rice Blend)', category: 'Protein', servingSize: '1 scoop (34g)', calories: 135, proteinG: 26, carbsG: 4, fatG: 2, dietTags: ['Vegan', 'Vegetarian', 'Eggetarian', 'Non-vegetarian', 'Other'], allergens: [], budgetTier: 'Balanced' },
];

export function filterFoodCatalogForUser(profile: UserProfile): CatalogFoodItem[] {
  const allergyTerms = [
    ...profile.allergies,
    ...profile.foodRestrictions,
    ...profile.foodsToAvoid,
  ]
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  return EXPANDED_FOOD_CATALOG.filter((item) => {
    const dietMatch =
      profile.dietaryPreference === 'Other' ||
      item.dietTags.includes(profile.dietaryPreference);
    if (!dietMatch) return false;

    const itemText = `${item.name} ${item.allergens.join(' ')}`.toLowerCase();
    for (const term of allergyTerms) {
      if (term.length >= 3 && itemText.includes(term)) {
        return false;
      }
    }
    return true;
  });
}

export function buildPersonalizedMealSuggestions(profile: UserProfile): Array<{
  time: string;
  slot: string;
  idea: string;
}> {
  const safeFoods = filterFoodCatalogForUser(profile);
  const fallback = safeFoods.length > 0 ? safeFoods : EXPANDED_FOOD_CATALOG.filter((f) => f.allergens.length === 0);

  const slotsByCount: Record<number, Array<{ time: string; slot: string }>> = {
    2: [
      { time: '11:30 AM', slot: 'Meal 1 (Main)' },
      { time: '06:30 PM', slot: 'Meal 2 (Main)' },
    ],
    3: [
      { time: '08:00 AM', slot: 'Breakfast' },
      { time: '01:00 PM', slot: 'Lunch' },
      { time: '07:30 PM', slot: 'Dinner' },
    ],
    4: [
      { time: '08:00 AM', slot: 'Breakfast' },
      { time: '01:00 PM', slot: 'Lunch' },
      { time: '04:30 PM', slot: 'Pre/Post-Workout Snack' },
      { time: '07:45 PM', slot: 'Dinner' },
    ],
    5: [
      { time: '07:30 AM', slot: 'Breakfast' },
      { time: '11:00 AM', slot: 'Mid-Morning Snack' },
      { time: '02:00 PM', slot: 'Lunch' },
      { time: '05:00 PM', slot: 'Training Fuel Snack' },
      { time: '08:00 PM', slot: 'Dinner' },
    ],
    6: [
      { time: '07:30 AM', slot: 'Breakfast' },
      { time: '10:30 AM', slot: 'Snack 1' },
      { time: '01:30 PM', slot: 'Lunch' },
      { time: '04:30 PM', slot: 'Snack 2' },
      { time: '07:30 PM', slot: 'Dinner' },
      { time: '09:30 PM', slot: 'Evening Protein' },
    ],
  };

  const mealsCount = Math.max(2, Math.min(6, profile.mealsPerDay || 4));
  const schedule = slotsByCount[mealsCount] ?? slotsByCount[4];

  return schedule.map((slot, idx) => {
    const food = fallback[idx % fallback.length];
    return {
      time: slot.time,
      slot: slot.slot,
      idea: `${food.name} · ~${food.calories} kcal · ${food.proteinG}g protein`,
    };
  });
}

// ============================================================================
// Personalized Starter Habits
// ============================================================================

export function generatePersonalizedHabits(
  profile: UserProfile,
  targets: PersonalizedTargets
): DailyHabit[] {
  const waterL = (targets.recommendedWaterMl / 1000).toFixed(1);
  const habits: DailyHabit[] = [
    {
      id: 'hab-hydration',
      name: 'Hit daily hydration target',
      category: 'Hydration',
      targetLabel: `${waterL} L daily`,
      streakDays: 0,
      completed: false,
      weekHistory: [false, false, false, false, false, false, false],
    },
    {
      id: 'hab-workout',
      name: 'Complete scheduled workout',
      category: 'Training',
      targetLabel: `${profile.weeklySessionTarget} sessions/week`,
      streakDays: 0,
      completed: false,
      weekHistory: [false, false, false, false, false, false, false],
    },
    {
      id: 'hab-sleep',
      name: 'Consistent sleep window',
      category: 'Recovery',
      targetLabel: `${targets.recommendedSleepHours}h target`,
      streakDays: 0,
      completed: false,
      weekHistory: [false, false, false, false, false, false, false],
    },
    {
      id: 'hab-steps',
      name: 'Daily movement & steps',
      category: 'Activity',
      targetLabel: `${targets.recommendedSteps.toLocaleString()} steps`,
      streakDays: 0,
      completed: false,
      weekHistory: [false, false, false, false, false, false, false],
    },
  ];

  if (targets.isUnder18) {
    habits.push({
      id: 'hab-balanced-meals',
      name: 'Balanced whole-food meals',
      category: 'Nutrition',
      targetLabel: `${profile.mealsPerDay} balanced meals`,
      streakDays: 0,
      completed: false,
      weekHistory: [false, false, false, false, false, false, false],
    });
  } else {
    habits.push({
      id: 'hab-protein',
      name: 'Reach daily protein target',
      category: 'Nutrition',
      targetLabel: `${targets.dailyProteinTargetG ?? 140}g protein`,
      streakDays: 0,
      completed: false,
      weekHistory: [false, false, false, false, false, false, false],
    });
  }

  return habits;
}

// ============================================================================
// Verification Test Archetypes (User A, User B, User C)
// ============================================================================

export interface ArchetypePreset {
  id: 'user-a' | 'user-b' | 'user-c';
  label: string;
  summary: string;
  draft: Partial<OnboardingDraft>;
}

export const ONBOARDING_TEST_ARCHETYPES: ArchetypePreset[] = [
  {
    id: 'user-a',
    label: 'User A · Beginner / Bulk / Gym / 4d',
    summary: '24 yrs · 64 → 72 kg · Commercial gym · 4 days/wk · Non-vegetarian',
    draft: {
      fullName: 'Aarav Sharma',
      age: '24',
      gender: 'Male',
      heightCm: '176',
      currentWeight: '64',
      targetWeight: '72',
      country: 'India',
      units: 'metric',
      experienceLevel: 'Beginner',
      activityLevel: 'Lightly active',
      gymAccess: 'Commercial gym',
      availableEquipment: ['Full gym equipment'],
      weeklySessionTarget: 4,
      sessionDurationMin: 60,
      primaryGoal: 'Bulk / Muscle Gain',
      targetPace: 'Steady',
      dietaryPreference: 'Non-vegetarian',
      allergies: [],
      mealsPerDay: 4,
      preferredFoods: 'Chicken, rice, oats, eggs',
      foodsToAvoid: '',
      nutritionBudget: 'Balanced',
    },
  },
  {
    id: 'user-b',
    label: 'User B · Intermediate / Cut / Gym / 5d',
    summary: '31 yrs · 86 → 77 kg · Commercial gym · 5 days/wk · Eggetarian',
    draft: {
      fullName: 'Maya Lin',
      age: '31',
      gender: 'Female',
      heightCm: '168',
      currentWeight: '86',
      targetWeight: '77',
      country: 'United States',
      units: 'metric',
      experienceLevel: 'Intermediate',
      activityLevel: 'Moderately active',
      gymAccess: 'Commercial gym',
      availableEquipment: ['Full gym equipment', 'Dumbbells'],
      weeklySessionTarget: 5,
      sessionDurationMin: 60,
      primaryGoal: 'Cut / Fat Loss',
      targetPace: 'Steady',
      dietaryPreference: 'Eggetarian',
      allergies: ['Peanuts'],
      mealsPerDay: 4,
      preferredFoods: 'Eggs, Greek yogurt, quinoa, berries',
      foodsToAvoid: 'Deep-fried snacks',
      nutritionBudget: 'Balanced',
    },
  },
  {
    id: 'user-c',
    label: 'User C · Beginner / Recomp / Home / 3d',
    summary: '27 yrs · 74 → 72 kg · Home workout (Bodyweight + Bands) · 3 days/wk · Vegetarian',
    draft: {
      fullName: 'Liam Patel',
      age: '27',
      gender: 'Male',
      heightCm: '174',
      currentWeight: '74',
      targetWeight: '72',
      country: 'United Kingdom',
      units: 'metric',
      experienceLevel: 'Beginner',
      activityLevel: 'Sedentary',
      gymAccess: 'Home workout',
      availableEquipment: ['Bodyweight only', 'Resistance bands'],
      weeklySessionTarget: 3,
      sessionDurationMin: 45,
      primaryGoal: 'Body Recomposition',
      targetPace: 'Conservative',
      dietaryPreference: 'Vegetarian',
      allergies: ['Soy'],
      mealsPerDay: 3,
      preferredFoods: 'Paneer, lentils, oats, Greek yogurt',
      foodsToAvoid: 'Tofu',
      nutritionBudget: 'Budget-friendly',
    },
  },
];
