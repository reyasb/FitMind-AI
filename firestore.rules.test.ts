/**
 * FitMind AI — Firestore Security Rules Specification & Attack Test Matrix
 * Synced with firebase-blueprint.json and firestore.rules (Phase 1).
 *
 * Covers:
 * - Unauthenticated access denial
 * - Unverified email access denial
 * - Cross-user read/write isolation (User A vs User B)
 * - Schema enforcement for native maps/lists (users, workouts, nutritionLogs,
 *   weightHistory, measurements, healthLogs, habits)
 * - Privilege escalation / field injection prevention
 * - Timestamp forgery & immutable field protection
 */

export interface SecurityTestCase {
  id: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actor: 'anonymous' | 'unverifiedUserA' | 'verifiedUserA' | 'verifiedUserB';
  targetUserId: 'userA' | 'userB';
  expected: 'ALLOW' | 'DENY';
  reason: string;
  samplePayload?: Record<string, unknown>;
}

export const FITMIND_SECURITY_TEST_MATRIX: SecurityTestCase[] = [
  {
    id: 'anon-read-user',
    collection: '/users/userA',
    operation: 'get',
    actor: 'anonymous',
    targetUserId: 'userA',
    expected: 'DENY',
    reason: 'Unauthenticated clients cannot read any user document.',
  },
  {
    id: 'unverified-create-user',
    collection: '/users/userA',
    operation: 'create',
    actor: 'unverifiedUserA',
    targetUserId: 'userA',
    expected: 'DENY',
    reason: 'Email must be verified (request.auth.token.email_verified == true) before writing to Firestore.',
  },
  {
    id: 'user-list-denied',
    collection: '/users',
    operation: 'list',
    actor: 'verifiedUserA',
    targetUserId: 'userA',
    expected: 'DENY',
    reason: 'Listing /users is permanently forbidden to prevent account enumeration.',
  },
  {
    id: 'owner-create-user-valid',
    collection: '/users/userA',
    operation: 'create',
    actor: 'verifiedUserA',
    targetUserId: 'userA',
    expected: 'ALLOW',
    reason: 'Verified owner can create their own user profile with valid native maps and server timestamps.',
    samplePayload: {
      uid: 'userA',
      email: 'alice@example.com',
      profile: {
        fullName: 'Alice Runner',
        firstName: 'Alice',
        lastName: 'Runner',
        email: 'alice@example.com',
        roleLabel: 'Athlete',
        avatarUrl: '',
        country: 'USA',
        age: 28,
        gender: 'Female',
        heightCm: 168,
        currentWeightKg: 62,
        targetWeightKg: 60,
        startWeightKg: 62,
        targetDate: '2026-09-01',
        targetPace: 'Steady',
        units: 'metric',
        activeBlock: 'General Fitness',
      },
      fitnessProfile: {
        experienceLevel: 'Intermediate',
        activityLevel: 'Moderately active',
        gymAccess: 'Commercial gym',
        availableEquipment: ['Dumbbells', 'Barbell'],
        weeklySessionTarget: 4,
        sessionDurationMin: 45,
        preferredTrainingStyle: 'General Fitness',
        dietaryPreference: 'Non-vegetarian',
        allergies: [],
        foodRestrictions: [],
        mealsPerDay: 3,
        preferredFoods: [],
        foodsToAvoid: [],
        nutritionBudget: 'Balanced',
        dailyCalorieTarget: 2100,
        dailyProteinTargetG: 130,
        dailyCarbTargetG: 220,
        dailyFatTargetG: 65,
      },
      fitnessGoal: '',
      onboardingCompleted: false,
      onboardingStep: 0,
      createdAt: '<serverTimestamp>',
      updatedAt: '<serverTimestamp>',
    },
  },
  {
    id: 'cross-user-read-user',
    collection: '/users/userA',
    operation: 'get',
    actor: 'verifiedUserB',
    targetUserId: 'userA',
    expected: 'DENY',
    reason: 'User B cannot read User A profile document.',
  },
  {
    id: 'privilege-escalation-injected-role',
    collection: '/users/userA',
    operation: 'update',
    actor: 'verifiedUserA',
    targetUserId: 'userA',
    expected: 'DENY',
    reason: 'Extra field "role: admin" is rejected by strict keys().hasOnly() whitelist.',
    samplePayload: { role: 'admin', updatedAt: '<serverTimestamp>' },
  },
  {
    id: 'cross-user-read-workouts',
    collection: '/users/userA/workouts/wh-1',
    operation: 'get',
    actor: 'verifiedUserB',
    targetUserId: 'userA',
    expected: 'DENY',
    reason: 'User B cannot read User A workouts.',
  },
  {
    id: 'owner-create-workout-spoofed-uid',
    collection: '/users/userA/workouts/wh-1',
    operation: 'create',
    actor: 'verifiedUserA',
    targetUserId: 'userA',
    expected: 'DENY',
    reason: 'Workout document with mismatched userId ("userB") is rejected.',
    samplePayload: { id: 'wh-1', userId: 'userB' },
  },
  {
    id: 'owner-create-workout-malformed-array',
    collection: '/users/userA/workouts/wh-2',
    operation: 'create',
    actor: 'verifiedUserA',
    targetUserId: 'userA',
    expected: 'DENY',
    reason: 'Non-string element in muscleGroups array is rejected.',
    samplePayload: { muscleGroups: [12345] },
  },
  {
    id: 'owner-create-nutrition-invalid-slot',
    collection: '/users/userA/nutritionLogs/food-1',
    operation: 'create',
    actor: 'verifiedUserA',
    targetUserId: 'userA',
    expected: 'DENY',
    reason: 'Slot outside Breakfast/Lunch/Dinner/Snacks is rejected.',
    samplePayload: { slot: 'MidnightFeast' },
  },
  {
    id: 'cross-user-delete-nutrition',
    collection: '/users/userA/nutritionLogs/food-1',
    operation: 'delete',
    actor: 'verifiedUserB',
    targetUserId: 'userA',
    expected: 'DENY',
    reason: 'User B cannot delete User A nutrition logs.',
  },
  {
    id: 'owner-create-health-oversized-water',
    collection: '/users/userA/healthLogs/current',
    operation: 'create',
    actor: 'verifiedUserA',
    targetUserId: 'userA',
    expected: 'DENY',
    reason: 'waterEntries array exceeding 40 items is rejected to prevent unbounded document bloat.',
  },
  {
    id: 'owner-update-habit-invalid-week-history',
    collection: '/users/userA/habits/hab-1',
    operation: 'update',
    actor: 'verifiedUserA',
    targetUserId: 'userA',
    expected: 'DENY',
    reason: 'weekHistory must be an array of exactly 7 booleans.',
    samplePayload: { weekHistory: [true, false] },
  },
];
