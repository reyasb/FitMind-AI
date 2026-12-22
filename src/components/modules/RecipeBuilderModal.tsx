import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { INDIAN_FOOD_KNOWLEDGE_BASE } from '../../data/indianFoodKnowledgeBase';
import { ALL_SERVING_UNITS, searchFoodKnowledgeBase } from '../../lib/nutritionRagEngine';
import {
  sanitizeClientRecipeImage,
  validateExternalHttpsImageUrl,
} from '../../lib/urlValidation';
import { compressLocalImageFile } from '../../lib/localImageHelper';
import {
  calculateRecipeNutrition,
  hydrateRecipeBlueprint,
  provenanceSummaryLabel,
  recalculateRecipeIngredient,
  resolveRecipeIngredient,
  STARTER_RECIPE_BLUEPRINTS,
} from '../../lib/recipeNutritionEngine';
import {
  FoodCategory,
  FoodNutritionRecord,
  PortionSize,
  PreparationStyle,
  ServingUnit,
} from '../../types/nutritionRag';
import { RecipeDraftInput, RecipeIngredient, UserRecipe } from '../../types/recipeLibrary';
import { Modal } from '../ui/Primitives';

interface RecipeBuilderModalProps {
  open: boolean;
  editingRecipe: UserRecipe | null;
  onClose: () => void;
  onSave: (draft: RecipeDraftInput, editingRecipeId?: string) => Promise<void>;
}

const FOOD_CATEGORIES: FoodCategory[] = [
  'South Indian Breakfast',
  'Indian Meals',
  'Protein Foods',
  'Snacks',
  'Beverages',
  'International Foods',
];

const PORTION_SIZES: Array<{ value: PortionSize; label: string }> = [
  { value: 'half', label: 'Half (0.5×)' },
  { value: 'small', label: 'Small (0.75×)' },
  { value: 'medium', label: 'Medium (1×)' },
  { value: 'large', label: 'Large (1.3×)' },
];

const PREP_STYLES: Array<{ value: PreparationStyle; label: string }> = [
  { value: 'homemade', label: 'Homemade' },
  { value: 'standard', label: 'Standard' },
  { value: 'restaurant', label: 'Restaurant' },
];

