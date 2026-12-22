import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildUserRecipeObject,
  calculateConsumedRecipeNutrition,
  calculateRecipeNutrition,
  convertRecipeConsumptionToFoodLog,
  hydrateRecipeBlueprint,
  recalculateRecipeIngredient,
  resolveRecipeIngredient,
  STARTER_RECIPE_BLUEPRINTS,
} from '../src/lib/recipeNutritionEngine';
import { FoodLogItem } from '../src/types/fitness';
import { UserRecipe } from '../src/types/recipeLibrary';

let passed = 0;
let failed = 0;

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    failed += 1;
  }
}

// 1. Creating a custom recipe with multiple RAG-verified ingredients
runTest('1. Create custom recipe with multiple RAG KB ingredients (deterministic sum)', () => {
  const rice = resolveRecipeIngredient({ query: 'cooked white rice', quantity: 200, servingUnit: 'g' });
  const chicken = resolveRecipeIngredient({ query: 'chicken breast', quantity: 150, servingUnit: 'g' });
  const curd = resolveRecipeIngredient({ query: 'curd', quantity: 100, servingUnit: 'g' });

  assert.equal(rice.ingredient.status, 'matched');
  assert.equal(chicken.ingredient.status, 'matched');
  assert.equal(curd.ingredient.status, 'matched');
  assert.ok(rice.ingredient.calories > 0);
  assert.ok(chicken.ingredient.proteinG > 30);

  const recipe = buildUserRecipeObject({
    id: 'rec-test-1',
    userId: 'uid-alice-001',
    draft: {
      recipeName: 'High-Protein Chicken Rice Bowl',
      description: 'Post-workout homemade chicken and rice bowl with curd.',
      foodCategory: 'Indian Meals',
      servingCount: 2,
      preparationMethod: 'Grill chicken breast and serve over steamed rice with curd.',
      ingredients: [rice.ingredient, chicken.ingredient, curd.ingredient],
    },
  });

  const expectedCalories = Math.round(
    rice.ingredient.calories + chicken.ingredient.calories + curd.ingredient.calories
  );
  assert.equal(recipe.totalCalories, expectedCalories);
  assert.equal(recipe.totalWeightGrams, 450);
  assert.equal(recipe.servingCount, 2);
});

// 2. Per-serving nutrition calculation (Total / Number of servings)
runTest('2. Per-serving nutrition equals Total / servingCount accurately', () => {
  const oats = resolveRecipeIngredient({ query: 'oats', quantity: 100, servingUnit: 'g' }).ingredient;
  const milk = resolveRecipeIngredient({ query: 'milk', quantity: 500, servingUnit: 'ml' }).ingredient;
  const banana = resolveRecipeIngredient({ query: 'banana', quantity: 2, servingUnit: 'piece' }).ingredient;
  const peanutButter = resolveRecipeIngredient({
    query: 'peanut butter',
    quantity: 30,
    servingUnit: 'g',
  }).ingredient;

  const calc = calculateRecipeNutrition([oats, milk, banana, peanutButter], 2);
  assert.equal(calc.perServingNutrition.calories, Math.round(calc.totals.calories / 2));
  assert.equal(calc.perServingNutrition.proteinG, Math.round((calc.totals.proteinG / 2) * 10) / 10);
  assert.equal(calc.perServingNutrition.carbsG, Math.round((calc.totals.carbsG / 2) * 10) / 10);
  assert.equal(calc.perServingNutrition.fatG, Math.round((calc.totals.fatG / 2) * 10) / 10);
  assert.equal(calc.perServingNutrition.fiberG, Math.round((calc.totals.fiberG / 2) * 10) / 10);
});

// 3. Editing ingredient quantities recalculates ingredient & recipe nutrition deterministically
runTest('3. Editing ingredient quantity updates weight, calories, and protein proportionally', () => {
  const initial = resolveRecipeIngredient({ query: 'paneer', quantity: 100, servingUnit: 'g' }).ingredient;
  const doubled = recalculateRecipeIngredient(initial, { quantity: 200 });

  assert.equal(initial.consumedWeightGrams, 100);
  assert.equal(doubled.consumedWeightGrams, 200);
  assert.ok(Math.abs(doubled.calories - initial.calories * 2) <= 1);
  assert.ok(Math.abs(doubled.proteinG - initial.proteinG * 2) <= 0.2);
});

