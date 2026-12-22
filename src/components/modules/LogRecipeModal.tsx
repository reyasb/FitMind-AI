import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Loader2, Utensils } from 'lucide-react';
import {
  calculateConsumedRecipeNutrition,
  convertRecipeConsumptionToFoodLog,
  provenanceSummaryLabel,
} from '../../lib/recipeNutritionEngine';
import { FoodLogItem, MealSlot } from '../../types/fitness';
import { UserRecipe } from '../../types/recipeLibrary';
import { Modal } from '../ui/Primitives';

interface LogRecipeModalProps {
  recipe: UserRecipe | null;
  selectedDate: string;
  onClose: () => void;
  onConfirmLog: (entry: Omit<FoodLogItem, 'id'>) => Promise<void>;
}

const MEAL_SLOTS: MealSlot[] = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const QUICK_SERVINGS = [0.5, 1, 1.5, 2];

export const LogRecipeModal: React.FC<LogRecipeModalProps> = ({
  recipe,
  selectedDate,
  onClose,
  onConfirmLog,
}) => {
  const [servingsConsumed, setServingsConsumed] = useState<number>(1);
  const [slot, setSlot] = useState<MealSlot>('Lunch');
  const [logDate, setLogDate] = useState<string>(selectedDate);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!recipe) return;
    setServingsConsumed(1);
    setLogDate(selectedDate);
    setSlot(
      recipe.foodCategory === 'South Indian Breakfast'
        ? 'Breakfast'
        : recipe.foodCategory === 'Snacks' || recipe.foodCategory === 'Beverages'
        ? 'Snacks'
        : 'Lunch'
    );
    setIsSubmitting(false);
  }, [recipe, selectedDate]);

  const preview = useMemo(() => {
    if (!recipe) return null;
    return calculateConsumedRecipeNutrition(recipe, servingsConsumed);
  }, [recipe, servingsConsumed]);

  if (!recipe || !preview) return null;

  const provenanceMeta = provenanceSummaryLabel(preview.revalidatedRecipe.provenanceSummary);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const payload = convertRecipeConsumptionToFoodLog({
        recipe: preview.revalidatedRecipe,
        servingsConsumed: preview.servingsConsumed,
        slot,
        dateIso: logDate,
      });
      await onConfirmLog(payload);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(recipe)}
      onClose={onClose}
      title={`Log Recipe: ${recipe.recipeName}`}
      subtitle="Review consumed servings and confirm to add to your Cloud Firestore food log."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={(e) => void handleConfirm(e)} className="space-y-4">
        {/* Servings Selector */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#A0A89D]">
              How many servings did you consume? (Recipe yields {recipe.servingCount})
            </span>
            <span className="text-[11px] font-mono text-[#6F796F]">
              ~{preview.consumed.weightGrams}g total
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {QUICK_SERVINGS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setServingsConsumed(q)}
                className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition-colors ${
                  servingsConsumed === q
                    ? 'bg-[#B6F23A] text-[#080A08]'
                    : 'border border-[rgba(182,242,58,0.16)] bg-[#0C100D] text-[#A0A89D] hover:text-[#F5F7F2]'
                }`}
              >
                {q}×
              </button>
            ))}

            <input
              type="number"
              aria-label="Custom servings consumed"
              min="0.25"
              max="20"
              step="0.25"
              value={servingsConsumed}
              onChange={(e) =>
                setServingsConsumed(Math.max(0.25, Math.min(20, Number(e.target.value) || 0.25)))
              }
              className="w-24 rounded-lg border border-[rgba(182,242,58,0.2)] bg-[#0C100D] px-2.5 py-1.5 font-mono text-xs text-[#F5F7F2]"
            />
          </div>
        </div>

        {/* Meal Category & Date */}
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-xs text-[#A0A89D]">Meal Category</span>
            <select
              value={slot}
              onChange={(e) => setSlot(e.target.value as MealSlot)}
              className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
            >
              {MEAL_SLOTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-xs text-[#A0A89D]">Log Date</span>
            <input
              type="date"
              value={logDate}
              onChange={(e) => setLogDate(e.target.value)}
              className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 font-mono text-xs text-[#F5F7F2]"
            />
          </label>
        </div>

        {/* Consumed Nutrition Preview */}
        <div className="rounded-2xl border border-[#B6F23A]/30 bg-[#0C100D] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F5F7F2]">
              <Utensils className="h-3.5 w-3.5 text-[#B6F23A]" />
              Nutrition Preview ({preview.servingsConsumed}{' '}
              {preview.servingsConsumed === 1 ? 'serving' : 'servings'})
            </span>
            <span className="rounded border border-[rgba(182,242,58,0.2)] bg-[#121713] px-2 py-0.5 text-[10px] font-mono text-[#A0A89D]">
              {provenanceMeta.label}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2 text-center">
            <div className="rounded-lg bg-[#121713] p-2">
              <p className="text-[10px] text-[#6F796F]">Calories</p>
              <p className="font-mono text-sm font-bold text-[#B6F23A] tabular-nums">
                {preview.consumed.calories}
              </p>
            </div>
            <div className="rounded-lg bg-[#121713] p-2">
              <p className="text-[10px] text-[#6F796F]">Protein</p>
              <p className="font-mono text-xs font-bold text-[#F5F7F2] tabular-nums">
                {preview.consumed.proteinG}g
              </p>
            </div>
            <div className="rounded-lg bg-[#121713] p-2">
              <p className="text-[10px] text-[#6F796F]">Carbs</p>
              <p className="font-mono text-xs font-bold text-[#F5F7F2] tabular-nums">
                {preview.consumed.carbsG}g
              </p>
            </div>
            <div className="rounded-lg bg-[#121713] p-2">
              <p className="text-[10px] text-[#6F796F]">Fat</p>
              <p className="font-mono text-xs font-bold text-[#F5F7F2] tabular-nums">
                {preview.consumed.fatG}g
              </p>
            </div>
            <div className="rounded-lg bg-[#121713] p-2">
              <p className="text-[10px] text-[#6F796F]">Fiber</p>
              <p className="font-mono text-xs font-bold text-[#F5F7F2] tabular-nums">
                {preview.consumed.fiberG}g
              </p>
            </div>
          </div>

          <div className="text-[11px] text-[#6F796F] space-y-0.5">
            <p className="font-semibold text-[#A0A89D]">
              Validated Ingredients ({preview.revalidatedRecipe.ingredients.length}):
            </p>
            <p className="line-clamp-2">
              {preview.revalidatedRecipe.ingredients
                .map((i) => `${i.quantity} ${i.servingUnit} ${i.foodName}`)
                .join(' · ')}
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#171E18] px-4 py-2 text-xs font-semibold text-[#F5F7F2]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23A] px-5 py-2 text-xs font-bold text-[#080A08] hover:bg-[#c5f85a] disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Logging...
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                Confirm &amp; Log Recipe
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};
