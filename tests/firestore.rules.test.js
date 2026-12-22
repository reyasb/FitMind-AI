import { readFileSync } from 'node:fs';
import { before, after, beforeEach, test } from 'node:test';

import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} from '@firebase/rules-unit-testing';

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp
} from 'firebase/firestore';

let testEnv;

before(async () => {
  const rules = readFileSync('firestore.rules', 'utf8');

  testEnv = await initializeTestEnvironment({
    projectId: 'fitmind-ai-web',
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules
    }
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

test('Firestore security rules', async (t) => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();

  const unverifiedUser = testEnv
    .authenticatedContext('userA', {
      email_verified: false
    })
    .firestore();

  const userA = testEnv.authenticatedContext('userA', {
    email_verified: true
  }).firestore();

  const userB = testEnv.authenticatedContext('userB', {
    email_verified: true
  }).firestore();

  const validRecipeIngredient = {
    id: 'ingredient001',
    query: 'rolled oats',
    foodId: 'food001',
    foodName: 'Rolled Oats',
    quantity: 50,
    servingUnit: 'g',
    portionSize: 'medium',
    preparationStyle: 'standard',
    consumedWeightGrams: 50,
    weightResolutionNote: '',
    calories: 190,
    proteinG: 6,
    carbsG: 33,
    fatG: 3,
    fiberG: 5,
    sourceName: 'USDA',
    sourceReference: '',
    dataType: 'verified_composition',
    confidence: 'HIGH',
    assumptions: [],
    status: 'matched'
  };

  function createRecipeData(id, userId = 'userA', ingredients = []) {
    return {
      id,
      userId,
      recipeName: 'Protein Oats',
      description: 'High-protein breakfast bowl',
      foodCategory: 'Indian Meals',
      ingredients,
      totalWeightGrams: 100,
      totalCalories: 400,
      totalProtein: 25,
      totalCarbohydrates: 50,
      totalFat: 10,
      totalFiber: 5,
      servingCount: 1,
      perServingNutrition: {
        weightGrams: 100,
        calories: 400,
        proteinG: 25,
        carbsG: 50,
        fatG: 10,
        fiberG: 5
      },
      preparationMethod: 'Mix and cook',
      imageUrl: '',
      isFavorite: false,
      provenanceSummary: 'verified_records',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
  }

  function createConversationData(id, userId = 'userA', messages = []) {
    return {
      id,
      userId,
      title: 'Fitness Coaching Chat',
      messages,
      messageCount: messages.length,
      lastQuestionPreview: '',
      lastAnswerPreview: '',
      sourceIds: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
  }

  async function seedAdminDoc(path, data) {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), path), data);
    });
  }

  // =========================================================================
  // RECIPE TESTS (Backend-only create/update, owner-only read/delete)
  // =========================================================================

  await t.test('Owner can read and list their own recipes written by backend', async () => {
    const now = Timestamp.now();
    await seedAdminDoc('users/userA/recipes/recipe001', {
      ...createRecipeData('recipe001', 'userA', [validRecipeIngredient]),
      createdAt: now,
      updatedAt: now
    });

    await assertSucceeds(getDoc(doc(userA, 'users/userA/recipes/recipe001')));
    await assertSucceeds(getDocs(collection(userA, 'users/userA/recipes')));
  });

  await t.test('Owner cannot create a recipe directly from client', async () => {
    await assertFails(
      setDoc(doc(userA, 'users/userA/recipes/recipe001'), createRecipeData('recipe001'))
    );
  });

  await t.test('Owner cannot create recipe with valid ingredient directly from client', async () => {
    await assertFails(
      setDoc(
        doc(userA, 'users/userA/recipes/recipe002'),
        createRecipeData('recipe002', 'userA', [validRecipeIngredient])
      )
    );
  });

  await t.test('Owner cannot update a recipe directly from client', async () => {
    const now = Timestamp.now();
    await seedAdminDoc('users/userA/recipes/recipe001', {
      ...createRecipeData('recipe001'),
      createdAt: now,
      updatedAt: now
    });

    await assertFails(
      updateDoc(doc(userA, 'users/userA/recipes/recipe001'), {
        recipeName: 'Updated Protein Oats',
        updatedAt: serverTimestamp()
      })
    );
  });

  await t.test('Owner cannot create recipe with invalid ingredient number', async () => {
    await assertFails(
      setDoc(
        doc(userA, 'users/userA/recipes/recipe003'),
        createRecipeData('recipe003', 'userA', [
          {
            ...validRecipeIngredient,
            calories: '190'
          }
        ])
      )
    );
  });

  await t.test('Owner cannot create recipe with unexpected field or oversized ingredients array', async () => {
    await assertFails(
      setDoc(doc(userA, 'users/userA/recipes/recipe004'), {
        ...createRecipeData('recipe004'),
        unexpectedField: 'not allowed'
      })
    );

    const tooManyIngredients = Array.from({ length: 31 }, (_, i) => ({
      ...validRecipeIngredient,
      id: `ing_${i}`
    }));
    await assertFails(
      setDoc(
        doc(userA, 'users/userA/recipes/recipe005'),
        createRecipeData('recipe005', 'userA', tooManyIngredients)
      )
    );
  });

  await t.test('Owner can delete their own recipe', async () => {
    const now = Timestamp.now();
    await seedAdminDoc('users/userA/recipes/recipe001', {
      ...createRecipeData('recipe001'),
      createdAt: now,
      updatedAt: now
    });

    await assertSucceeds(deleteDoc(doc(userA, 'users/userA/recipes/recipe001')));
  });

  await t.test('Owner cannot read or delete a recipe with mismatched userId field', async () => {
    const now = Timestamp.now();
    await seedAdminDoc('users/userA/recipes/mismatched001', {
      ...createRecipeData('mismatched001', 'userB'),
      createdAt: now,
      updatedAt: now
    });

    await assertFails(getDoc(doc(userA, 'users/userA/recipes/mismatched001')));
    await assertFails(deleteDoc(doc(userA, 'users/userA/recipes/mismatched001')));
  });

  await t.test('Another user cannot read, list, create, update, or delete User A recipes', async () => {
    const now = Timestamp.now();
    await seedAdminDoc('users/userA/recipes/recipe001', {
      ...createRecipeData('recipe001'),
      createdAt: now,
      updatedAt: now
    });

    await assertFails(getDoc(doc(userB, 'users/userA/recipes/recipe001')));
    await assertFails(getDocs(collection(userB, 'users/userA/recipes')));
    await assertFails(
      setDoc(doc(userB, 'users/userA/recipes/unauthorized'), createRecipeData('unauthorized', 'userA'))
    );
    await assertFails(
      updateDoc(doc(userB, 'users/userA/recipes/recipe001'), {
        recipeName: 'Unauthorized Update',
        updatedAt: serverTimestamp()
      })
    );
    await assertFails(deleteDoc(doc(userB, 'users/userA/recipes/recipe001')));
  });

  await t.test('Unauthenticated and unverified users cannot access recipes', async () => {
    const now = Timestamp.now();
    await seedAdminDoc('users/userA/recipes/recipe001', {
      ...createRecipeData('recipe001'),
      createdAt: now,
      updatedAt: now
    });

    await assertFails(getDoc(doc(unauthDb, 'users/userA/recipes/recipe001')));
    await assertFails(getDocs(collection(unauthDb, 'users/userA/recipes')));
    await assertFails(
      setDoc(doc(unauthDb, 'users/userA/recipes/unauth001'), createRecipeData('unauth001'))
    );
    await assertFails(deleteDoc(doc(unauthDb, 'users/userA/recipes/recipe001')));

    await assertFails(getDoc(doc(unverifiedUser, 'users/userA/recipes/recipe001')));
    await assertFails(getDocs(collection(unverifiedUser, 'users/userA/recipes')));
    await assertFails(
      setDoc(doc(unverifiedUser, 'users/userA/recipes/unver001'), createRecipeData('unver001'))
    );
    await assertFails(deleteDoc(doc(unverifiedUser, 'users/userA/recipes/recipe001')));
  });

  // =========================================================================
  // ASSISTANT CONVERSATION TESTS (Backend-only create/update, owner read/del)
  // =========================================================================

  await t.test('Owner can read and list their own assistant conversations written by backend', async () => {
    const now = Timestamp.now();
    await seedAdminDoc('users/userA/assistantConversations/conversation001', {
      ...createConversationData('conversation001'),
      createdAt: now,
      updatedAt: now
    });

    await assertSucceeds(
      getDoc(doc(userA, 'users/userA/assistantConversations/conversation001'))
    );
    await assertSucceeds(getDocs(collection(userA, 'users/userA/assistantConversations')));
  });

  await t.test('Owner cannot create or update assistant conversations directly from client', async () => {
    await assertFails(
      setDoc(
        doc(userA, 'users/userA/assistantConversations/conversation001'),
        createConversationData('conversation001')
      )
    );

    const now = Timestamp.now();
    await seedAdminDoc('users/userA/assistantConversations/conversation001', {
      ...createConversationData('conversation001'),
      createdAt: now,
      updatedAt: now
    });

    await assertFails(
      updateDoc(doc(userA, 'users/userA/assistantConversations/conversation001'), {
        title: 'Updated Fitness Coaching Chat',
        updatedAt: serverTimestamp()
      })
    );
  });

  await t.test('Owner cannot write malformed or oversized assistant conversations directly', async () => {
    const tooManyMessages = Array.from({ length: 41 }, (_, i) => ({
      id: `msg_${i}`,
      sender: 'user',
      content: 'hello',
      timestamp: '10:00'
    }));

    await assertFails(
      setDoc(
        doc(userA, 'users/userA/assistantConversations/oversized'),
        createConversationData('oversized', 'userA', tooManyMessages)
      )
    );

    await assertFails(
      setDoc(doc(userA, 'users/userA/assistantConversations/badshape'), {
        id: 'badshape',
        userId: 'userA',
        title: 12345,
        unexpectedField: true
      })
    );
  });

  await t.test('Owner can delete their own assistant conversation', async () => {
    const now = Timestamp.now();
    await seedAdminDoc('users/userA/assistantConversations/conversation001', {
      ...createConversationData('conversation001'),
      createdAt: now,
      updatedAt: now
    });

    await assertSucceeds(
      deleteDoc(doc(userA, 'users/userA/assistantConversations/conversation001'))
    );
  });

  await t.test('Owner cannot read or delete a conversation with mismatched userId field', async () => {
    const now = Timestamp.now();
    await seedAdminDoc('users/userA/assistantConversations/mismatched001', {
      ...createConversationData('mismatched001', 'userB'),
      createdAt: now,
      updatedAt: now
    });

    await assertFails(
      getDoc(doc(userA, 'users/userA/assistantConversations/mismatched001'))
    );
    await assertFails(
      deleteDoc(doc(userA, 'users/userA/assistantConversations/mismatched001'))
    );
  });

  await t.test('Another user cannot access User A assistant conversations', async () => {
    const now = Timestamp.now();
    await seedAdminDoc('users/userA/assistantConversations/conversation001', {
      ...createConversationData('conversation001'),
      createdAt: now,
      updatedAt: now
    });

    await assertFails(
      getDoc(doc(userB, 'users/userA/assistantConversations/conversation001'))
    );
    await assertFails(getDocs(collection(userB, 'users/userA/assistantConversations')));
    await assertFails(
      setDoc(
        doc(userB, 'users/userA/assistantConversations/unauthorized'),
        createConversationData('unauthorized', 'userA')
      )
    );
    await assertFails(
      updateDoc(doc(userB, 'users/userA/assistantConversations/conversation001'), {
        title: 'Unauthorized Update',
        updatedAt: serverTimestamp()
      })
    );
    await assertFails(
      deleteDoc(doc(userB, 'users/userA/assistantConversations/conversation001'))
    );
  });

  await t.test('Unauthenticated and unverified users cannot access assistant conversations', async () => {
    const now = Timestamp.now();
    await seedAdminDoc('users/userA/assistantConversations/conversation001', {
      ...createConversationData('conversation001'),
      createdAt: now,
      updatedAt: now
    });

    await assertFails(
      getDoc(doc(unauthDb, 'users/userA/assistantConversations/conversation001'))
    );
    await assertFails(getDocs(collection(unauthDb, 'users/userA/assistantConversations')));
    await assertFails(
      deleteDoc(doc(unauthDb, 'users/userA/assistantConversations/conversation001'))
    );

    await assertFails(
      getDoc(doc(unverifiedUser, 'users/userA/assistantConversations/conversation001'))
    );
    await assertFails(getDocs(collection(unverifiedUser, 'users/userA/assistantConversations')));
    await assertFails(
      deleteDoc(doc(unverifiedUser, 'users/userA/assistantConversations/conversation001'))
    );
  });

  // =========================================================================
  // WORKOUT TESTS (Preserved existing Firestore rules behavior)
  // =========================================================================

  const workoutPath = 'users/userA/workouts/workout001';

  const validWorkout = {
    id: 'workout001',
    userId: 'userA',
    date: '2026-12-22',
    dayShort: 'Tue',
    title: 'Chest and Triceps',
    muscleGroups: ['Chest', 'Triceps'],
    durationMin: 45,
    calories: 200,
    totalVolumeKg: 1200,
    completedSets: 10,
    totalExercises: 3,
    personalRecords: [],
    createdAt: serverTimestamp()
  };

  await t.test('Owner can create, read, and delete a valid workout; direct update denied', async () => {
    await assertSucceeds(setDoc(doc(userA, workoutPath), validWorkout));
    await assertSucceeds(getDoc(doc(userA, workoutPath)));
    await assertFails(
      updateDoc(doc(userA, workoutPath), {
        title: 'Updated Chest and Triceps'
      })
    );
    await assertSucceeds(deleteDoc(doc(userA, workoutPath)));
  });

  await t.test('Another user cannot read, update, or delete User A workout', async () => {
    await assertSucceeds(setDoc(doc(userA, workoutPath), validWorkout));
    await assertFails(getDoc(doc(userB, workoutPath)));
    await assertFails(
      updateDoc(doc(userB, workoutPath), {
        title: 'Unauthorized Workout'
      })
    );
    await assertFails(deleteDoc(doc(userB, workoutPath)));
  });

  await t.test('Owner cannot create workout with spoofed userId or unexpected fields', async () => {
    await assertFails(
      setDoc(doc(userA, 'users/userA/workouts/spoofed-workout'), {
        ...validWorkout,
        id: 'spoofed-workout',
        userId: 'userB'
      })
    );
    await assertFails(
      setDoc(doc(userA, 'users/userA/workouts/extra-field-workout'), {
        ...validWorkout,
        id: 'extra-field-workout',
        unexpectedField: true
      })
    );
    await assertFails(
      setDoc(doc(userA, 'users/userA/workouts/malformed-workout'), {
        ...validWorkout,
        id: 'malformed-workout',
        muscleGroups: [12345]
      })
    );
  });

  await t.test('Unauthenticated and unverified users cannot create or read workouts', async () => {
    await assertSucceeds(setDoc(doc(userA, workoutPath), validWorkout));
    await assertFails(getDoc(doc(unauthDb, workoutPath)));
    await assertFails(getDoc(doc(unverifiedUser, workoutPath)));
    await assertFails(setDoc(doc(unverifiedUser, 'users/userA/workouts/unver'), validWorkout));
  });
});
