import {
  ConfidenceLevel,
  FoodCategory,
  NutritionDataType,
  PortionSize,
  PreparationStyle,
  ServingUnit,
} from './nutritionRag';

export interface ManualIngredientNutrition {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

export interface RecipeIngredient {
  id: string;
  query: string;
  foodId: string | null;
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
  manualNutrition?: ManualIngredientNutrition;
}

export interface RecipeMacroTotals {
  weightGrams: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

export type RecipeProvenanceSummary =
  | 'verified_records'
  | 'standard_estimates'
  | 'mixed_verified_and_estimates'
  | 'includes_user_provided'
  | 'incomplete_unmatched';

export interface UserRecipe {
  id: string;
  userId: string;
  recipeName: string;
  description: string;
  foodCategory: FoodCategory;
  ingredients: RecipeIngredient[];
  totalWeightGrams: number;
  totalCalories: number;
  totalProtein: number;
  totalCarbohydrates: number;
  totalFat: number;
  totalFiber: number;
  servingCount: number;
  perServingNutrition: RecipeMacroTotals;
  preparationMethod: string;
  imageUrl?: string;
  isFavorite: boolean;
  provenanceSummary: RecipeProvenanceSummary;
  createdAt: string;
  updatedAt: string;
}

export interface RecipeDraftInput {
  recipeName: string;
  description: string;
  foodCategory: FoodCategory;
  servingCount: number;
  preparationMethod: string;
  imageUrl?: string;
  isFavorite?: boolean;
  ingredients: RecipeIngredient[];
}