// 4. Unmatched ingredient never fabricates nutrition values
runTest('4. Unmatched ingredient returns 0 nutrition & incomplete_unmatched provenance (no fabrication)', () => {
  const unknown = resolveRecipeIngredient({
    query: 'Quantum Martian Berry Powder 9000',
    quantity: 50,
    servingUnit: 'g',
  });

  assert.equal(unknown.ingredient.status, 'unmatched');
  assert.equal(unknown.ingredient.foodId, null);
  assert.equal(unknown.ingredient.calories, 0);
  assert.equal(unknown.ingredient.proteinG, 0);
  assert.equal(unknown.ingredient.carbsG, 0);
  assert.equal(unknown.ingredient.fatG, 0);

  const calc = calculateRecipeNutrition([unknown.ingredient], 1);
  assert.equal(calc.totals.calories, 0);
  assert.equal(calc.provenanceSummary, 'incomplete_unmatched');

  // Providing explicit user label nutrition updates status to manual_provided
  const userProvided = recalculateRecipeIngredient(unknown.ingredient, {
    manualNutrition: { calories: 180, proteinG: 12, carbsG: 20, fatG: 5, fiberG: 4 },
  });
  assert.equal(userProvided.status, 'manual_provided');
  assert.equal(userProvided.calories, 180);
  const calcManual = calculateRecipeNutrition([userProvided], 1);
  assert.equal(calcManual.provenanceSummary, 'includes_user_provided');
});

// 5. All 6 starter recipe blueprints hydrate live via RAG engine with zero hardcoded macros
runTest('5. All 6 starter recipe blueprints hydrate live with positive KB-backed macros', () => {
  assert.equal(STARTER_RECIPE_BLUEPRINTS.length, 6);
  for (const bp of STARTER_RECIPE_BLUEPRINTS) {
    const draft = hydrateRecipeBlueprint(bp);
    const recipe = buildUserRecipeObject({
      id: `rec-${bp.key}`,
      userId: 'uid-alice-001',
      draft,
    });
    assert.ok(recipe.ingredients.length >= 2, `${bp.recipeName} should have >=2 ingredients`);
    assert.ok(
      recipe.ingredients.every((i) => i.status === 'matched'),
      `${bp.recipeName} had unmatched ingredient`
    );
    assert.ok(recipe.totalCalories > 100, `${bp.recipeName} calories should be > 100`);
    assert.ok(recipe.perServingNutrition.calories > 50);
  }
});

// 6. Logging 1 serving of a saved recipe complies with existing Firestore nutritionLogs rules
runTest('6. Logging 1 serving produces exact per-serving FoodLogItem compliant with Firestore rules', () => {
  const bp = STARTER_RECIPE_BLUEPRINTS.find((b) => b.key === 'peanut-banana-shake')!;
  const recipe = buildUserRecipeObject({
    id: 'rec-shake-1',
    userId: 'uid-alice-001',
    draft: hydrateRecipeBlueprint(bp),
  });

  const consumption = calculateConsumedRecipeNutrition(recipe, 1);
  assert.equal(consumption.servingsConsumed, 1);
  assert.equal(consumption.consumed.calories, recipe.perServingNutrition.calories);

  const logEntry = convertRecipeConsumptionToFoodLog({
    recipe,
    servingsConsumed: 1,
    slot: 'Breakfast',
    dateIso: '2026-12-14',
  });

  // Verify strict compliance with existing firestore.rules isValidNutritionLog bounds
  assert.equal(logEntry.date, '2026-12-14');
  assert.equal(logEntry.slot, 'Breakfast');
  assert.ok(logEntry.name.length > 0 && logEntry.name.length <= 140);
  assert.ok(logEntry.servingSize.length > 0 && logEntry.servingSize.length <= 80);
  assert.ok(logEntry.quantity > 0 && logEntry.quantity <= 50);
  assert.ok(logEntry.calories >= 0 && logEntry.calories <= 10000);
  assert.ok(logEntry.proteinG >= 0 && logEntry.proteinG <= 500);
  assert.ok(logEntry.carbsG >= 0 && logEntry.carbsG <= 1000);
  assert.ok(logEntry.fatG >= 0 && logEntry.fatG <= 500);
  assert.equal(Math.round(logEntry.calories * logEntry.quantity), consumption.consumed.calories);
});

// 7. Logging multiple servings (e.g., 2.5 servings) scales consumed nutrition cleanly
runTest('7. Logging multiple servings (2.5x) scales nutrition linearly without drift', () => {
  const bp = STARTER_RECIPE_BLUEPRINTS.find((b) => b.key === 'homemade-dosa-meal')!;
  const recipe = buildUserRecipeObject({
    id: 'rec-dosa-1',
    userId: 'uid-alice-001',
    draft: hydrateRecipeBlueprint(bp),
  });

  const oneServing = calculateConsumedRecipeNutrition(recipe, 1);
  const twoHalfServings = calculateConsumedRecipeNutrition(recipe, 2.5);

  const expectedCal = Math.round((recipe.totalCalories * 2.5) / recipe.servingCount);
  assert.equal(twoHalfServings.consumed.calories, expectedCal);
  assert.ok(twoHalfServings.consumed.calories > oneServing.consumed.calories * 2);
});

