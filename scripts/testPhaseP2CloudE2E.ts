/**
 * FitMind AI — Phase P2 Firebase Cloud End-to-End Verification Suite (Spark Plan — Firestore & Auth Only)
 *
 * IMPORTANT:
 * This suite performs REAL reads, writes, real-time sync, and cross-user permission-denied
 * verification against Cloud Firestore (zero Firebase Storage dependency).
 *
 * It NEVER fakes or mocks a passing cloud check. If verified test user credentials
 * are not supplied via environment variables, it exits honestly with status code 2
 * ("NOT EXECUTED — CLOUD CREDENTIALS REQUIRED").
 *
 * Required environment variables for live Cloud verification:
 *   FITMIND_CLOUD_TEST_EMAIL          — Verified User A email (already verified in Firebase Auth)
 *   FITMIND_CLOUD_TEST_PASSWORD       — Verified User A password
 *
 * Optional (required for Test #7 Cross-User Access Rejection):
 *   FITMIND_CLOUD_TEST_USERB_EMAIL    — Verified User B email (distinct account)
 *   FITMIND_CLOUD_TEST_USERB_PASSWORD — Verified User B password
 *
 * Optional Emulator mode (if running against local Firebase Emulators):
 *   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
 *   FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
 *
 * Usage (Windows PowerShell):
 *   $env:FITMIND_CLOUD_TEST_EMAIL="usera@example.com"
 *   $env:FITMIND_CLOUD_TEST_PASSWORD="..."
 *   $env:FITMIND_CLOUD_TEST_USERB_EMAIL="userb@example.com"
 *   $env:FITMIND_CLOUD_TEST_USERB_PASSWORD="..."
 *   npx tsx scripts/testPhaseP2CloudE2E.ts
 */

import assert from 'node:assert/strict';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
} from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';

import { FITMIND_FIREBASE_CONFIG } from '../src/lib/firebaseConfig';

const firebaseConfig = FITMIND_FIREBASE_CONFIG;

interface ClientBundle {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

function createFirebaseClient(name: string): ClientBundle {
  const app = initializeApp(firebaseConfig, name);
  const auth = getAuth(app);
  const db = getFirestore(app);

  if (process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, {
      disableWarnings: true,
    });
  }
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    const [host, portStr] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
    connectFirestoreEmulator(db, host, Number(portStr || 8080));
  }

  return { app, auth, db };
}

function isPermissionDeniedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = String((err as { code?: unknown }).code ?? '');
  const message = String((err as { message?: unknown }).message ?? '');
  return (
    code.includes('permission-denied') ||
    /permission[-_\s]?denied|unauthorized|missing or insufficient permissions/i.test(message)
  );
}

