import { FOOD_RECORD_BY_ID } from '../data/indianFoodKnowledgeBase';
import {
  calculateDeterministicMacros,
  normalizeFoodAlias,
  resolvePortionWeightGrams,
  searchFoodKnowledgeBase,
} from './nutritionRagEngine';
import { sanitizeClientRecipeImage } from './urlValidation';
import { FoodLogItem, MealSlot } from '../types/fitness';
import {
  ConfidenceLevel,
  FoodCategory,
  FoodNutritionRecord,
  NutritionDataType,
  PortionSize,
  PreparationStyle,
  ServingUnit,
} from '../types/nutritionRag';
import {
  ManualIngredientNutrition,
  RecipeDraftInput,
  RecipeIngredient,
  RecipeMacroTotals,
  RecipeProvenanceSummary,
  UserRecipe,
} from '../types/recipeLibrary';

const INGREDIENT_MATCH_THRESHOLD = 0.48;

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

/**
 * Resolves a recipe ingredient strictly through the existing FitMind RAG Knowledge Base
 * and deterministic calculation functions. Never invents nutrition for unknown items.
 */
export function resolveRecipeIngredient(params: {
  id?: string;
  query: string;
  foodId?: string | null;
  quantity?: number;
  servingUnit?: ServingUnit;
  portionSize?: PortionSize;
  preparationStyle?: PreparationStyle;
  customWeightOverrideGrams?: number | null;
}): {
  ingredient: RecipeIngredient;
  candidateMatches: FoodNutritionRecord[];
} {
  const id =
    params.id || `ing-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const cleanQuery = params.query.trim();
  const requestedQty = Math.max(0.1, Number(params.quantity) || 1);
  const portionSize: PortionSize = params.portionSize || 'medium';
  const preparationStyle: PreparationStyle = params.preparationStyle || 'standard';

  let record: FoodNutritionRecord | null = null;
  let candidateMatches: FoodNutritionRecord[] = [];
  let matchScore = 0;

  if (params.foodId && FOOD_RECORD_BY_ID[params.foodId]) {
    record = FOOD_RECORD_BY_ID[params.foodId];
    matchScore = 1.0;
    candidateMatches = (record.relatedFoodIds ?? [])
      .map((rid) => FOOD_RECORD_BY_ID[rid])
      .filter((r): r is FoodNutritionRecord => Boolean(r));
  } else if (cleanQuery) {
    const candidates = searchFoodKnowledgeBase(cleanQuery, undefined, 5);
    candidateMatches = candidates.map((c) => c.record);
    if (candidates[0] && candidates[0].score >= INGREDIENT_MATCH_THRESHOLD) {
      record = candidates[0].record;
      matchScore = candidates[0].score;
      candidateMatches = candidates.slice(1).map((c) => c.record);
    }
  }

  // Unmatched ingredient: return explicit zero nutrition & require user selection or manual data
  if (!record) {
    return {
      ingredient: {
        id,
        query: cleanQuery,
        foodId: null,
        foodName: cleanQuery || 'Unnamed Ingredient',
        quantity: requestedQty,
        servingUnit: params.servingUnit || 'g',
        portionSize,
        preparationStyle,
        customWeightOverrideGrams: params.customWeightOverrideGrams ?? null,
        consumedWeightGrams: params.servingUnit === 'g' ? requestedQty : 0,
        weightResolutionNote:
          'Not matched in verified nutrition knowledge base — select a food or provide label values',
        calories: 0,
        proteinG: 0,
        carbsG: 0,
        fatG: 0,
        fiberG: 0,
        sourceName: 'Unmatched ingredient (awaiting user selection or manual values)',
        sourceReference: 'No verified record linked',
        dataType: 'approximate_estimate',
        confidence: 'LOW',
        assumptions: [
          `"${cleanQuery}" was not matched in the verified nutrition database. Zero nutrition is shown rather than guessing.`,
        ],
        status: 'unmatched',
        manualNutrition: {
          calories: 0,
          proteinG: 0,
          carbsG: 0,
          fatG: 0,
          fiberG: 0,
        },
      },
      candidateMatches,
    };
  }

  const servingUnit: ServingUnit = params.servingUnit || record.defaultUnit;
  const portion = resolvePortionWeightGrams({
    record,
    quantity: requestedQty,
    unit: servingUnit,
    portionSize,
    customWeightOverrideGrams: params.customWeightOverrideGrams ?? null,
  });

  const { macros, styleAssumption } = calculateDeterministicMacros(
    record,
    portion.consumedWeightGrams,
    preparationStyle
  );

  const assumptions = [...record.assumptions, ...portion.extraAssumptions];
  if (styleAssumption) assumptions.push(styleAssumption);

  const confidence: ConfidenceLevel =
    record.dataType === 'verified_composition' && matchScore >= 0.85 && !portion.portionAssumed
      ? 'HIGH'
      : record.confidence === 'HIGH' && matchScore >= 0.85 && !portion.portionAssumed
      ? 'HIGH'
      : matchScore < 0.65
      ? 'LOW'
      : 'MEDIUM';

  return {
    ingredient: {
      id,
      query: cleanQuery || record.foodName,
      foodId: record.foodId,
      foodName: record.foodName,
      quantity: requestedQty,
      servingUnit,
      portionSize,
      preparationStyle,
      customWeightOverrideGrams: params.customWeightOverrideGrams ?? null,
      consumedWeightGrams: macros.consumedWeightGrams,
      weightResolutionNote: portion.weightResolutionNote,
      calories: macros.calories,
      proteinG: macros.proteinG,
      carbsG: macros.carbsG,
      fatG: macros.fatG,
      fiberG: macros.fiberG,
      sourceName: record.sourceName,
      sourceReference: record.sourceReference,
      dataType: record.dataType,
      confidence,
      assumptions: Array.from(new Set(assumptions)),
      status: 'matched',
    },
    candidateMatches,
  };
}

/**
 * Deterministically recalculates a single RecipeIngredient whenever the user edits
 * its quantity, serving unit, portion size, preparation style, KB match, gram override,
 * or manual nutrition values.
 */
export function recalculateRecipeIngredient(
  ingredient: RecipeIngredient,
  updates: {
    foodId?: string | null;
    foodName?: string;
    quantity?: number;
    servingUnit?: ServingUnit;
    portionSize?: PortionSize;
    preparationStyle?: PreparationStyle;
    customWeightOverrideGrams?: number | null;
    manualNutrition?: ManualIngredientNutrition;
  }
): RecipeIngredient {
  const nextFoodId =
    updates.foodId !== undefined ? updates.foodId : ingredient.foodId;
  const switchedRecord = Boolean(
    updates.foodId && updates.foodId !== ingredient.foodId
  );

  if (nextFoodId && FOOD_RECORD_BY_ID[nextFoodId]) {
    const rec = FOOD_RECORD_BY_ID[nextFoodId];
    const nextUnit =
      updates.servingUnit ?? (switchedRecord ? rec.defaultUnit : ingredient.servingUnit);
    const nextQty =
      updates.quantity !== undefined
        ? Math.max(0.1, Number(updates.quantity) || 0.1)
        : switchedRecord && (nextUnit === 'g' || nextUnit === 'ml')
        ? rec.servingWeightGrams
        : ingredient.quantity;
    const nextCustomWeight =
      updates.customWeightOverrideGrams !== undefined
        ? updates.customWeightOverrideGrams
        : switchedRecord
        ? null
        : ingredient.customWeightOverrideGrams ?? null;

    return resolveRecipeIngredient({
      id: ingredient.id,
      query: updates.foodName ?? rec.foodName,
      foodId: nextFoodId,
      quantity: nextQty,
      servingUnit: nextUnit,
      portionSize: updates.portionSize ?? ingredient.portionSize,
      preparationStyle: updates.preparationStyle ?? ingredient.preparationStyle,
      customWeightOverrideGrams: nextCustomWeight,
    }).ingredient;
  }

  // Unmatched or user-provided manual nutrition path
  const nextManual = updates.manualNutrition ?? ingredient.manualNutrition ?? {
    calories: ingredient.calories,
    proteinG: ingredient.proteinG,
    carbsG: ingredient.carbsG,
    fatG: ingredient.fatG,
    fiberG: ingredient.fiberG,
  };
  const nextQty =
    updates.quantity !== undefined
      ? Math.max(0.1, Number(updates.quantity) || 0.1)
      : ingredient.quantity;
  const nextUnit = updates.servingUnit ?? ingredient.servingUnit;
  const grams =
    updates.customWeightOverrideGrams ??
    (nextUnit === 'g' ? nextQty : nextUnit === 'kg' ? nextQty * 1000 : ingredient.consumedWeightGrams);

  const hasUserValues =
    nextManual.calories > 0 ||
    nextManual.proteinG > 0 ||
    nextManual.carbsG > 0 ||
    nextManual.fatG > 0;

  return {
    ...ingredient,
    foodId: null,
    foodName: updates.foodName ?? ingredient.foodName,
    quantity: nextQty,
    servingUnit: nextUnit,
    portionSize: updates.portionSize ?? ingredient.portionSize,
    preparationStyle: updates.preparationStyle ?? ingredient.preparationStyle,
    customWeightOverrideGrams:
      updates.customWeightOverrideGrams !== undefined
        ? updates.customWeightOverrideGrams
        : ingredient.customWeightOverrideGrams,
    consumedWeightGrams: round1(Math.max(0, grams)),
    weightResolutionNote: hasUserValues
      ? `User-provided nutrition (${nextQty} ${nextUnit})`
      : ingredient.weightResolutionNote,
    calories: Math.round(Math.max(0, nextManual.calories)),
    proteinG: round1(Math.max(0, nextManual.proteinG)),
    carbsG: round1(Math.max(0, nextManual.carbsG)),
    fatG: round1(Math.max(0, nextManual.fatG)),
    fiberG: round1(Math.max(0, nextManual.fiberG)),
    sourceName: hasUserValues
      ? 'User-provided ingredient nutrition'
      : 'Unmatched ingredient (awaiting user selection or manual values)',
    sourceReference: hasUserValues
      ? 'Entered manually by user'
      : 'No verified record linked',
    dataType: hasUserValues ? 'user_recipe' : 'approximate_estimate',
    confidence: hasUserValues ? 'MEDIUM' : 'LOW',
    status: hasUserValues ? 'manual_provided' : 'unmatched',
    manualNutrition: nextManual,
    assumptions: hasUserValues
      ? ['Macros for this ingredient were provided manually by the user.']
      : ingredient.assumptions,
  };
}

/**
 * Re-validates every matched ingredient against the latest RAG KB so edited/saved recipes
 * always reflect the latest deterministic values, and computes total + per-serving nutrition.
 */
export function calculateRecipeNutrition(
  ingredients: RecipeIngredient[],
  servingCountInput: number
): {
  validatedIngredients: RecipeIngredient[];
  totals: RecipeMacroTotals;
  perServingNutrition: RecipeMacroTotals;
  servingCount: number;
  provenanceSummary: RecipeProvenanceSummary;
} {
  const servingCount = Math.max(1, Math.min(50, round1(Number(servingCountInput) || 1)));

  // Deduplicate by ingredient id so accidental duplicate renders never double-count
  const seen = new Set<string>();
  const validatedIngredients: RecipeIngredient[] = [];

  for (const ing of ingredients) {
    if (seen.has(ing.id)) continue;
    seen.add(ing.id);
    // Re-run deterministic calculation for KB-linked items to guarantee latest KB accuracy
    if (ing.foodId && FOOD_RECORD_BY_ID[ing.foodId]) {
      validatedIngredients.push(
        resolveRecipeIngredient({
          id: ing.id,
          query: ing.query || ing.foodName,
          foodId: ing.foodId,
          quantity: ing.quantity,
          servingUnit: ing.servingUnit,
          portionSize: ing.portionSize,
          preparationStyle: ing.preparationStyle,
          customWeightOverrideGrams: ing.customWeightOverrideGrams ?? null,
        }).ingredient
      );
    } else {
      validatedIngredients.push(ing);
    }
  }

  const rawTotals = validatedIngredients.reduce(
    (acc, ing) => ({
      weightGrams: acc.weightGrams + ing.consumedWeightGrams,
      calories: acc.calories + ing.calories,
      proteinG: acc.proteinG + ing.proteinG,
      carbsG: acc.carbsG + ing.carbsG,
      fatG: acc.fatG + ing.fatG,
      fiberG: acc.fiberG + ing.fiberG,
    }),
    { weightGrams: 0, calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }
  );

  const totals: RecipeMacroTotals = {
    weightGrams: round1(rawTotals.weightGrams),
    calories: Math.round(rawTotals.calories),
    proteinG: round1(rawTotals.proteinG),
    carbsG: round1(rawTotals.carbsG),
    fatG: round1(rawTotals.fatG),
    fiberG: round1(rawTotals.fiberG),
  };

  // Per-serving nutrition = Total recipe nutrition / Number of servings
  const perServingNutrition: RecipeMacroTotals = {
    weightGrams: round1(totals.weightGrams / servingCount),
    calories: Math.round(totals.calories / servingCount),
    proteinG: round1(totals.proteinG / servingCount),
    carbsG: round1(totals.carbsG / servingCount),
    fatG: round1(totals.fatG / servingCount),
    fiberG: round1(totals.fiberG / servingCount),
  };

  // Transparent provenance classification across all ingredients
  const hasUnmatched = validatedIngredients.some((i) => i.status === 'unmatched');
  const hasUserProvided = validatedIngredients.some(
    (i) => i.status === 'manual_provided' || i.dataType === 'user_recipe'
  );
  const hasVerified = validatedIngredients.some(
    (i) => i.status === 'matched' && i.dataType === 'verified_composition'
  );
  const hasEstimates = validatedIngredients.some(
    (i) =>
      i.status === 'matched' &&
      (i.dataType === 'standard_recipe_estimate' || i.dataType === 'approximate_estimate')
  );

  let provenanceSummary: RecipeProvenanceSummary = 'standard_estimates';
  if (hasUnmatched || validatedIngredients.length === 0) {
    provenanceSummary = 'incomplete_unmatched';
  } else if (hasUserProvided) {
    provenanceSummary = 'includes_user_provided';
  } else if (hasVerified && hasEstimates) {
    provenanceSummary = 'mixed_verified_and_estimates';
  } else if (hasVerified) {
    provenanceSummary = 'verified_records';
  } else {
    provenanceSummary = 'standard_estimates';
  }

  return {
    validatedIngredients,
    totals,
    perServingNutrition,
    servingCount,
    provenanceSummary,
  };
}

/**
 * Constructs a complete, deterministically calculated UserRecipe object ready for Firestore.
 */
export function buildUserRecipeObject(params: {
  id: string;
  userId: string;
  draft: RecipeDraftInput;
  createdAt?: string;
}): UserRecipe {
  const nowIso = new Date().toISOString();
  const calc = calculateRecipeNutrition(params.draft.ingredients, params.draft.servingCount);

  return {
    id: params.id,
    userId: params.userId,
    recipeName: params.draft.recipeName.trim().slice(0, 120),
    description: params.draft.description.trim().slice(0, 400),
    foodCategory: params.draft.foodCategory,
    ingredients: calc.validatedIngredients,
    totalWeightGrams: calc.totals.weightGrams,
    totalCalories: calc.totals.calories,
    totalProtein: calc.totals.proteinG,
    totalCarbohydrates: calc.totals.carbsG,
    totalFat: calc.totals.fatG,
    totalFiber: calc.totals.fiberG,
    servingCount: calc.servingCount,
    perServingNutrition: calc.perServingNutrition,
    preparationMethod: params.draft.preparationMethod.trim().slice(0, 600),
    imageUrl: sanitizeClientRecipeImage(params.draft.imageUrl),
    isFavorite: Boolean(params.draft.isFavorite),
    provenanceSummary: calc.provenanceSummary,
    createdAt: params.createdAt || nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Calculates consumed nutrition for N servings of a saved recipe using its latest
 * validated KB nutrition values and produces a Firestore-rules-compliant FoodLogItem payload.
 */
export function calculateConsumedRecipeNutrition(
  recipe: UserRecipe,
  servingsConsumedInput: number
): {
  servingsConsumed: number;
  consumed: RecipeMacroTotals;
  revalidatedRecipe: UserRecipe;
} {
  const servingsConsumed = Math.max(0.25, Math.min(20, round2(Number(servingsConsumedInput) || 1)));
  // Always use the latest validated nutrition values from the RAG engine
  const calc = calculateRecipeNutrition(recipe.ingredients, recipe.servingCount);
  const revalidatedRecipe: UserRecipe = {
    ...recipe,
    ingredients: calc.validatedIngredients,
    totalWeightGrams: calc.totals.weightGrams,
    totalCalories: calc.totals.calories,
    totalProtein: calc.totals.proteinG,
    totalCarbohydrates: calc.totals.carbsG,
    totalFat: calc.totals.fatG,
    totalFiber: calc.totals.fiberG,
    perServingNutrition: calc.perServingNutrition,
    provenanceSummary: calc.provenanceSummary,
  };

  const ratio = servingsConsumed / calc.servingCount;
  const consumed: RecipeMacroTotals = {
    weightGrams: round1(calc.totals.weightGrams * ratio),
    calories: Math.round(calc.totals.calories * ratio),
    proteinG: round1(calc.totals.proteinG * ratio),
    carbsG: round1(calc.totals.carbsG * ratio),
    fatG: round1(calc.totals.fatG * ratio),
    fiberG: round1(calc.totals.fiberG * ratio),
  };

  return {
    servingsConsumed,
    consumed,
    revalidatedRecipe,
  };
}

export function convertRecipeConsumptionToFoodLog(params: {
  recipe: UserRecipe;
  servingsConsumed: number;
  slot: MealSlot;
  dateIso: string;
  timeLabel?: string;
}): Omit<FoodLogItem, 'id'> {
  const { consumed, servingsConsumed, revalidatedRecipe } = calculateConsumedRecipeNutrition(
    params.recipe,
    params.servingsConsumed
  );

  const time =
    params.timeLabel ||
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  // Per-1-serving values stored so quantity * perUnit == exact consumed total
  const perUnitCal = Math.min(10000, Math.max(0, round2(consumed.calories / servingsConsumed)));
  const perUnitProt = Math.min(500, Math.max(0, round2(consumed.proteinG / servingsConsumed)));
  const perUnitCarbs = Math.min(1000, Math.max(0, round2(consumed.carbsG / servingsConsumed)));
  const perUnitFat = Math.min(500, Math.max(0, round2(consumed.fatG / servingsConsumed)));
  const perUnitFiber = Math.max(0, round2(consumed.fiberG / servingsConsumed));

  const perServingWeight = Math.round(consumed.weightGrams / servingsConsumed);
  const servingLabel =
    perServingWeight > 0
      ? `1 recipe serving (~${perServingWeight}g)`
      : `1 recipe serving (of ${revalidatedRecipe.servingCount})`;

  const uniqueSources = Array.from(
    new Set(revalidatedRecipe.ingredients.map((i) => i.sourceName))
  ).slice(0, 3);
  const combinedAssumptions = Array.from(
    new Set(revalidatedRecipe.ingredients.flatMap((i) => i.assumptions))
  ).slice(0, 4);

  const mappedDataType: NutritionDataType =
    revalidatedRecipe.provenanceSummary === 'verified_records'
      ? 'verified_composition'
      : revalidatedRecipe.provenanceSummary === 'includes_user_provided'
      ? 'user_recipe'
      : 'standard_recipe_estimate';

  const mappedConfidence: ConfidenceLevel =
    revalidatedRecipe.provenanceSummary === 'verified_records'
      ? 'HIGH'
      : revalidatedRecipe.provenanceSummary === 'incomplete_unmatched'
      ? 'LOW'
      : 'MEDIUM';

  return {
    date: params.dateIso,
    slot: params.slot,
    name: revalidatedRecipe.recipeName.slice(0, 140),
    category: revalidatedRecipe.foodCategory.slice(0, 40),
    servingSize: servingLabel.slice(0, 80),
    quantity: Math.min(50, Math.max(0.1, servingsConsumed)),
    calories: perUnitCal,
    proteinG: perUnitProt,
    carbsG: perUnitCarbs,
    fatG: perUnitFat,
    fiberG: perUnitFiber,
    time,
    provenance: {
      foodId: `recipe:${revalidatedRecipe.id}`,
      normalizedFoodName: normalizeFoodAlias(revalidatedRecipe.recipeName),
      servingUnit: 'piece',
      servingWeightGrams: consumed.weightGrams,
      fiberG: consumed.fiberG,
      sourceName: `Custom Recipe (${uniqueSources.join(' + ') || 'FitMind RAG KB'})`,
      sourceReference: `${revalidatedRecipe.ingredients.length} ingredients ÷ ${revalidatedRecipe.servingCount} servings`,
      dataType: mappedDataType,
      confidence: mappedConfidence,
      assumptions: combinedAssumptions,
      loggedAt: new Date().toISOString(),
    },
  };
}

export function provenanceSummaryLabel(summary: RecipeProvenanceSummary): {
  label: string;
  tone: 'high' | 'medium' | 'low';
} {
  switch (summary) {
    case 'verified_records':
      return { label: 'Verified Food Records (USDA FDC)', tone: 'high' };
    case 'mixed_verified_and_estimates':
      return { label: 'Verified Records + Standard Recipe Estimates', tone: 'medium' };
    case 'standard_estimates':
      return { label: 'Standard Indian Recipe Estimates', tone: 'medium' };
    case 'includes_user_provided':
      return { label: 'Includes User-Provided Nutrition', tone: 'medium' };
    default:
      return { label: 'Incomplete — Unmatched Ingredient(s)', tone: 'low' };
  }
}

// ============================================================================
// Starter Recipe Blueprints (ZERO hardcoded nutrition — calculated LIVE via RAG)
// ============================================================================

export interface RecipeTemplateBlueprint {
  key: string;
  recipeName: string;
  description: string;
  foodCategory: FoodCategory;
  servingCount: number;
  preparationMethod: string;
  ingredients: Array<{
    foodId: string;
    quantity: number;
    servingUnit: ServingUnit;
    preparationStyle?: PreparationStyle;
  }>;
}

export const STARTER_RECIPE_BLUEPRINTS: RecipeTemplateBlueprint[] = [
  {
    key: 'homemade-dosa-meal',
    recipeName: 'Homemade Dosa Tiffin',
    description: 'Crispy homemade plain dosas served with fresh coconut chutney and sambar.',
    foodCategory: 'South Indian Breakfast',
    servingCount: 2,
    preparationMethod: 'Ferment rice-urad batter overnight; griddle-cook dosas lightly with oil and serve hot with chutney & sambar.',
    ingredients: [
      { foodId: 'si-plain-dosa', quantity: 4, servingUnit: 'piece', preparationStyle: 'homemade' },
      { foodId: 'si-coconut-chutney', quantity: 4, servingUnit: 'tbsp' },
      { foodId: 'in-sambar', quantity: 1, servingUnit: 'bowl' },
    ],
  },
  {
    key: 'peanut-banana-shake',
    recipeName: 'Peanut Banana Protein Shake',
    description: 'High-protein post-workout shake with whey, milk, banana, and roasted peanuts.',
    foodCategory: 'Beverages',
    servingCount: 1,
    preparationMethod: 'Blend whole milk, ripe banana, roasted peanuts, and whey scoop with ice for 45 seconds until smooth.',
    ingredients: [
      { foodId: 'pr-milk', quantity: 250, servingUnit: 'ml' },
      { foodId: 'sn-banana', quantity: 1, servingUnit: 'piece' },
      { foodId: 'pr-peanuts', quantity: 20, servingUnit: 'g' },
      { foodId: 'bv-protein-shake', quantity: 1, servingUnit: 'scoop' },
    ],
  },
  {
    key: 'chicken-biryani-home',
    recipeName: 'Homestyle Chicken Biryani',
    description: 'Layered spiced basmati rice and tender chicken curry served with plain curd.',
    foodCategory: 'Indian Meals',
    servingCount: 2,
    preparationMethod: 'Simmer marinated chicken with whole spices, layer with parboiled rice, dum-cook 20 min, and serve with curd.',
    ingredients: [
      { foodId: 'in-chicken-biryani', quantity: 2, servingUnit: 'plate', preparationStyle: 'homemade' },
      { foodId: 'pr-curd', quantity: 1, servingUnit: 'bowl' },
    ],
  },
  {
    key: 'paneer-curry-meal',
    recipeName: 'Homestyle Paneer Curry & Chapati',
    description: 'Protein-rich paneer simmered in onion-tomato masala paired with soft whole wheat chapatis.',
    foodCategory: 'Indian Meals',
    servingCount: 2,
    preparationMethod: 'Sauté onions, tomatoes, and spices in light oil; fold in fresh paneer cubes and serve with tawa chapatis.',
    ingredients: [
      { foodId: 'pr-paneer', quantity: 200, servingUnit: 'g' },
      { foodId: 'in-paneer-gravy', quantity: 1, servingUnit: 'bowl', preparationStyle: 'homemade' },
      { foodId: 'in-chapati', quantity: 4, servingUnit: 'piece' },
    ],
  },
  {
    key: 'soya-chunks-masala',
    recipeName: 'Soya Chunks Masala Bowl',
    description: 'Budget-friendly vegetarian high-protein soya chunks tossed in spices with steamed rice.',
    foodCategory: 'Protein Foods',
    servingCount: 2,
    preparationMethod: 'Boil and squeeze soya chunks, sauté with ginger-garlic, tomato, and garam masala, and pair with cooked rice.',
    ingredients: [
      { foodId: 'pr-soya-chunks', quantity: 2, servingUnit: 'cup' },
      { foodId: 'in-cooked-white-rice', quantity: 200, servingUnit: 'g' },
      { foodId: 'pr-curd', quantity: 1, servingUnit: 'bowl' },
    ],
  },
  {
    key: 'vegetable-pulao',
    recipeName: 'Homestyle Vegetable Pulao',
    description: 'Fragrant spiced vegetable rice bowl with roasted peanuts and cooling curd.',
    foodCategory: 'Indian Meals',
    servingCount: 2,
    preparationMethod: 'Pressure-cook basmati rice with mixed vegetables, whole spices, and light oil; top with peanuts and curd.',
    ingredients: [
      { foodId: 'in-veg-biryani', quantity: 400, servingUnit: 'g', preparationStyle: 'homemade' },
      { foodId: 'pr-peanuts', quantity: 20, servingUnit: 'g' },
      { foodId: 'pr-curd', quantity: 1, servingUnit: 'bowl' },
    ],
  },
];

export function hydrateRecipeBlueprint(blueprint: RecipeTemplateBlueprint): RecipeDraftInput {
  const ingredients = blueprint.ingredients.map((item, idx) => {
    const rec = FOOD_RECORD_BY_ID[item.foodId];
    return resolveRecipeIngredient({
      id: `ing-tpl-${blueprint.key}-${idx}-${Date.now()}`,
      query: rec?.foodName || item.foodId,
      foodId: item.foodId,
      quantity: item.quantity,
      servingUnit: item.servingUnit,
      preparationStyle: item.preparationStyle || 'standard',
    }).ingredient;
  });

  return {
    recipeName: blueprint.recipeName,
    description: blueprint.description,
    foodCategory: blueprint.foodCategory,
    servingCount: blueprint.servingCount,
    preparationMethod: blueprint.preparationMethod,
    imageUrl: '',
    isFavorite: false,
    ingredients,
  };
}
