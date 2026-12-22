import { ALL_SERVING_UNITS } from '../src/lib/nutritionRagEngine';
import { validateExternalHttpsImageUrl } from '../src/lib/urlValidation';
import { MealSlot } from '../src/types/fitness';
import {
  ConfidenceLevel,
  FoodCategory,
  NutritionDataType,
  PortionSize,
  PreparationStyle,
  ResolvedFoodItem,
  ServingUnit,
} from '../src/types/nutritionRag';
import { RecipeProvenanceSummary } from '../src/types/recipeLibrary';

export const VALID_MEAL_SLOTS = new Set<MealSlot>(['Breakfast', 'Lunch', 'Dinner', 'Snacks']);

export const VALID_FOOD_CATEGORIES = new Set<FoodCategory>([
  'South Indian Breakfast',
  'Indian Meals',
  'Protein Foods',
  'Snacks',
  'Beverages',
  'International Foods',
]);

const VALID_SERVING_UNITS = new Set<string>(ALL_SERVING_UNITS);
const VALID_PORTION_SIZES = new Set<PortionSize>(['small', 'medium', 'large', 'half']);
const VALID_PREP_STYLES = new Set<PreparationStyle>(['homemade', 'standard', 'restaurant']);

const VALID_NUTRITION_DATA_TYPES = new Set([
  'verified_composition',
  'standard_recipe_estimate',
  'user_recipe',
  'approximate_estimate',
]);

const VALID_CONFIDENCE_LEVELS = new Set(['HIGH', 'MEDIUM', 'LOW']);

const VALID_RECIPE_STATUSES = new Set([
  'matched',
  'unmatched',
  'manual_provided',
]);

const VALID_RECIPE_PROVENANCE = new Set<RecipeProvenanceSummary>([
  'verified_records',
  'standard_estimates',
  'mixed_verified_and_estimates',
  'includes_user_provided',
  'incomplete_unmatched',
]);

export const MAX_RECIPE_INGREDIENTS = 30;
export const MAX_RECIPE_ASSUMPTIONS = 5;
export const MAX_ASSISTANT_MESSAGES = 40;
export const MAX_MESSAGE_SOURCES = 5;
export const MAX_MESSAGE_HIGHLIGHTS = 6;
export const MAX_CONVERSATION_SOURCE_IDS = 20;

const DOCUMENT_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const SOURCE_ID_PATTERN = /^[a-zA-Z0-9_.:-]{1,80}$/;
const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainObject(val: unknown): val is Record<string, unknown> {
  if (typeof val !== 'object' || val === null || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

function hasOnlyAllowedKeys(obj: Record<string, unknown>, allowed: ReadonlySet<string>): boolean {
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_OBJECT_KEYS.has(key) || !allowed.has(key)) {
      return false;
    }
  }
  return true;
}

function validString(value: unknown, max: number, min = 0): value is string {
  return typeof value === 'string' && value.length >= min && value.length <= max;
}

function validNumber(value: unknown, max: number, min = 0): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

export function validateDocumentId(
  rawId: unknown,
  label = 'ID'
): { ok: true; id: string } | { ok: false; error: string } {
  if (typeof rawId !== 'string' || !DOCUMENT_ID_PATTERN.test(rawId)) {
    return { ok: false, error: `Invalid ${label} format.` };
  }
  return { ok: true, id: rawId };
}

/**
 * Redacts obvious PII patterns (emails, phone numbers) from stored conversation text
 * so sensitive personal identifiers are not persisted unnecessarily in chat history.
 */
export function redactSensitiveChatPii(text: string): string {
  return text
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted-email]')
    .replace(
      /\b(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b/g,
      '[redacted-phone]'
    );
}

export function validateKbSearchQuery(query: Record<string, unknown>): {
  ok: true;
  q: string;
  category?: FoodCategory;
} | {
  ok: false;
  error: string;
} {
  const rawQ = query.q;
  if (rawQ !== undefined && typeof rawQ !== 'string') {
    return { ok: false, error: 'Search query must be a string.' };
  }
  const q = typeof rawQ === 'string' ? rawQ.trim() : '';
  if (q.length > 160) {
    return { ok: false, error: 'Search query must be 160 characters or fewer.' };
  }

  const rawCategory = query.category;
  if (rawCategory !== undefined && typeof rawCategory !== 'string') {
    return { ok: false, error: 'Food category must be a string.' };
  }

  let category: FoodCategory | undefined;
  if (typeof rawCategory === 'string' && rawCategory.trim() && rawCategory !== 'All') {
    if (!VALID_FOOD_CATEGORIES.has(rawCategory as FoodCategory)) {
      return { ok: false, error: 'Invalid food category filter.' };
    }
    category = rawCategory as FoodCategory;
  }

  return { ok: true, q, category };
}

