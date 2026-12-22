import { MealSlot } from './fitness';

export type FoodCategory =
  | 'South Indian Breakfast'
  | 'Indian Meals'
  | 'Protein Foods'
  | 'Snacks'
  | 'Beverages'
  | 'International Foods';

export type ServingUnit =
  | 'g'
  | 'kg'
  | 'ml'
  | 'piece'
  | 'cup'
  | 'tbsp'
  | 'tsp'
  | 'bowl'
  | 'plate'
  | 'glass'
  | 'scoop';

export type PortionSize = 'small' | 'medium' | 'large' | 'half';

export type PreparationStyle = 'homemade' | 'standard' | 'restaurant';

export type CookedState = 'cooked' | 'raw' | 'prepared_beverage' | 'ready_to_eat';

export type NutritionDataType =
  | 'verified_composition'
  | 'standard_recipe_estimate'
  | 'user_recipe'
  | 'approximate_estimate';

export type ConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW';

export interface FoodNutritionRecord {
  foodId: string;
  foodName: string;
  alternativeNames: string[];
  languageAliases: string[];
  foodCategory: FoodCategory;
  region: string;
  preparationMethod: string;
  cookedState: CookedState;
  servingDescription: string;
  servingWeightGrams: number;
  defaultUnit: ServingUnit;
  /** Verified/documented gram weights per unit specifically for this food */
  unitWeightsGrams: Partial<Record<ServingUnit, number>>;
  /** Food-specific density in g/ml for liquids, curries, chutneys, and beverages */
  densityGPerMl?: number;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbohydratesPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
  sourceName: string;
  sourceReference: string;
  sourceVersion: string;
  dataType: NutritionDataType;
  confidence: ConfidenceLevel;
  lastVerified: string;
  assumptions: string[];
  /** Related preparation variants (never auto-merged) for easy user disambiguation */
  relatedFoodIds?: string[];
  /** Whether cooking oil / restaurant style materially shifts calories */
  oilSensitive?: boolean;
}

export interface ExtractedFoodEntity {
  rawPhrase: string;
  foodName: string;
  normalizedQuery: string;
  quantity: number | null;
  servingUnit: ServingUnit | null;
  portionSize: PortionSize | null;
  preparationMethod: string | null;
  preparationStyle: PreparationStyle | null;
  cookedStateHint: CookedState | null;
  isAmbiguous: boolean;
  clarificationQuestion: string | null;
}

export interface DeterministicMacros {
  consumedWeightGrams: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

export interface ResolvedFoodItem {
  tempId: string;
  rawPhrase: string;
  status: 'matched' | 'ambiguous' | 'unmatched';
  matchedRecord: FoodNutritionRecord | null;
  alternativeMatches: FoodNutritionRecord[];
  foodName: string;
  normalizedFoodName: string;
  quantity: number;
  servingUnit: ServingUnit;
  portionSize: PortionSize;
  preparationStyle: PreparationStyle;
  /** Exact weight in grams resolved by the portion engine (can be overridden by user) */
  consumedWeightGrams: number;
  customWeightOverrideGrams?: number | null;
  weightResolutionNote: string;
  portionAssumed: boolean;
  macros: DeterministicMacros;
  sourceName: string;
  sourceReference: string;
  sourceVersion: string;
  dataType: NutritionDataType;
  confidence: ConfidenceLevel;
  assumptions: string[];
  clarificationQuestions: string[];
  matchScore: number;
  /** Editable manual nutrition fallback for unmatched foods */
  manualOverride?: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
  };
}

export interface NutritionParseResponse {
  originalInput: string;
  mealSlot: MealSlot;
  parserMode: 'gemini' | 'direct_search';
  assistantNote: string;
  items: ResolvedFoodItem[];
  totals: DeterministicMacros;
}

export interface NutritionProvenanceMeta {
  foodId?: string;
  normalizedFoodName?: string;
  servingUnit?: ServingUnit;
  servingWeightGrams?: number;
  fiberG?: number;
  sourceName?: string;
  sourceReference?: string;
  dataType?: NutritionDataType;
  confidence?: ConfidenceLevel;
  assumptions?: string[];
  loggedAt?: string;
}
