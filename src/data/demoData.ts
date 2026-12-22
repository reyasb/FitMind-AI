import {
  AppNotification,
  AssistantConversation,
  OnboardingDraft,
  UserProfile,
  WorkoutPlannerConfig,
} from '../types/fitness';
import {
  EXPANDED_FOOD_CATALOG,
  FULL_EXERCISE_LIBRARY,
  generatePersonalizedWeekPlan,
} from '../lib/fitnessEngine';

export const ASSET_PATHS = {
  heroAthlete: '/src/assets/images/hero_athlete_neon_motion_1797326410869.jpg',
  avatarMain: '/src/assets/images/athlete_avatar_main_1797253066234.jpg',
  strengthGym: '/src/assets/images/workout_strength_gym_1797253066241.jpg',
};

export const EXERCISE_LIBRARY = FULL_EXERCISE_LIBRARY;
export const DEMO_FOOD_CATALOG = EXPANDED_FOOD_CATALOG;
export const generateDemoWeekPlan = generatePersonalizedWeekPlan;

export function createEmptyOnboardingDraft(name = ''): OnboardingDraft {
  const targetDate = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  return {
    step: 0,
    fullName: name,
    age: '',
    gender: '',
    heightCm: '',
    heightFt: '5',
    heightIn: '9',
    currentWeight: '',
    targetWeight: '',
    country: '',
    units: 'metric',
    experienceLevel: 'Beginner',
    activityLevel: 'Moderately active',
    gymAccess: 'Commercial gym',
    availableEquipment: ['Full gym equipment'],
    customEquipment: '',
    weeklySessionTarget: 4,
    sessionDurationMin: 60,
    primaryGoal: '',
    targetPace: 'Steady',
    targetDate,
    dietaryPreference: 'Non-vegetarian',
    allergies: [],
    foodRestrictions: '',
    mealsPerDay: 4,
    preferredFoods: '',
    foodsToAvoid: '',
    nutritionBudget: '',
  };
}

export function createDefaultBlankProfile(
  fullName = 'FitMind Athlete',
  email = '',
  avatarUrl = ''
): UserProfile {
  const parts = fullName.trim().split(/\s+/);
  const firstName = parts[0] || 'Athlete';
  const lastName = parts.slice(1).join(' ');
  const targetDate = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  return {
    fullName: fullName.trim() || 'FitMind Athlete',
    firstName,
    lastName,
    email,
    roleLabel: 'Personal Athlete',
    avatarUrl: avatarUrl || ASSET_PATHS.avatarMain,
    country: '',
    age: 0,
    gender: '',
    heightCm: 0,
    currentWeightKg: 0,
    targetWeightKg: 0,
    startWeightKg: 0,
    targetDate,
    targetPace: 'Steady',
    experienceLevel: 'Beginner',
    activityLevel: 'Moderately active',
    gymAccess: 'Commercial gym',
    availableEquipment: ['Full gym equipment'],
    primaryGoal: 'General Fitness',
    weeklySessionTarget: 4,
    sessionDurationMin: 45,
    preferredTrainingStyle: 'Balanced Strength & Conditioning',
    dietaryPreference: 'Non-vegetarian',
    allergies: [],
    foodRestrictions: [],
    mealsPerDay: 4,
    preferredFoods: [],
    foodsToAvoid: [],
    nutritionBudget: '',
    units: 'metric',
    dailyCalorieTarget: 0,
    dailyProteinTargetG: 0,
    dailyCarbTargetG: 0,
    dailyFatTargetG: 0,
    activeBlock: 'Onboarding Pending',
  };
}

export const DEFAULT_PLANNER_CONFIG: WorkoutPlannerConfig = {
  goal: 'General Fitness',
  experience: 'Beginner',
  daysPerWeek: 4,
  sessionDurationMin: 45,
  location: 'Gym',
  equipment: ['Full gym equipment'],
  preferredMuscles: ['Chest', 'Back', 'Quads', 'Shoulders'],
  split: 'Upper/Lower',
};

export function createInitialConversation(profile: UserProfile): AssistantConversation[] {
  const goalLine = `Active goal: ${profile.primaryGoal} (${profile.experienceLevel} · ${profile.weeklySessionTarget} days/wk)`;
  const equipmentLine = `Training access: ${profile.gymAccess} (${profile.availableEquipment.join(', ') || 'Bodyweight'})`;
  const dietLine = `Nutrition preference: ${profile.dietaryPreference}${
    profile.allergies.length ? ` · Excluding ${profile.allergies.join(', ')}` : ''
  }`;

  const nowIso = new Date().toISOString();

  return [
    {
      id: `conv_welcome_${Date.now().toString(36)}`,
      title: `${profile.primaryGoal} Coaching`,
      updatedAt: 'Today',
      updatedAtIso: nowIso,
      createdAt: nowIso,
      messageCount: 1,
      messages: [
        {
          id: 'msg-welcome',
          sender: 'assistant',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          createdAtIso: nowIso,
          content: `Welcome, ${profile.firstName}! Ask me anything about muscle growth, progressive overload, nutrition, recovery, your logged meals today, or your recent workouts. Every answer retrieves verified guidelines from FitMind's curated fitness knowledge base and securely reads your authenticated FitMind records.`,
          highlights: [goalLine, equipmentLine, dietLine],
        },
      ],
    },
  ];
}

export function createStarterNotifications(
  onboardingCompleted: boolean,
  profile: UserProfile
): AppNotification[] {
  if (!onboardingCompleted) {
    return [
      {
        id: 'not-onboard',
        title: 'Complete your fitness profile',
        detail: 'Finish the 5-step onboarding wizard to unlock all 9 personalized modules.',
        time: 'Now',
        read: false,
        targetModule: 'dashboard',
      },
    ];
  }
  return [
    {
      id: 'not-ready',
      title: `${profile.primaryGoal} plan ready`,
      detail: `Your ${profile.weeklySessionTarget}-day schedule and nutrition guidelines are personalized.`,
      time: 'Today',
      read: false,
      targetModule: 'workout-planner',
    },
  ];
}