export const RecipeBuilderModal: React.FC<RecipeBuilderModalProps> = ({
  open,
  editingRecipe,
  onClose,
  onSave,
}) => {
  const [recipeName, setRecipeName] = useState('');
  const [description, setDescription] = useState('');
  const [foodCategory, setFoodCategory] = useState<FoodCategory>('Indian Meals');
  const [servingCount, setServingCount] = useState<number>(2);
  const [preparationMethod, setPreparationMethod] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>([]);

  // Ingredient search / add controls
  const [ingredientSearch, setIngredientSearch] = useState('');
  const [addQty, setAddQty] = useState<number>(1);
  const [addUnit, setAddUnit] = useState<ServingUnit>('g');
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setIsProcessingImage(false);
    setIngredientSearch('');
    setSelectedCandidateId('');
    setAddQty(100);
    setAddUnit('g');
    if (editingRecipe) {
      setRecipeName(editingRecipe.recipeName);
      setDescription(editingRecipe.description);
      setFoodCategory(editingRecipe.foodCategory);
      setServingCount(editingRecipe.servingCount);
      setPreparationMethod(editingRecipe.preparationMethod);
      setImageUrl(editingRecipe.imageUrl || '');
      setIngredients(editingRecipe.ingredients);
    } else {
      setRecipeName('');
      setDescription('');
      setFoodCategory('Indian Meals');
      setServingCount(2);
      setPreparationMethod('');
      setImageUrl('');
      setIngredients([]);
    }
  }, [open, editingRecipe]);

  const kbMatches = useMemo(() => {
    const q = ingredientSearch.trim();
    if (!q) return INDIAN_FOOD_KNOWLEDGE_BASE.slice(0, 8);
    return searchFoodKnowledgeBase(q, undefined, 8).map((c) => c.record);
  }, [ingredientSearch]);

  const liveCalc = useMemo(
    () => calculateRecipeNutrition(ingredients, servingCount),
    [ingredients, servingCount]
  );

  const provenanceMeta = provenanceSummaryLabel(liveCalc.provenanceSummary);
  const hasUnmatched = liveCalc.validatedIngredients.some((i) => i.status === 'unmatched');

  const handlePickKbRecord = (rec: FoodNutritionRecord) => {
    setSelectedCandidateId(rec.foodId);
    setIngredientSearch(rec.foodName);
    setAddUnit(rec.defaultUnit);
    setAddQty(
      rec.defaultUnit === 'g' || rec.defaultUnit === 'ml' ? rec.servingWeightGrams : 1
    );
  };

  const handleAddIngredientFromSearch = () => {
    const q = ingredientSearch.trim();
    if (!q && !selectedCandidateId) return;

    const { ingredient } = resolveRecipeIngredient({
      query: q,
      foodId: selectedCandidateId || null,
      quantity: addQty,
      servingUnit: addUnit,
    });

    setIngredients((prev) => [...prev, ingredient]);
    setIngredientSearch('');
    setSelectedCandidateId('');
    setAddQty(100);
    setAddUnit('g');
    setFormError(null);
  };

  const handleQuickAddRecord = (rec: FoodNutritionRecord) => {
    const unit = rec.defaultUnit;
    const qty = unit === 'g' || unit === 'ml' ? rec.servingWeightGrams : 1;
    const { ingredient } = resolveRecipeIngredient({
      query: rec.foodName,
      foodId: rec.foodId,
      quantity: qty,
      servingUnit: unit,
    });
    setIngredients((prev) => [...prev, ingredient]);
    setIngredientSearch('');
    setSelectedCandidateId('');
    setFormError(null);
  };

  const handleUpdateIngredient = (
    ingId: string,
    updates: Parameters<typeof recalculateRecipeIngredient>[1]
  ) => {
    setIngredients((prev) =>
      prev.map((ing) => (ing.id === ingId ? recalculateRecipeIngredient(ing, updates) : ing))
    );
  };

  const handleRemoveIngredient = (ingId: string) => {
    setIngredients((prev) => prev.filter((ing) => ing.id !== ingId));
  };

  const handleApplyBlueprint = (blueprintKey: string) => {
    const bp = STARTER_RECIPE_BLUEPRINTS.find((b) => b.key === blueprintKey);
    if (!bp) return;
    const hydrated = hydrateRecipeBlueprint(bp);
    setRecipeName(hydrated.recipeName);
    setDescription(hydrated.description);
    setFoodCategory(hydrated.foodCategory);
    setServingCount(hydrated.servingCount);
    setPreparationMethod(hydrated.preparationMethod);
    setIngredients(hydrated.ingredients);
    setFormError(null);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsProcessingImage(true);
    setFormError(null);
    try {
      const compressed = await compressLocalImageFile(file, {
        maxDimension: 480,
        quality: 0.78,
      });
      setImageUrl(compressed.dataUrl);
    } catch (err) {
      setFormError(
        err instanceof Error && err.message
          ? err.message
          : 'Please select a valid JPEG, PNG, or WebP image.'
      );
    } finally {
      setIsProcessingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || isProcessingImage) return;
    if (!recipeName.trim()) {
      setFormError('Please enter a recipe name.');
      return;
    }
    if (ingredients.length === 0) {
      setFormError('Add at least one ingredient so FitMind can calculate recipe nutrition.');
      return;
    }
    if (hasUnmatched) {
      setFormError(
        'One or more ingredients are unmatched. Pick a food from the knowledge base, provide manual nutrition values, or remove unmatched ingredients.'
      );
      return;
    }

    const trimmedImage = imageUrl.trim();
    let finalImageUrl = trimmedImage;
    if (trimmedImage && !trimmedImage.startsWith('data:image/')) {
      const urlCheck = validateExternalHttpsImageUrl(trimmedImage);
      if (!urlCheck.valid) {
        setFormError(urlCheck.error || 'Only secure HTTPS image URLs (https://) are allowed.');
        return;
      }
      finalImageUrl = urlCheck.sanitizedUrl;
    }

    setIsSaving(true);
    setFormError(null);
    try {
      await onSave(
        {
          recipeName: recipeName.trim(),
          description: description.trim(),
          foodCategory,
          servingCount: Math.max(1, Number(servingCount) || 1),
          preparationMethod: preparationMethod.trim(),
          imageUrl: finalImageUrl,
          isFavorite: editingRecipe?.isFavorite ?? false,
          ingredients: liveCalc.validatedIngredients,
        },
        editingRecipe?.id
      );
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingRecipe ? `Edit Recipe: ${editingRecipe.recipeName}` : 'Create Custom Recipe'}
      subtitle="Every ingredient is resolved deterministically through FitMind's verified RAG nutrition engine."
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5 max-h-[76vh] overflow-y-auto pr-1">
        {/* Starter Recipe Blueprints (Calculated Live via RAG) */}
        {!editingRecipe && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-[#A0A89D] flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#B6F23A]" />
              Quick-start recipe examples (live RAG calculation — fully editable):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {STARTER_RECIPE_BLUEPRINTS.map((bp) => (
                <button
                  key={bp.key}
                  type="button"
                  onClick={() => handleApplyBlueprint(bp.key)}
                  className="rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-1 text-[11px] text-[#A0A89D] hover:border-[#B6F23A]/50 hover:text-[#F5F7F2] transition-colors"
                >
                  {bp.recipeName}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Core Recipe Metadata */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <label className="sm:col-span-6 space-y-1">
            <span className="text-xs text-[#A0A89D]">Recipe Name *</span>
            <input
              type="text"
              required
              maxLength={120}
              value={recipeName}
              onChange={(e) => setRecipeName(e.target.value)}
              placeholder="e.g., Homemade Dosa Tiffin or Peanut Banana Shake"
              className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2] placeholder:text-[#6F796F] focus:border-[#B6F23A]/50 focus:outline-none"
            />
          </label>

          <label className="sm:col-span-4 space-y-1">
            <span className="text-xs text-[#A0A89D]">Food Category</span>
            <select
              value={foodCategory}
              onChange={(e) => setFoodCategory(e.target.value as FoodCategory)}
              className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
            >
              {FOOD_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="sm:col-span-2 space-y-1">
            <span className="text-xs text-[#A0A89D]">Servings *</span>
            <input
              type="number"
              min={1}
              max={50}
              step="0.5"
              value={servingCount}
              onChange={(e) => setServingCount(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 font-mono text-xs text-[#F5F7F2]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-xs text-[#A0A89D]">Recipe Description</span>
            <textarea
              rows={2}
              maxLength={400}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description of taste, meal timing, or nutrition goal..."
              className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2] placeholder:text-[#6F796F] focus:border-[#B6F23A]/50 focus:outline-none resize-none"
            />
          </label>

          <label className="space-y-1">
            <span className="text-xs text-[#A0A89D]">Preparation Method</span>
            <textarea
              rows={2}
              maxLength={600}
              value={preparationMethod}
              onChange={(e) => setPreparationMethod(e.target.value)}
              placeholder="Cooking steps (e.g., steam 12 min, sauté with 1 tsp oil, blend 45 sec)..."
              className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2] placeholder:text-[#6F796F] focus:border-[#B6F23A]/50 focus:outline-none resize-none"
            />
          </label>
        </div>

        {/* Optional Recipe Image (Local-Only Thumbnail or External HTTPS URL) */}
        <div className="rounded-xl border border-[rgba(182,242,58,0.12)] bg-[#0C100D] p-3 space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            {sanitizeClientRecipeImage(imageUrl) ? (
              <div className="relative h-14 w-14 rounded-lg overflow-hidden border border-[rgba(182,242,58,0.2)] shrink-0">
                <img
                  src={sanitizeClientRecipeImage(imageUrl)}
                  alt={recipeName || 'Recipe preview'}
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  aria-label="Remove recipe image"
                  className="absolute top-0.5 right-0.5 rounded bg-black/75 p-0.5 text-white hover:text-rose-300"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-dashed border-[rgba(182,242,58,0.2)] bg-[#121713] text-[#6F796F] shrink-0">
                <ImagePlus className="h-5 w-5" />
              </div>
            )}
            <div className="flex-1 min-w-[200px] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#A0A89D]">
                  Optional Recipe Image (Leave blank for text-only, add local thumbnail, or paste HTTPS URL)
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="url"
                  value={imageUrl.startsWith('data:') ? '' : imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://example.com/recipe.jpg (optional)"
                  className="flex-1 min-w-[160px] rounded-lg border border-[rgba(182,242,58,0.14)] bg-[#121713] px-2.5 py-1.5 text-xs text-[#F5F7F2] placeholder:text-[#6F796F]"
                />
                <label
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[rgba(182,242,58,0.2)] bg-[#171E18] px-3 py-1.5 text-xs font-semibold text-[#F5F7F2] hover:border-[#B6F23A]/50 ${
                    isProcessingImage ? 'opacity-60 pointer-events-none' : ''
                  }`}
                >
                  {isProcessingImage ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B6F23A]" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <ImagePlus className="h-3.5 w-3.5 text-[#B6F23A]" />
                      Local Photo
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={isProcessingImage}
                    onChange={(e) => void handleImageUpload(e)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Dynamic Ingredient Picker (Reuses Indian & Global RAG KB) */}
        <div className="rounded-2xl border border-[rgba(182,242,58,0.18)] bg-[#0C100D] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-[#F5F7F2]">
              Add Ingredients (Matched Against Verified RAG Knowledge Base)
            </h3>
            <span className="text-[11px] text-[#6F796F]">
              Supports English, Tamil (தோசை, பால், முட்டை) &amp; custom items
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="sm:col-span-6 relative">
              <Search className="h-3.5 w-3.5 text-[#6F796F] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={ingredientSearch}
                onChange={(e) => {
                  setIngredientSearch(e.target.value);
                  setSelectedCandidateId('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddIngredientFromSearch();
                  }
                }}
                placeholder="Search milk, banana, paneer, dosa, rice, soya chunks..."
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#121713] pl-8 pr-3 py-2 text-xs text-[#F5F7F2] placeholder:text-[#6F796F] focus:border-[#B6F23A]/50 focus:outline-none"
              />
            </div>

            <input
              type="number"
              aria-label="Ingredient quantity"
              min="0.1"
              max="5000"
              step="0.5"
              value={addQty}
              onChange={(e) => setAddQty(Math.max(0.1, Number(e.target.value) || 1))}
              className="sm:col-span-2 rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#121713] px-2.5 py-2 font-mono text-xs text-[#F5F7F2]"
            />

            <select
              aria-label="Ingredient serving unit"
              value={addUnit}
              onChange={(e) => setAddUnit(e.target.value as ServingUnit)}
              className="sm:col-span-2 rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#121713] px-2.5 py-2 text-xs text-[#F5F7F2]"
            >
              {ALL_SERVING_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleAddIngredientFromSearch}
              disabled={!ingredientSearch.trim() && !selectedCandidateId}
              className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-[#B6F23A] px-3 py-2 text-xs font-bold text-[#080A08] hover:bg-[#c5f85a] disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>

          {/* Search Suggestions Strip */}
          {kbMatches.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {kbMatches.slice(0, 6).map((rec) => (
                <button
                  key={rec.foodId}
                  type="button"
                  onClick={() =>
                    ingredientSearch.trim()
                      ? handlePickKbRecord(rec)
                      : handleQuickAddRecord(rec)
                  }
                  className={`rounded-lg border px-2.5 py-1 text-[11px] transition-colors ${
                    selectedCandidateId === rec.foodId
                      ? 'border-[#B6F23A] bg-[#B6F23A]/15 text-[#B6F23A]'
                      : 'border-[rgba(182,242,58,0.12)] bg-[#121713] text-[#A0A89D] hover:border-[#B6F23A]/40 hover:text-[#F5F7F2]'
                  }`}
                >
                  + {rec.foodName}{' '}
                  <span className="font-mono text-[#6F796F]">
                    ({rec.caloriesPer100g} kcal/100g)
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Active Ingredient List */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-[#F5F7F2]">
              Recipe Ingredients ({liveCalc.validatedIngredients.length})
            </h3>
            <span
              className={`rounded-md border px-2 py-0.5 text-[10px] font-mono ${
                provenanceMeta.tone === 'high'
                  ? 'border-[#B6F23A]/35 bg-[#B6F23A]/15 text-[#B6F23A]'
                  : provenanceMeta.tone === 'low'
                  ? 'border-rose-500/35 bg-rose-500/15 text-rose-300'
                  : 'border-amber-500/35 bg-amber-500/15 text-amber-300'
              }`}
            >
              {provenanceMeta.label}
            </span>
          </div>

          {liveCalc.validatedIngredients.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[rgba(182,242,58,0.16)] bg-[#0C100D] p-5 text-center text-xs text-[#6F796F]">
              No ingredients added yet. Search above or click a quick-start recipe example.
            </div>
          ) : (
            <div className="space-y-2.5">
              {liveCalc.validatedIngredients.map((ing) => {
                const isWeightUnit =
                  ing.servingUnit === 'g' ||
                  ing.servingUnit === 'kg' ||
                  ing.servingUnit === 'ml';
                const suggestionsForUnmatched =
                  ing.status === 'unmatched'
                    ? searchFoodKnowledgeBase(ing.query || ing.foodName, undefined, 4).map(
                        (c) => c.record
                      )
                    : [];

                return (
                  <div
                    key={ing.id}
                    className="rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-[#F5F7F2]">
                            {ing.foodName}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-mono font-semibold ${
                              ing.status === 'unmatched'
                                ? 'bg-rose-500/15 text-rose-300'
                                : ing.dataType === 'verified_composition'
                                ? 'bg-[#B6F23A]/15 text-[#B6F23A]'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {ing.status === 'unmatched'
                              ? 'UNMATCHED'
                              : ing.status === 'manual_provided'
                              ? 'USER PROVIDED'
                              : ing.dataType === 'verified_composition'
                              ? 'VERIFIED USDA'
                              : 'STANDARD ESTIMATE'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#A0A89D]">
                          {ing.weightResolutionNote} ·{' '}
                          <span className="text-[#6F796F]">{ing.sourceName}</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right font-mono tabular-nums">
                          <p className="text-xs font-bold text-[#B6F23A]">{ing.calories} kcal</p>
                          <p className="text-[10px] text-[#A0A89D]">
                            {ing.proteinG}g P · {ing.carbsG}g C · {ing.fatG}g F · {ing.fiberG}g Fib
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveIngredient(ing.id)}
                          aria-label={`Remove ${ing.foodName}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.14)] bg-[#121713] text-[#A0A89D] hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {ing.foodId ? (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-[#6F796F]">Qty</span>
                          <input
                            type="number"
                            min="0.1"
                            max="5000"
                            step={isWeightUnit ? '10' : '0.5'}
                            value={ing.quantity}
                            onChange={(e) =>
                              handleUpdateIngredient(ing.id, {
                                quantity: Math.max(0.1, Number(e.target.value) || 0.1),
                              })
                            }
                            className="w-full rounded-lg border border-[rgba(182,242,58,0.14)] bg-[#121713] px-2 py-1 font-mono text-xs text-[#F5F7F2]"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-[#6F796F]">Unit</span>
                          <select
                            value={ing.servingUnit}
                            onChange={(e) =>
                              handleUpdateIngredient(ing.id, {
                                servingUnit: e.target.value as ServingUnit,
                              })
                            }
                            className="w-full rounded-lg border border-[rgba(182,242,58,0.14)] bg-[#121713] px-2 py-1 text-xs text-[#F5F7F2]"
                          >
                            {ALL_SERVING_UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-[#6F796F]">Portion</span>
                          <select
                            value={ing.portionSize}
                            disabled={isWeightUnit}
                            onChange={(e) =>
                              handleUpdateIngredient(ing.id, {
                                portionSize: e.target.value as PortionSize,
                              })
                            }
                            className="w-full rounded-lg border border-[rgba(182,242,58,0.14)] bg-[#121713] px-2 py-1 text-xs text-[#F5F7F2] disabled:opacity-45"
                          >
                            {PORTION_SIZES.map((p) => (
                              <option key={p.value} value={p.value}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-[#6F796F]">Style</span>
                          <select
                            value={ing.preparationStyle}
                            onChange={(e) =>
                              handleUpdateIngredient(ing.id, {
                                preparationStyle: e.target.value as PreparationStyle,
                              })
                            }
                            className="w-full rounded-lg border border-[rgba(182,242,58,0.14)] bg-[#121713] px-2 py-1 text-xs text-[#F5F7F2]"
                          >
                            {PREP_STYLES.map((s) => (
                              <option key={s.value} value={s.value}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    ) : (
                      /* Unmatched or Manual Ingredient Nutrition Inputs */
                      <div className="space-y-2 rounded-lg border border-amber-500/20 bg-[#121713] p-2.5">
                        <p className="text-[11px] text-amber-200 flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                          Enter verified package nutrition for this ingredient or link a KB match:
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                          {(
                            [
                              ['calories', 'Calories'],
                              ['proteinG', 'Protein (g)'],
                              ['carbsG', 'Carbs (g)'],
                              ['fatG', 'Fat (g)'],
                              ['fiberG', 'Fiber (g)'],
                            ] as const
                          ).map(([field, label]) => (
                            <label key={field} className="space-y-0.5">
                              <span className="text-[10px] text-[#A0A89D]">{label}</span>
                              <input
                                type="number"
                                min={0}
                                step="0.5"
                                value={ing.manualNutrition?.[field] ?? ing[field]}
                                onChange={(e) => {
                                  const nextManual = {
                                    calories: ing.manualNutrition?.calories ?? ing.calories,
                                    proteinG: ing.manualNutrition?.proteinG ?? ing.proteinG,
                                    carbsG: ing.manualNutrition?.carbsG ?? ing.carbsG,
                                    fatG: ing.manualNutrition?.fatG ?? ing.fatG,
                                    fiberG: ing.manualNutrition?.fiberG ?? ing.fiberG,
                                    [field]: Math.max(0, Number(e.target.value) || 0),
                                  };
                                  handleUpdateIngredient(ing.id, {
                                    manualNutrition: nextManual,
                                  });
                                }}
                                className="w-full rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2 py-1 font-mono text-xs text-[#F5F7F2]"
                              />
                            </label>
                          ))}
                        </div>

                        {suggestionsForUnmatched.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="text-[10px] text-[#6F796F]">Link closest KB food:</span>
                            {suggestionsForUnmatched.map((s) => (
                              <button
                                key={s.foodId}
                                type="button"
                                onClick={() =>
                                  handleUpdateIngredient(ing.id, { foodId: s.foodId })
                                }
                                className="rounded border border-[rgba(182,242,58,0.2)] bg-[#0C100D] px-2 py-0.5 text-[10px] text-[#B6F23A] hover:bg-[#B6F23A]/15"
                              >
                                {s.foodName}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Total vs Per-Serving Nutrition Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] p-3.5 space-y-1.5">
            <p className="text-[10px] uppercase tracking-wider text-[#6F796F]">
              Total Recipe ({liveCalc.totals.weightGrams}g · {liveCalc.servingCount}{' '}
              {liveCalc.servingCount === 1 ? 'serving' : 'servings'})
            </p>
            <p className="text-lg font-bold font-mono text-[#F5F7F2] tabular-nums">
              {liveCalc.totals.calories} kcal
            </p>
            <p className="text-xs font-mono text-[#A0A89D] tabular-nums">
              {liveCalc.totals.proteinG}g P · {liveCalc.totals.carbsG}g C · {liveCalc.totals.fatG}g
              F · {liveCalc.totals.fiberG}g Fiber
            </p>
          </div>

          <div className="rounded-xl border border-[#B6F23A]/35 bg-[#B6F23A]/10 p-3.5 space-y-1.5">
            <p className="text-[10px] uppercase tracking-wider text-[#B6F23A]">
              Per Serving (Total ÷ {liveCalc.servingCount})
            </p>
            <p className="text-lg font-bold font-mono text-[#B6F23A] tabular-nums">
              {liveCalc.perServingNutrition.calories} kcal
            </p>
            <p className="text-xs font-mono text-[#F5F7F2] tabular-nums">
              {liveCalc.perServingNutrition.proteinG}g P · {liveCalc.perServingNutrition.carbsG}g
              C · {liveCalc.perServingNutrition.fatG}g F · {liveCalc.perServingNutrition.fiberG}g
              Fiber
            </p>
          </div>
        </div>

        {formError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-2 border-t border-[rgba(182,242,58,0.1)]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#171E18] px-4 py-2 text-xs font-semibold text-[#F5F7F2]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving || ingredients.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23A] px-5 py-2 text-xs font-bold text-[#080A08] hover:bg-[#c5f85a] disabled:opacity-50"
          >
            {isSaving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                {editingRecipe ? 'Save Updated Recipe' : 'Save Recipe to Library'}
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};