export function validateNutritionParseBody(body: unknown): {
  ok: true;
  text: string;
  mealSlot: MealSlot;
} | {
  ok: false;
  error: string;
} {
  if (!isPlainObject(body)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  if (typeof body.text !== 'string') {
    return { ok: false, error: 'Please provide a text description of the food you ate.' };
  }
  const text = body.text.trim();
  if (text.length < 2) {
    return { ok: false, error: 'Food description must be at least 2 characters.' };
  }
  if (text.length > 600) {
    return { ok: false, error: 'Food description must be 600 characters or fewer.' };
  }

  let mealSlot: MealSlot = 'Lunch';
  if (body.mealSlot !== undefined) {
    if (typeof body.mealSlot !== 'string' || !VALID_MEAL_SLOTS.has(body.mealSlot as MealSlot)) {
      return { ok: false, error: 'Meal slot must be Breakfast, Lunch, Dinner, or Snacks.' };
    }
    mealSlot = body.mealSlot as MealSlot;
  }

  return { ok: true, text, mealSlot };
}

export interface ValidatedRecalculateUpdates {
  foodId?: string;
  quantity?: number;
  servingUnit?: ServingUnit;
  portionSize?: PortionSize;
  preparationStyle?: PreparationStyle;
  customWeightOverrideGrams?: number | null;
  manualOverride?: ResolvedFoodItem['manualOverride'];
}

export function validateRecalculateBody(body: unknown): {
  ok: true;
  item: ResolvedFoodItem;
  updates: ValidatedRecalculateUpdates;
} | {
  ok: false;
  error: string;
} {
  if (!isPlainObject(body)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const rawItem = body.item;
  if (
    !isPlainObject(rawItem) ||
    typeof rawItem.tempId !== 'string' ||
    rawItem.tempId.trim().length === 0 ||
    rawItem.tempId.length > 128
  ) {
    return { ok: false, error: 'A valid resolved food item payload is required.' };
  }

  const rawUpdates = body.updates ?? {};
  if (!isPlainObject(rawUpdates)) {
    return { ok: false, error: 'Updates payload must be an object.' };
  }

  const updates: ValidatedRecalculateUpdates = {};

  if (rawUpdates.foodId !== undefined) {
    if (typeof rawUpdates.foodId !== 'string' || rawUpdates.foodId.length > 100) {
      return { ok: false, error: 'Invalid foodId update value.' };
    }
    updates.foodId = rawUpdates.foodId;
  }

  if (rawUpdates.quantity !== undefined) {
    const qty = Number(rawUpdates.quantity);
    if (!Number.isFinite(qty) || qty < 0.1 || qty > 5000) {
      return { ok: false, error: 'Quantity must be a number between 0.1 and 5000.' };
    }
    updates.quantity = qty;
  }

  if (rawUpdates.servingUnit !== undefined) {
    if (
      typeof rawUpdates.servingUnit !== 'string' ||
      !VALID_SERVING_UNITS.has(rawUpdates.servingUnit)
    ) {
      return { ok: false, error: 'Unsupported serving unit.' };
    }
    updates.servingUnit = rawUpdates.servingUnit as ServingUnit;
  }

  if (rawUpdates.portionSize !== undefined) {
    if (
      typeof rawUpdates.portionSize !== 'string' ||
      !VALID_PORTION_SIZES.has(rawUpdates.portionSize as PortionSize)
    ) {
      return { ok: false, error: 'Invalid portion size.' };
    }
    updates.portionSize = rawUpdates.portionSize as PortionSize;
  }

  if (rawUpdates.preparationStyle !== undefined) {
    if (
      typeof rawUpdates.preparationStyle !== 'string' ||
      !VALID_PREP_STYLES.has(rawUpdates.preparationStyle as PreparationStyle)
    ) {
      return { ok: false, error: 'Invalid preparation style.' };
    }
    updates.preparationStyle = rawUpdates.preparationStyle as PreparationStyle;
  }

  if (rawUpdates.customWeightOverrideGrams !== undefined) {
    if (rawUpdates.customWeightOverrideGrams === null) {
      updates.customWeightOverrideGrams = null;
    } else {
      const w = Number(rawUpdates.customWeightOverrideGrams);
      if (!Number.isFinite(w) || w < 1 || w > 10000) {
        return { ok: false, error: 'Custom weight override must be between 1g and 10000g.' };
      }
      updates.customWeightOverrideGrams = w;
    }
  }

  if (rawUpdates.manualOverride !== undefined) {
    if (!isPlainObject(rawUpdates.manualOverride)) {
      return { ok: false, error: 'Manual nutrition override must be an object.' };
    }
    const m = rawUpdates.manualOverride;
    const calories = Number(m.calories);
    const proteinG = Number(m.proteinG);
    const carbsG = Number(m.carbsG);
    const fatG = Number(m.fatG);
    const fiberG = Number(m.fiberG ?? 0);
    if (
      !Number.isFinite(calories) ||
      calories < 0 ||
      calories > 10000 ||
      !Number.isFinite(proteinG) ||
      proteinG < 0 ||
      proteinG > 500 ||
      !Number.isFinite(carbsG) ||
      carbsG < 0 ||
      carbsG > 1000 ||
      !Number.isFinite(fatG) ||
      fatG < 0 ||
      fatG > 500 ||
      !Number.isFinite(fiberG) ||
      fiberG < 0 ||
      fiberG > 300
    ) {
      return { ok: false, error: 'Manual nutrition values are out of valid bounds.' };
    }
    updates.manualOverride = {
      calories,
      proteinG,
      carbsG,
      fatG,
      fiberG,
    };
  }

  return {
    ok: true,
    item: rawItem as unknown as ResolvedFoodItem,
    updates,
  };
}

export interface ValidatedAssistantRecentMessage {
  sender: 'user' | 'assistant';
  content: string;
}

export interface ValidatedAssistantChatPayload {
  question: string;
  conversationId?: string;
  recentMessages: ValidatedAssistantRecentMessage[];
  clientDate?: string;
}

export function validateAssistantChatBody(body: unknown): {
  ok: true;
  payload: ValidatedAssistantChatPayload;
} | {
  ok: false;
  error: string;
} {
  if (!isPlainObject(body)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  if (typeof body.question !== 'string') {
    return { ok: false, error: 'Please enter a fitness or nutrition question.' };
  }

  const question = body.question.trim();
  if (question.length < 2) {
    return { ok: false, error: 'Question must be at least 2 characters.' };
  }
  if (question.length > 1000) {
    return { ok: false, error: 'Question must be 1000 characters or fewer.' };
  }

  let conversationId: string | undefined;
  if (body.conversationId !== undefined) {
    if (
      typeof body.conversationId !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(body.conversationId)
    ) {
      return { ok: false, error: 'Invalid conversationId format.' };
    }
    conversationId = body.conversationId;
  }

  let clientDate: string | undefined;
  if (body.clientDate !== undefined) {
    if (typeof body.clientDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.clientDate)) {
      return { ok: false, error: 'clientDate must be formatted as YYYY-MM-DD.' };
    }
    clientDate = body.clientDate;
  }

  const recentMessages: ValidatedAssistantRecentMessage[] = [];
  if (body.recentMessages !== undefined) {
    if (!Array.isArray(body.recentMessages)) {
      return { ok: false, error: 'recentMessages must be an array.' };
    }
    if (body.recentMessages.length > 12) {
      return { ok: false, error: 'recentMessages cannot exceed 12 items.' };
    }

    for (const rawMsg of body.recentMessages.slice(-8)) {
      if (!isPlainObject(rawMsg)) {
        return { ok: false, error: 'Each recent message must be an object.' };
      }
      if (rawMsg.sender !== 'user' && rawMsg.sender !== 'assistant') {
        return { ok: false, error: 'Message sender must be user or assistant.' };
      }
      if (typeof rawMsg.content !== 'string') {
        return { ok: false, error: 'Message content must be a string.' };
      }
      const trimmed = rawMsg.content.trim();
      if (trimmed.length === 0) continue;
      if (trimmed.length > 6000) {
        return { ok: false, error: 'Each recent message must be 6000 characters or fewer.' };
      }
      recentMessages.push({
        sender: rawMsg.sender,
        content: trimmed.slice(0, 2400),
      });
    }
  }

   return {
    ok: true,
    payload: {
      question,
      conversationId,
      recentMessages,
      clientDate,
    },
  };
}

const RECIPE_BASE_FIELDS = [
  'recipeName',
  'description',
  'foodCategory',
  'ingredients',
  'totalWeightGrams',
  'totalCalories',
  'totalProtein',
  'totalCarbohydrates',
  'totalFat',
  'totalFiber',
  'servingCount',
  'perServingNutrition',
  'preparationMethod',
  'imageUrl',
  'isFavorite',
  'provenanceSummary',
] as const;

const RECIPE_CREATE_ALLOWED_FIELDS = new Set<string>(['id', ...RECIPE_BASE_FIELDS]);
const RECIPE_UPDATE_ALLOWED_FIELDS = new Set<string>([...RECIPE_BASE_FIELDS]);

const RECIPE_INGREDIENT_ALLOWED_FIELDS = new Set<string>([
  'id',
  'query',
  'foodId',
  'foodName',
  'quantity',
  'servingUnit',
  'portionSize',
  'preparationStyle',
  'customWeightOverrideGrams',
  'consumedWeightGrams',
  'weightResolutionNote',
  'calories',
  'proteinG',
  'carbsG',
  'fatG',
  'fiberG',
  'sourceName',
  'sourceReference',
  'dataType',
  'confidence',
  'assumptions',
  'status',
]);

const PER_SERVING_MACRO_LIMITS: Record<string, number> = {
  weightGrams: 25000,
  calories: 15000,
  proteinG: 1000,
  carbsG: 2000,
  fatG: 1000,
  fiberG: 500,
};

const PER_SERVING_ALLOWED_FIELDS = new Set<string>(Object.keys(PER_SERVING_MACRO_LIMITS));

export interface ValidatedRecipeIngredientPayload {
  id: string;
  query: string;
  foodId: string;
  foodName: string;
  quantity: number;
  servingUnit: ServingUnit;
  portionSize: PortionSize;
  preparationStyle: PreparationStyle;
  customWeightOverrideGrams?: number | null;
  consumedWeightGrams: number;
  weightResolutionNote: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sourceName: string;
  sourceReference: string;
  dataType: NutritionDataType;
  confidence: ConfidenceLevel;
  assumptions: string[];
  status: 'matched' | 'unmatched' | 'manual_provided';
}

export interface ValidatedRecipeWritePayload {
  id?: string;
  recipeName: string;
  description: string;
  foodCategory: FoodCategory;
  ingredients: ValidatedRecipeIngredientPayload[];
  totalWeightGrams: number;
  totalCalories: number;
  totalProtein: number;
  totalCarbohydrates: number;
  totalFat: number;
  totalFiber: number;
  servingCount: number;
  perServingNutrition: {
    weightGrams: number;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
  };
  preparationMethod: string;
  imageUrl: string;
  isFavorite: boolean;
  provenanceSummary: RecipeProvenanceSummary;
}

export function validateRecipeWriteBody(
  body: unknown,
  options: { mode?: 'create' | 'update' } = {}
): {
  ok: true;
  payload: ValidatedRecipeWritePayload;
} | {
  ok: false;
  error: string;
} {
  const mode = options.mode ?? 'create';
  if (!isPlainObject(body)) {
    return { ok: false, error: 'Recipe must be a JSON object.' };
  }

  const allowedFields =
    mode === 'create' ? RECIPE_CREATE_ALLOWED_FIELDS : RECIPE_UPDATE_ALLOWED_FIELDS;
  if (!hasOnlyAllowedKeys(body, allowedFields)) {
    return { ok: false, error: 'Recipe contains unsupported or disallowed fields.' };
  }

  let recipeId: string | undefined;
  if (mode === 'create' && body.id !== undefined) {
    const idCheck = validateDocumentId(body.id, 'recipe ID');
    if (!idCheck.ok) {
      return { ok: false, error: idCheck.error };
    }
    recipeId = idCheck.id;
  }

  if (!validString(body.recipeName, 120, 1) || body.recipeName.trim().length === 0) {
    return { ok: false, error: 'Recipe name must be a non-empty string up to 120 characters.' };
  }

  const description = body.description === undefined ? '' : body.description;
  if (!validString(description, 400)) {
    return { ok: false, error: 'Recipe description must be a string up to 400 characters.' };
  }

  if (
    typeof body.foodCategory !== 'string' ||
    !VALID_FOOD_CATEGORIES.has(body.foodCategory as FoodCategory)
  ) {
    return { ok: false, error: 'Invalid recipe food category.' };
  }

  if (!Array.isArray(body.ingredients) || body.ingredients.length > MAX_RECIPE_INGREDIENTS) {
    return {
      ok: false,
      error: `Recipe must contain no more than ${MAX_RECIPE_INGREDIENTS} ingredients.`,
    };
  }

  const sanitizedIngredients: ValidatedRecipeIngredientPayload[] = [];
  for (const ingredient of body.ingredients) {
    if (!isPlainObject(ingredient)) {
      return { ok: false, error: 'Invalid recipe ingredient.' };
    }

    if (!hasOnlyAllowedKeys(ingredient, RECIPE_INGREDIENT_ALLOWED_FIELDS)) {
      return { ok: false, error: 'Ingredient contains unsupported fields.' };
    }

    const query = ingredient.query === undefined ? '' : ingredient.query;
    const foodId =
      ingredient.foodId === undefined || ingredient.foodId === null ? '' : ingredient.foodId;
    const weightResolutionNote =
      ingredient.weightResolutionNote === undefined ? '' : ingredient.weightResolutionNote;
    const sourceName = ingredient.sourceName === undefined ? '' : ingredient.sourceName;
    const sourceReference =
      ingredient.sourceReference === undefined ? '' : ingredient.sourceReference;
    const assumptions = ingredient.assumptions === undefined ? [] : ingredient.assumptions;

    if (
      !validString(ingredient.id, 80, 1) ||
      !validString(query, 120) ||
      !validString(foodId, 80) ||
      !validString(ingredient.foodName, 120) ||
      !validNumber(ingredient.quantity, 5000) ||
      typeof ingredient.servingUnit !== 'string' ||
      !VALID_SERVING_UNITS.has(ingredient.servingUnit) ||
      typeof ingredient.portionSize !== 'string' ||
      !VALID_PORTION_SIZES.has(ingredient.portionSize as PortionSize) ||
      typeof ingredient.preparationStyle !== 'string' ||
      !VALID_PREP_STYLES.has(ingredient.preparationStyle as PreparationStyle) ||
      !validNumber(ingredient.consumedWeightGrams, 50000) ||
      !validString(weightResolutionNote, 180) ||
      !validNumber(ingredient.calories, 50000) ||
      !validNumber(ingredient.proteinG, 2000) ||
      !validNumber(ingredient.carbsG, 4000) ||
      !validNumber(ingredient.fatG, 2000) ||
      !validNumber(ingredient.fiberG, 1000) ||
      !validString(sourceName, 140) ||
      !validString(sourceReference, 200) ||
      typeof ingredient.dataType !== 'string' ||
      !VALID_NUTRITION_DATA_TYPES.has(ingredient.dataType) ||
      typeof ingredient.confidence !== 'string' ||
      !VALID_CONFIDENCE_LEVELS.has(ingredient.confidence) ||
      !Array.isArray(assumptions) ||
      assumptions.length > MAX_RECIPE_ASSUMPTIONS ||
      !assumptions.every((item) => validString(item, 160)) ||
      typeof ingredient.status !== 'string' ||
      !VALID_RECIPE_STATUSES.has(ingredient.status)
    ) {
      return { ok: false, error: 'Recipe contains invalid ingredient data.' };
    }

    let customWeightOverrideGrams: number | null | undefined;
    if (ingredient.customWeightOverrideGrams !== undefined) {
      if (ingredient.customWeightOverrideGrams === null) {
        customWeightOverrideGrams = null;
      } else if (validNumber(ingredient.customWeightOverrideGrams, 50000, 0)) {
        customWeightOverrideGrams = ingredient.customWeightOverrideGrams;
      } else {
        return { ok: false, error: 'Invalid ingredient custom weight override.' };
      }
    }

    const sanitizedIngredient: ValidatedRecipeIngredientPayload = {
      id: ingredient.id,
      query,
      foodId,
      foodName: ingredient.foodName,
      quantity: ingredient.quantity,
      servingUnit: ingredient.servingUnit as ServingUnit,
      portionSize: ingredient.portionSize as PortionSize,
      preparationStyle: ingredient.preparationStyle as PreparationStyle,
      consumedWeightGrams: ingredient.consumedWeightGrams,
      weightResolutionNote,
      calories: ingredient.calories,
      proteinG: ingredient.proteinG,
      carbsG: ingredient.carbsG,
      fatG: ingredient.fatG,
      fiberG: ingredient.fiberG,
      sourceName,
      sourceReference,
      dataType: ingredient.dataType as NutritionDataType,
      confidence: ingredient.confidence as ConfidenceLevel,
      assumptions: [...(assumptions as string[])],
      status: ingredient.status as 'matched' | 'unmatched' | 'manual_provided',
    };
    if (customWeightOverrideGrams !== undefined) {
      sanitizedIngredient.customWeightOverrideGrams = customWeightOverrideGrams;
    }
    sanitizedIngredients.push(sanitizedIngredient);
  }

  if (
    !isPlainObject(body.perServingNutrition) ||
    !hasOnlyAllowedKeys(body.perServingNutrition, PER_SERVING_ALLOWED_FIELDS)
  ) {
    return { ok: false, error: 'Invalid per-serving nutrition object.' };
  }

  for (const [key, max] of Object.entries(PER_SERVING_MACRO_LIMITS)) {
    if (!validNumber(body.perServingNutrition[key], max)) {
      return { ok: false, error: 'Invalid per-serving nutrition values.' };
    }
  }

  const preparationMethod = body.preparationMethod === undefined ? '' : body.preparationMethod;
  const isFavorite = body.isFavorite === undefined ? false : body.isFavorite;

  if (
    !validNumber(body.totalWeightGrams, 50000) ||
    !validNumber(body.totalCalories, 50000) ||
    !validNumber(body.totalProtein, 3000) ||
    !validNumber(body.totalCarbohydrates, 6000) ||
    !validNumber(body.totalFat, 3000) ||
    !validNumber(body.totalFiber, 1500) ||
    !validNumber(body.servingCount, 50, 1) ||
    !validString(preparationMethod, 600) ||
    typeof isFavorite !== 'boolean' ||
    typeof body.provenanceSummary !== 'string' ||
    !VALID_RECIPE_PROVENANCE.has(body.provenanceSummary as RecipeProvenanceSummary)
  ) {
    return { ok: false, error: 'Invalid recipe nutrition or settings.' };
  }

  let sanitizedImageUrl = '';
  if (body.imageUrl !== undefined) {
    if (typeof body.imageUrl !== 'string') {
      return { ok: false, error: 'Recipe image URL must be a string.' };
    }
    const urlCheck = validateExternalHttpsImageUrl(body.imageUrl);
    if (!urlCheck.valid) {
      return { ok: false, error: urlCheck.error || 'Recipe image URL must be a valid HTTPS URL.' };
    }
    sanitizedImageUrl = urlCheck.sanitizedUrl;
  }

  const payload: ValidatedRecipeWritePayload = {
    ...(recipeId ? { id: recipeId } : {}),
    recipeName: body.recipeName.trim(),
    description,
    foodCategory: body.foodCategory as FoodCategory,
    ingredients: sanitizedIngredients,
    totalWeightGrams: body.totalWeightGrams,
    totalCalories: body.totalCalories,
    totalProtein: body.totalProtein,
    totalCarbohydrates: body.totalCarbohydrates,
    totalFat: body.totalFat,
    totalFiber: body.totalFiber,
    servingCount: body.servingCount,
    perServingNutrition: {
      weightGrams: body.perServingNutrition.weightGrams as number,
      calories: body.perServingNutrition.calories as number,
      proteinG: body.perServingNutrition.proteinG as number,
      carbsG: body.perServingNutrition.carbsG as number,
      fatG: body.perServingNutrition.fatG as number,
      fiberG: body.perServingNutrition.fiberG as number,
    },
    preparationMethod,
    imageUrl: sanitizedImageUrl,
    isFavorite,
    provenanceSummary: body.provenanceSummary as RecipeProvenanceSummary,
  };

  return { ok: true, payload };
}

const CONVERSATION_BASE_FIELDS = [
  'title',
  'messages',
  'messageCount',
  'lastQuestionPreview',
  'lastAnswerPreview',
  'sourceIds',
] as const;

const CONVERSATION_CREATE_ALLOWED_FIELDS = new Set<string>(['id', ...CONVERSATION_BASE_FIELDS]);
const CONVERSATION_UPSERT_ALLOWED_FIELDS = new Set<string>([...CONVERSATION_BASE_FIELDS]);

const ASSISTANT_MESSAGE_ALLOWED_FIELDS = new Set<string>([
  'id',
  'sender',
  'content',
  'timestamp',
  'createdAtIso',
  'highlights',
  'sources',
  'noRelevantKnowledge',
]);

const RAG_SOURCE_ALLOWED_FIELDS = new Set<string>([
  'id',
  'docId',
  'title',
  'section',
  'category',
  'organization',
  'reference',
  'publicationYear',
  'excerpt',
  'relevanceScore',
]);

export interface ValidatedRagSourcePayload {
  id: string;
  docId: string;
  title: string;
  section: string;
  category: string;
  organization: string;
  reference: string;
  publicationYear: string;
  excerpt: string;
  relevanceScore: number;
}

export interface ValidatedAssistantMessagePayload {
  id: string;
  sender: 'user' | 'assistant';
  content: string;
  timestamp: string;
  createdAtIso: string;
  highlights: string[];
  sources: ValidatedRagSourcePayload[];
  noRelevantKnowledge: boolean;
}

export interface ValidatedAssistantConversationPayload {
  id?: string;
  title: string;
  messages: ValidatedAssistantMessagePayload[];
  messageCount: number;
  lastQuestionPreview: string;
  lastAnswerPreview: string;
  sourceIds: string[];
}

export function validateAssistantConversationWriteBody(
  body: unknown,
  options: { mode?: 'create' | 'upsert' } = {}
): {
  ok: true;
  payload: ValidatedAssistantConversationPayload;
} | {
  ok: false;
  error: string;
} {
  const mode = options.mode ?? 'upsert';
  if (!isPlainObject(body)) {
    return { ok: false, error: 'Conversation must be a JSON object.' };
  }

  const allowedFields =
    mode === 'create' ? CONVERSATION_CREATE_ALLOWED_FIELDS : CONVERSATION_UPSERT_ALLOWED_FIELDS;
  if (!hasOnlyAllowedKeys(body, allowedFields)) {
    return { ok: false, error: 'Conversation contains unsupported or disallowed fields.' };
  }

  let conversationId: string | undefined;
  if (mode === 'create' && body.id !== undefined) {
    const idCheck = validateDocumentId(body.id, 'conversation ID');
    if (!idCheck.ok) {
      return { ok: false, error: idCheck.error };
    }
    conversationId = idCheck.id;
  }

  const rawTitle = body.title === undefined ? 'Fitness Coaching Chat' : body.title;
  if (!validString(rawTitle, 120)) {
    return { ok: false, error: 'Conversation title must be a string up to 120 characters.' };
  }
  const title = redactSensitiveChatPii(rawTitle.trim() || 'Fitness Coaching Chat').slice(0, 120);

  if (!Array.isArray(body.messages) || body.messages.length > MAX_ASSISTANT_MESSAGES) {
    return {
      ok: false,
      error: `Conversation cannot exceed ${MAX_ASSISTANT_MESSAGES} messages.`,
    };
  }

  if (body.messageCount !== undefined) {
    if (
      !validNumber(body.messageCount, MAX_ASSISTANT_MESSAGES, 0) ||
      !Number.isInteger(body.messageCount)
    ) {
      return { ok: false, error: 'Invalid conversation messageCount.' };
    }
  }

  if (body.lastQuestionPreview !== undefined && !validString(body.lastQuestionPreview, 180)) {
    return { ok: false, error: 'lastQuestionPreview must be a string up to 180 characters.' };
  }

  if (body.lastAnswerPreview !== undefined && !validString(body.lastAnswerPreview, 200)) {
    return { ok: false, error: 'lastAnswerPreview must be a string up to 200 characters.' };
  }

  let validatedSourceIds: string[] | undefined;
  if (body.sourceIds !== undefined) {
    if (!Array.isArray(body.sourceIds) || body.sourceIds.length > MAX_CONVERSATION_SOURCE_IDS) {
      return {
        ok: false,
        error: `Conversation sourceIds cannot exceed ${MAX_CONVERSATION_SOURCE_IDS} items.`,
      };
    }
    validatedSourceIds = [];
    for (const sourceId of body.sourceIds) {
      if (typeof sourceId !== 'string' || !SOURCE_ID_PATTERN.test(sourceId)) {
        return { ok: false, error: 'Conversation contains an invalid source ID.' };
      }
      if (!validatedSourceIds.includes(sourceId)) {
        validatedSourceIds.push(sourceId);
      }
    }
  }

  const sanitizedMessages: ValidatedAssistantMessagePayload[] = [];
  for (const rawMsg of body.messages) {
    if (!isPlainObject(rawMsg)) {
      return { ok: false, error: 'Each conversation message must be an object.' };
    }
    if (!hasOnlyAllowedKeys(rawMsg, ASSISTANT_MESSAGE_ALLOWED_FIELDS)) {
      return { ok: false, error: 'Conversation message contains unsupported fields.' };
    }
    if (!validString(rawMsg.id, 80, 1)) {
      return { ok: false, error: 'Each message must include a valid id.' };
    }
    if (rawMsg.sender !== 'user' && rawMsg.sender !== 'assistant') {
      return { ok: false, error: 'Message sender must be user or assistant.' };
    }
    if (!validString(rawMsg.content, 3600)) {
      return { ok: false, error: 'Message content must be a string up to 3600 characters.' };
    }
    const timestamp = rawMsg.timestamp === undefined ? '' : rawMsg.timestamp;
    if (!validString(timestamp, 32)) {
      return { ok: false, error: 'Message timestamp must be a string up to 32 characters.' };
    }

    let createdAtIso = new Date().toISOString();
    if (rawMsg.createdAtIso !== undefined) {
      if (!validString(rawMsg.createdAtIso, 40) || Number.isNaN(Date.parse(rawMsg.createdAtIso))) {
        return { ok: false, error: 'Message createdAtIso must be a valid ISO timestamp string.' };
      }
      createdAtIso = rawMsg.createdAtIso;
    }

    const rawHighlights = rawMsg.highlights === undefined ? [] : rawMsg.highlights;
    if (!Array.isArray(rawHighlights) || rawHighlights.length > MAX_MESSAGE_HIGHLIGHTS) {
      return {
        ok: false,
        error: `Message highlights cannot exceed ${MAX_MESSAGE_HIGHLIGHTS} items.`,
      };
    }
    const highlights: string[] = [];
    for (const h of rawHighlights) {
      if (!validString(h, 200)) {
        return { ok: false, error: 'Each message highlight must be a string up to 200 characters.' };
      }
      if (h.length > 0) {
        highlights.push(redactSensitiveChatPii(h).slice(0, 200));
      }
    }

    const rawSources = rawMsg.sources === undefined ? [] : rawMsg.sources;
    if (!Array.isArray(rawSources) || rawSources.length > MAX_MESSAGE_SOURCES) {
      return {
        ok: false,
        error: `Message sources cannot exceed ${MAX_MESSAGE_SOURCES} items.`,
      };
    }
    const sources: ValidatedRagSourcePayload[] = [];
    for (const rawSource of rawSources) {
      if (!isPlainObject(rawSource)) {
        return { ok: false, error: 'Each RAG source snippet must be an object.' };
      }
      if (!hasOnlyAllowedKeys(rawSource, RAG_SOURCE_ALLOWED_FIELDS)) {
        return { ok: false, error: 'RAG source snippet contains unsupported fields.' };
      }
      if (typeof rawSource.id !== 'string' || !SOURCE_ID_PATTERN.test(rawSource.id)) {
        return { ok: false, error: 'RAG source snippet contains an invalid id.' };
      }
      const docId = rawSource.docId === undefined ? '' : rawSource.docId;
      const section = rawSource.section === undefined ? '' : rawSource.section;
      const organization = rawSource.organization === undefined ? '' : rawSource.organization;
      const reference = rawSource.reference === undefined ? '' : rawSource.reference;
      const publicationYear =
        rawSource.publicationYear === undefined ? '' : rawSource.publicationYear;
      const relevanceScore = rawSource.relevanceScore === undefined ? 0 : rawSource.relevanceScore;

      if (
        !validString(docId, 80) ||
        !validString(rawSource.title, 160) ||
        !validString(section, 120) ||
        !validString(rawSource.category, 60) ||
        !validString(organization, 100) ||
        !validString(reference, 260) ||
        !validString(publicationYear, 12) ||
        !validString(rawSource.excerpt, 260) ||
        !validNumber(relevanceScore, 1, 0)
      ) {
        return { ok: false, error: 'RAG source snippet contains invalid field values.' };
      }

      sources.push({
        id: rawSource.id,
        docId,
        title: rawSource.title,
        section,
        category: rawSource.category,
        organization,
        reference,
        publicationYear,
        excerpt: rawSource.excerpt,
        relevanceScore,
      });
    }

    const noRelevantKnowledge =
      rawMsg.noRelevantKnowledge === undefined ? false : rawMsg.noRelevantKnowledge;
    if (typeof noRelevantKnowledge !== 'boolean') {
      return { ok: false, error: 'Message noRelevantKnowledge must be a boolean.' };
    }

    sanitizedMessages.push({
      id: rawMsg.id,
      sender: rawMsg.sender,
      content: redactSensitiveChatPii(rawMsg.content).slice(0, 3600),
      timestamp,
      createdAtIso,
      highlights,
      sources,
      noRelevantKnowledge,
    });
  }

  const lastQuestion = [...sanitizedMessages].reverse().find((m) => m.sender === 'user');
  const lastAssistant = [...sanitizedMessages].reverse().find((m) => m.sender === 'assistant');

  const derivedSourceIds = Array.from(
    new Set(
      sanitizedMessages
        .flatMap((m) => m.sources)
        .map((s) => s.id)
        .filter(Boolean)
    )
  ).slice(0, MAX_CONVERSATION_SOURCE_IDS);

  const payload: ValidatedAssistantConversationPayload = {
    ...(conversationId ? { id: conversationId } : {}),
    title,
    messages: sanitizedMessages,
    messageCount: sanitizedMessages.length,
    lastQuestionPreview: redactSensitiveChatPii(lastQuestion?.content ?? '').slice(0, 180),
    lastAnswerPreview: redactSensitiveChatPii(lastAssistant?.content ?? '').slice(0, 200),
    sourceIds: validatedSourceIds ?? derivedSourceIds,
  };

  return { ok: true, payload };
}