// 8. Editing, duplicating, and deleting recipes in a user library collection
runTest('8. Save, retrieve, edit, duplicate, and delete lifecycle works cleanly', () => {
  const library: UserRecipe[] = [];
  const bp = STARTER_RECIPE_BLUEPRINTS.find((b) => b.key === 'paneer-curry-meal')!;
  const created = buildUserRecipeObject({
    id: 'rec-paneer-1',
    userId: 'uid-alice-001',
    draft: hydrateRecipeBlueprint(bp),
  });
  library.push(created);
  assert.equal(library.length, 1);

  // Edit: increase serving count from 2 to 4 -> per-serving calories should halve
  const edited = buildUserRecipeObject({
    id: created.id,
    userId: created.userId,
    createdAt: created.createdAt,
    draft: {
      recipeName: created.recipeName,
      description: created.description,
      foodCategory: created.foodCategory,
      servingCount: 4,
      preparationMethod: created.preparationMethod,
      imageUrl: created.imageUrl,
      isFavorite: created.isFavorite,
      ingredients: created.ingredients,
    },
  });
  library[0] = edited;
  assert.ok(Math.abs(edited.perServingNutrition.calories - Math.round(created.totalCalories / 4)) <= 1);

  // Duplicate
  const copy = buildUserRecipeObject({
    id: 'rec-paneer-copy',
    userId: created.userId,
    draft: {
      recipeName: `${edited.recipeName} (Copy)`,
      description: edited.description,
      foodCategory: edited.foodCategory,
      servingCount: edited.servingCount,
      preparationMethod: edited.preparationMethod,
      imageUrl: edited.imageUrl,
      isFavorite: false,
      ingredients: edited.ingredients,
    },
  });
  library.push(copy);
  assert.equal(library.length, 2);
  assert.notEqual(library[0].id, library[1].id);

  // Delete
  const remaining = library.filter((r) => r.id !== created.id);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].id, 'rec-paneer-copy');
});

// 9. Updating daily nutrition totals from logged recipes (single date isolation)
runTest('9. Logging recipes updates daily calorie and macro totals for the target date only', () => {
  const bp1 = STARTER_RECIPE_BLUEPRINTS.find((b) => b.key === 'soya-chunks-masala')!;
  const bp2 = STARTER_RECIPE_BLUEPRINTS.find((b) => b.key === 'vegetable-pulao')!;
  const r1 = buildUserRecipeObject({
    id: 'r1',
    userId: 'uid-alice-001',
    draft: hydrateRecipeBlueprint(bp1),
  });
  const r2 = buildUserRecipeObject({
    id: 'r2',
    userId: 'uid-alice-001',
    draft: hydrateRecipeBlueprint(bp2),
  });

  const logs: FoodLogItem[] = [
    {
      id: 'log-1',
      ...convertRecipeConsumptionToFoodLog({
        recipe: r1,
        servingsConsumed: 1,
        slot: 'Lunch',
        dateIso: '2026-12-14',
      }),
    },
    {
      id: 'log-2',
      ...convertRecipeConsumptionToFoodLog({
        recipe: r2,
        servingsConsumed: 1.5,
        slot: 'Dinner',
        dateIso: '2026-12-14',
      }),
    },
    {
      id: 'log-3',
      ...convertRecipeConsumptionToFoodLog({
        recipe: r1,
        servingsConsumed: 1,
        slot: 'Lunch',
        dateIso: '2026-12-13',
      }),
    },
  ];

  const todayLogs = logs.filter((l) => l.date === '2026-12-14');
  const todayCalories = todayLogs.reduce((s, l) => s + Math.round(l.calories * l.quantity), 0);
  const expectedTodayCalories =
    calculateConsumedRecipeNutrition(r1, 1).consumed.calories +
    calculateConsumedRecipeNutrition(r2, 1.5).consumed.calories;

  assert.equal(todayLogs.length, 2);
  assert.equal(todayCalories, expectedTodayCalories);
});

// 10. User isolation & Firestore Security Rules verification (production untouched, draft hardened)
runTest('10. Production firestore.rules untouched & DRAFT_firestore.rules enforces strict per-UID recipe isolation', () => {
  const rootDir = process.cwd();
  const prodRules = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
  const draftRules = fs.readFileSync(path.join(rootDir, 'DRAFT_firestore.rules'), 'utf8');

  // Verify existing deployed firestore.rules was NOT silently modified
  assert.ok(
    !prodRules.includes('match /recipes/{recipeId}'),
    'Production firestore.rules should remain untouched until user approves deployment'
  );

  // Verify DRAFT_firestore.rules adds strict owner-only recipes rules
  assert.ok(draftRules.includes('match /recipes/{recipeId}'));
  assert.ok(draftRules.includes('function isValidRecipe(data, userId, recipeId)'));
  assert.ok(draftRules.includes('allow get: if isOwnGetDoc(userId);'));
  assert.ok(draftRules.includes('allow list: if isOwner(userId);'));
  assert.ok(draftRules.includes('isValidRecipe(request.resource.data, userId, recipeId)'));
  assert.ok(draftRules.includes('allow delete: if isOwnExistingDoc(userId);'));
});

console.log(`\nRecipe Library Test Summary: ${passed} passed, ${failed} failed.`);
if (failed > 0) {
  process.exit(1);
}