async function runCloudE2E() {
  const userAEmail = process.env.FITMIND_CLOUD_TEST_EMAIL?.trim();
  const userAPassword = process.env.FITMIND_CLOUD_TEST_PASSWORD?.trim();
  const userBEmail = process.env.FITMIND_CLOUD_TEST_USERB_EMAIL?.trim();
  const userBPassword = process.env.FITMIND_CLOUD_TEST_USERB_PASSWORD?.trim();

  const isEmulatorMode = Boolean(
    process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST
  );

  console.log('\n=======================================================================');
  console.log(' FitMind AI — Phase P2 Firebase Cloud E2E Suite (Spark Firestore Only)');
  console.log('=======================================================================');
  console.log(`Target Mode      : ${isEmulatorMode ? 'FIREBASE LOCAL EMULATORS' : 'LIVE FIREBASE CLOUD'}`);
  console.log(`Project ID       : ${firebaseConfig.projectId}`);
  console.log('Firestore DB ID  : (default)');
  console.log('-----------------------------------------------------------------------\n');

  if (!userAEmail || !userAPassword) {
    console.log('STATUS: NOT EXECUTED (CLOUD CREDENTIALS REQUIRED)');
    console.log('');
    console.log('Live Firebase Cloud tests were NOT run because test account credentials');
    console.log('are not present in this environment. Set these env vars and re-run:');
    console.log('  - FITMIND_CLOUD_TEST_EMAIL (email-verified Firebase Auth user)');
    console.log('  - FITMIND_CLOUD_TEST_PASSWORD');
    console.log('  - FITMIND_CLOUD_TEST_USERB_EMAIL (second verified user for Test #7)');
    console.log('  - FITMIND_CLOUD_TEST_USERB_PASSWORD');
    console.log('');
    console.log('Do NOT treat this output as a passing cloud verification.');
    process.exit(2);
  }

  const runId = `p2e2e_${Date.now()}`;
  const deviceA = createFirebaseClient(`fitmind_device_a_${runId}`);
  const deviceB = createFirebaseClient(`fitmind_device_b_${runId}`);
  const userBRef: { current: ClientBundle | null } = { current: null };

  const cleanupFns: Array<() => Promise<void>> = [];
  let passed = 0;
  let failed = 0;
  let skipped = 0;

  async function runCase(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      console.log(`PASS  ${name}`);
      passed += 1;
    } catch (err) {
      console.error(`FAIL  ${name}`);
      console.error('     ', err instanceof Error ? err.message : err);
      failed += 1;
    }
  }

  try {
    const credA = await signInWithEmailAndPassword(deviceA.auth, userAEmail, userAPassword);
    assert.ok(credA.user.emailVerified, 'User A must have emailVerified == true to pass Firestore rules');
    const uidA = credA.user.uid;
    console.log(`Authenticated User A (Device A): ${uidA} (emailVerified=${credA.user.emailVerified})`);

    const credADeviceB = await signInWithEmailAndPassword(deviceB.auth, userAEmail, userAPassword);
    assert.equal(credADeviceB.user.uid, uidA);
    console.log(`Authenticated User A (Device B): ${credADeviceB.user.uid}\n`);

    const recipeId = `${runId}_recipe`;
    let sharedRecipeDocRefPath = '';

    // -------------------------------------------------------------------------
    // 1. Recipe CRUD (Text-Only Firestore Document — Zero Storage Dependency)
    // -------------------------------------------------------------------------
    await runCase('1. Recipe CRUD in Firestore (text-only, zero Storage dependency)', async () => {
      const recipeDocRef = doc(deviceA.db, 'users', uidA, 'recipes', recipeId);
      sharedRecipeDocRefPath = recipeDocRef.path;

      await setDoc(recipeDocRef, {
        id: recipeId,
        userId: uidA,
        recipeName: 'Cloud E2E Paneer Scramble',
        description: 'High-protein verification recipe',
        foodCategory: 'breakfast',
        ingredients: [
          {
            foodId: 'paneer_raw',
            foodName: 'Paneer',
            quantity: 100,
            unit: 'g',
            grams: 100,
            calories: 265,
            proteinG: 18.3,
            carbsG: 1.2,
            fatG: 20.8,
            fiberG: 0,
          },
        ],
        totalWeightGrams: 100,
        totalCalories: 265,
        totalProtein: 18.3,
        totalCarbohydrates: 1.2,
        totalFat: 20.8,
        totalFiber: 0,
        servingCount: 1,
        perServingNutrition: {
          weightGrams: 100,
          calories: 265,
          proteinG: 18.3,
          carbsG: 1.2,
          fatG: 20.8,
          fiberG: 0,
        },
        preparationMethod: 'Crumble and sauté lightly with turmeric.',
        imageUrl: '',
        isFavorite: false,
        provenanceSummary: 'Verified',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      cleanupFns.push(async () => {
        await deleteDoc(recipeDocRef).catch(() => {});
      });

      const snap = await getDoc(recipeDocRef);
      assert.ok(snap.exists(), 'Created recipe must exist in Firestore');
      assert.equal(snap.data()?.recipeName, 'Cloud E2E Paneer Scramble');
      assert.equal(snap.data()?.imageUrl, '');

      await updateDoc(recipeDocRef, {
        isFavorite: true,
        recipeName: 'Cloud E2E Paneer Scramble (Updated)',
        updatedAt: serverTimestamp(),
      });

      const updatedSnap = await getDoc(recipeDocRef);
      assert.equal(updatedSnap.data()?.isFavorite, true);
      assert.equal(updatedSnap.data()?.recipeName, 'Cloud E2E Paneer Scramble (Updated)');
    });

    // -------------------------------------------------------------------------
    // 2. Assistant Conversation Synchronization
    // -------------------------------------------------------------------------
    await runCase('2. Assistant conversation CRUD & real-time sync', async () => {
      const convId = `${runId}_conv`;
      const convRef = doc(deviceA.db, 'users', uidA, 'assistantConversations', convId);

      await setDoc(convRef, {
        id: convId,
        userId: uidA,
        title: 'Cloud E2E Coaching Thread',
        messages: [
          {
            id: 'msg_1',
            sender: 'user',
            content: 'How much protein should I eat today?',
            timestamp: new Date().toISOString(),
          },
          {
            id: 'msg_2',
            sender: 'assistant',
            content: 'Aim for 130g protein split across 3-4 meals.',
            timestamp: new Date().toISOString(),
            sources: [{ docId: 'protein_hypertrophy', title: 'Protein Targets' }],
          },
        ],
        messageCount: 2,
        lastQuestionPreview: 'How much protein should I eat today?',
        lastAnswerPreview: 'Aim for 130g protein split across 3-4 meals.',
        sourceIds: ['protein_hypertrophy'],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      cleanupFns.push(async () => {
        await deleteDoc(convRef).catch(() => {});
      });

      const readBack = await getDoc(convRef);
      assert.ok(readBack.exists());
      assert.equal(readBack.data()?.messageCount, 2);

      await updateDoc(convRef, {
        title: 'Cloud E2E Coaching Thread (Synced)',
        messageCount: 3,
        updatedAt: serverTimestamp(),
      });

      const afterUpdate = await getDoc(convRef);
      assert.equal(afterUpdate.data()?.title, 'Cloud E2E Coaching Thread (Synced)');

      await deleteDoc(convRef);
      const afterDelete = await getDoc(convRef);
      assert.equal(afterDelete.exists(), false, 'Deleted conversation must not exist');
    });

    // -------------------------------------------------------------------------
    // 3. Detailed Workout Persistence
    // -------------------------------------------------------------------------
    await runCase('3. Detailed workout persistence (exercises, sets, notes, update)', async () => {
      const workoutId = `${runId}_workout`;
      const workoutRef = doc(deviceA.db, 'users', uidA, 'workouts', workoutId);

      await setDoc(workoutRef, {
        id: workoutId,
        userId: uidA,
        date: '2026-12-15',
        dayShort: 'Tue',
        title: 'Upper Body Push Cloud Test',
        muscleGroups: ['Chest', 'Shoulders', 'Triceps'],
        durationMin: 48,
        calories: 320,
        totalVolumeKg: 4200,
        completedSets: 12,
        totalExercises: 2,
        personalRecords: ['Incline Dumbbell Press 24kg x 10'],
        exercises: [
          {
            id: 'ex_1',
            name: 'Incline Dumbbell Press',
            muscleGroup: 'Chest',
            sets: [
              { id: 's1', weightKg: 24, reps: 10, completed: true },
              { id: 's2', weightKg: 24, reps: 10, completed: true },
            ],
          },
        ],
        notes: 'Controlled eccentric tempo.',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      cleanupFns.push(async () => {
        await deleteDoc(workoutRef).catch(() => {});
      });

      const snap = await getDoc(workoutRef);
      assert.ok(snap.exists());
      assert.equal(snap.data()?.totalVolumeKg, 4200);
      assert.equal(snap.data()?.exercises?.length, 1);

      await updateDoc(workoutRef, {
        totalVolumeKg: 4680,
        completedSets: 14,
        notes: 'Added 2 drop sets at finish.',
        updatedAt: serverTimestamp(),
      });

      const updatedSnap = await getDoc(workoutRef);
      assert.equal(updatedSnap.data()?.totalVolumeKg, 4680);
      assert.equal(updatedSnap.data()?.notes, 'Added 2 drop sets at finish.');

      await deleteDoc(workoutRef);
    });

    // -------------------------------------------------------------------------
    // 4. Nutrition Fiber & Provenance Persistence
    // -------------------------------------------------------------------------
    await runCase('4. Nutrition fiber and provenance field persistence', async () => {
      const logId = `${runId}_nutr`;
      const nutrRef = doc(deviceA.db, 'users', uidA, 'nutritionLogs', logId);

      await setDoc(nutrRef, {
        id: logId,
        userId: uidA,
        date: '2026-12-15',
        slot: 'Breakfast',
        name: 'Adai Dosa with Sambar',
        category: 'Indian Vegetarian',
        servingSize: '2 adais (220g)',
        quantity: 2,
        calories: 390,
        proteinG: 18.4,
        carbsG: 56.2,
        fatG: 9.1,
        fiberG: 10.6,
        servingUnit: 'piece',
        servingWeightGrams: 110,
        sourceName: 'ICMR-NIN IFCT 2017',
        sourceReference: 'IFCT-2017-ADAI',
        dataType: 'verified_composition',
        confidence: 'HIGH',
        loggedAt: new Date().toISOString(),
        time: '08:30 AM',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      cleanupFns.push(async () => {
        await deleteDoc(nutrRef).catch(() => {});
      });

      const snap = await getDoc(nutrRef);
      assert.ok(snap.exists());
      const data = snap.data();
      assert.equal(data?.fiberG, 10.6);
      assert.equal(data?.servingUnit, 'piece');
      assert.equal(data?.servingWeightGrams, 110);
      assert.equal(data?.sourceName, 'ICMR-NIN IFCT 2017');
      assert.equal(data?.dataType, 'verified_composition');
      assert.equal(data?.confidence, 'HIGH');

      await updateDoc(nutrRef, {
        quantity: 3,
        calories: 585,
        fiberG: 15.9,
        updatedAt: serverTimestamp(),
      });

      const updatedSnap = await getDoc(nutrRef);
      assert.equal(updatedSnap.data()?.fiberG, 15.9);

      await deleteDoc(nutrRef);
    });

    // -------------------------------------------------------------------------
    // 5. Date-Based Health History
    // -------------------------------------------------------------------------
    await runCase('5. Date-based health history isolation (multi-day docs)', async () => {
      const day1 = '2099-01-10';
      const day2 = '2099-01-11';
      const ref1 = doc(deviceA.db, 'users', uidA, 'healthLogs', day1);
      const ref2 = doc(deviceA.db, 'users', uidA, 'healthLogs', day2);

      const basePayload = {
        userId: uidA,
        waterGoalMl: 3000,
        sleepGoalHours: 8,
        stepGoal: 9000,
        waterEntries: [{ id: 'w1', amountMl: 500, time: '08:00' }],
        sleepEntries: [{ id: 'sl1', date: day1, hours: 7.5, quality: 'Good' }],
        weeklySteps: [{ day: 'Mon', steps: 8200 }],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(ref1, {
        ...basePayload,
        id: day1,
        date: day1,
        stepsToday: 7400,
        recoveryScore: 82,
        recoveryNote: 'Well rested',
        habitCompletions: { h_water: true },
      });
      await setDoc(ref2, {
        ...basePayload,
        id: day2,
        date: day2,
        stepsToday: 9650,
        recoveryScore: 91,
        recoveryNote: 'Peak readiness',
        habitCompletions: { h_water: true, h_steps: true },
      });
      cleanupFns.push(async () => {
        await deleteDoc(ref1).catch(() => {});
        await deleteDoc(ref2).catch(() => {});
      });

      const [snap1, snap2] = await Promise.all([getDoc(ref1), getDoc(ref2)]);
      assert.equal(snap1.data()?.stepsToday, 7400);
      assert.equal(snap1.data()?.recoveryScore, 82);
      assert.equal(snap2.data()?.stepsToday, 9650);
      assert.equal(snap2.data()?.recoveryScore, 91);

      await Promise.all([deleteDoc(ref1), deleteDoc(ref2)]);
    });

    // -------------------------------------------------------------------------
    // 6. Cross-Device Synchronization (Device A -> Device B live snapshot)
    // -------------------------------------------------------------------------
    await runCase('6. Cross-device synchronization (Device A write -> Device B onSnapshot)', async () => {
      const syncConvId = `${runId}_sync`;
      const refA = doc(deviceA.db, 'users', uidA, 'assistantConversations', syncConvId);
      const refB = doc(deviceB.db, 'users', uidA, 'assistantConversations', syncConvId);

      const syncedTitle = `Cross-Device Synced ${runId}`;

      const receivedOnDeviceB = new Promise<string>((resolve, reject) => {
        const timeout = setTimeout(() => {
          unsub();
          reject(new Error('Timed out waiting 10s for Device B onSnapshot sync'));
        }, 10_000);

        const unsub = onSnapshot(
          refB,
          (snap) => {
            if (snap.exists() && snap.data()?.title === syncedTitle) {
              clearTimeout(timeout);
              unsub();
              resolve(String(snap.data()?.title));
            }
          },
          (err) => {
            clearTimeout(timeout);
            unsub();
            reject(err);
          }
        );
      });

      await setDoc(refA, {
        id: syncConvId,
        userId: uidA,
        title: syncedTitle,
        messages: [],
        messageCount: 0,
        lastQuestionPreview: '',
        lastAnswerPreview: '',
        sourceIds: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      cleanupFns.push(async () => {
        await deleteDoc(refA).catch(() => {});
      });

      const observedTitle = await receivedOnDeviceB;
      assert.equal(observedTitle, syncedTitle);
      await deleteDoc(refA);
    });

    // -------------------------------------------------------------------------
    // 7. Cross-User Access Rejection (User B -> User A Firestore)
    // -------------------------------------------------------------------------
    if (!userBEmail || !userBPassword) {
      console.log(
        'SKIP  7. Cross-user access rejection (set FITMIND_CLOUD_TEST_USERB_EMAIL & FITMIND_CLOUD_TEST_USERB_PASSWORD to execute)'
      );
      skipped += 1;
    } else {
      await runCase('7. Cross-user access rejection (Firestore permission-denied)', async () => {
        const userBClient = createFirebaseClient(`fitmind_user_b_${runId}`);
        userBRef.current = userBClient;
        const credB = await signInWithEmailAndPassword(userBClient.auth, userBEmail, userBPassword);
        assert.ok(credB.user.emailVerified, 'User B must be emailVerified to test authenticated cross-user isolation');
        assert.notEqual(credB.user.uid, uidA, 'User B must be a distinct Firebase user from User A');

        // 7a. User B cannot get User A's recipe doc
        assert.ok(sharedRecipeDocRefPath, 'User A recipe must exist for cross-user read test');
        let getDenied = false;
        try {
          await getDoc(doc(userBClient.db, sharedRecipeDocRefPath));
        } catch (err) {
          getDenied = isPermissionDeniedError(err);
        }
        assert.ok(getDenied, 'User B must be denied Firestore get on User A recipe');

        // 7b. User B cannot list User A's recipes collection
        let listDenied = false;
        try {
          await getDocs(collection(userBClient.db, 'users', uidA, 'recipes'));
        } catch (err) {
          listDenied = isPermissionDeniedError(err);
        }
        assert.ok(listDenied, 'User B must be denied Firestore list on User A recipes');

        // 7c. User B cannot write into User A's workouts collection
        let writeDenied = false;
        try {
          await setDoc(doc(userBClient.db, 'users', uidA, 'workouts', `${runId}_hijack`), {
            id: `${runId}_hijack`,
            userId: uidA,
            date: '2026-12-15',
            dayShort: 'Tue',
            title: 'Unauthorized Write',
            muscleGroups: ['Chest'],
            durationMin: 30,
            calories: 200,
            totalVolumeKg: 1000,
            completedSets: 6,
            totalExercises: 1,
            personalRecords: [],
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          writeDenied = isPermissionDeniedError(err);
        }
        assert.ok(writeDenied, 'User B must be denied Firestore write on User A workouts');
      });
    }
  } finally {
    for (const fn of cleanupFns.reverse()) {
      await fn().catch(() => {});
    }
    await signOut(deviceA.auth).catch(() => {});
    await signOut(deviceB.auth).catch(() => {});
    if (userBRef.current) {
      await signOut(userBRef.current.auth).catch(() => {});
      await deleteApp(userBRef.current.app).catch(() => {});
    }
    await deleteApp(deviceA.app).catch(() => {});
    await deleteApp(deviceB.app).catch(() => {});
  }

  console.log(`\n=== Phase P2 Cloud E2E Summary: ${passed} passed, ${failed} failed, ${skipped} skipped ===\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

runCloudE2E().catch((err) => {
  console.error('Phase P2 Cloud E2E runner error:', err);
  process.exit(1);
});
