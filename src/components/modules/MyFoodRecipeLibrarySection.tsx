import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Edit3,
  Heart,
  Info,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';
import { useFitMind } from '../../context/FitMindContext';
import { FOOD_RECORD_BY_ID } from '../../data/indianFoodKnowledgeBase';
import {
  buildResolvedItemFromRecord,
  convertResolvedItemToFoodLog,
  searchFoodKnowledgeBase,
} from '../../lib/nutritionRagEngine';
import {
  hydrateRecipeBlueprint,
  provenanceSummaryLabel,
  STARTER_RECIPE_BLUEPRINTS,
} from '../../lib/recipeNutritionEngine';
import { sanitizeClientRecipeImage } from '../../lib/urlValidation';
import { FoodLogItem, MealSlot } from '../../types/fitness';
import { FoodCategory, FoodNutritionRecord } from '../../types/nutritionRag';
import { RecipeDraftInput, UserRecipe } from '../../types/recipeLibrary';
import { EmptyState, SurfaceCard } from '../ui/Primitives';
import { LogRecipeModal } from './LogRecipeModal';
import { RecipeBuilderModal } from './RecipeBuilderModal';

type LibrarySubTab = 'saved' | 'custom' | 'recent' | 'favorites';

const CATEGORY_FILTERS: Array<'All' | FoodCategory> = [
  'All',
  'South Indian Breakfast',
  'Indian Meals',
  'Protein Foods',
  'Snacks',
  'Beverages',
  'International Foods',
];

const MEAL_SLOTS: MealSlot[] = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];

interface MyFoodRecipeLibrarySectionProps {
  selectedDate: string;
}

interface RecentFoodSummary {
  key: string;
  name: string;
  category: string;
  servingSize: string;
  quantity: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  lastDate: string;
  lastSlot: MealSlot;
  matchedFoodId?: string;
  sourceName?: string;
  timesLogged: number;
  latestEntry: FoodLogItem;
}

export const MyFoodRecipeLibrarySection: React.FC<MyFoodRecipeLibrarySectionProps> = ({
  selectedDate,
}) => {
  const {
    recipes,
    foodLogs,
    favoriteFoodIds,
    recipesRulePending,
    saveRecipe,
    updateRecipe,
    deleteRecipe,
    duplicateRecipe,
    toggleFavoriteRecipe,
    toggleFavoriteFood,
    addFoodLog,
    addFoodLogsBatch,
  } = useFitMind();

  const [activeSubTab, setActiveSubTab] = useState<LibrarySubTab>('saved');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | FoodCategory>('All');
  const [quickLogSlot, setQuickLogSlot] = useState<MealSlot>('Lunch');

  // Expanded recipe detail cards & inline delete confirmation
  const [expandedRecipeIds, setExpandedRecipeIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Modals
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<UserRecipe | null>(null);
  const [loggingRecipe, setLoggingRecipe] = useState<UserRecipe | null>(null);
  const [creatingStarterId, setCreatingStarterId] = useState<string | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // Recently used foods derived from the authenticated user's real foodLogs
  const recentFoods = useMemo<RecentFoodSummary[]>(() => {
    const map = new Map<string, RecentFoodSummary>();
    for (const item of foodLogs) {
      const key = (item.provenance?.foodId || item.name.trim().toLowerCase()).trim();
      const existing = map.get(key);
      const fiberVal = item.fiberG ?? item.provenance?.fiberG ?? 0;
      if (!existing) {
        map.set(key, {
          key,
          name: item.name,
          category: item.category,
          servingSize: item.servingSize,
          quantity: item.quantity,
          calories: item.calories,
          proteinG: item.proteinG,
          carbsG: item.carbsG,
          fatG: item.fatG,
          fiberG: fiberVal,
          lastDate: item.date || selectedDate,
          lastSlot: item.slot,
          matchedFoodId: item.provenance?.foodId,
          sourceName: item.provenance?.sourceName,
          timesLogged: 1,
          latestEntry: item,
        });
      } else {
        existing.timesLogged += 1;
      }
    }
    return Array.from(map.values());
  }, [foodLogs, selectedDate]);

  // Starred KB foods resolved from verified Indian/Global Knowledge Base
  const favoriteKbRecords = useMemo<FoodNutritionRecord[]>(() => {
    return favoriteFoodIds
      .map((id) => FOOD_RECORD_BY_ID[id])
      .filter((r): r is FoodNutritionRecord => Boolean(r));
  }, [favoriteFoodIds]);

  const favoriteRecipes = useMemo(() => recipes.filter((r) => r.isFavorite), [recipes]);

  // Filtered saved / custom recipes
  const filteredRecipes = useMemo(() => {
    return recipes.filter((r) => {
      if (categoryFilter !== 'All' && r.foodCategory !== categoryFilter) return false;
      if (!normalizedQuery) return true;
      const hay = [
        r.recipeName,
        r.description,
        r.foodCategory,
        r.preparationMethod,
        ...r.ingredients.map((i) => i.foodName),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [recipes, categoryFilter, normalizedQuery]);

  const filteredRecentFoods = useMemo(() => {
    if (!normalizedQuery) return recentFoods;
    return recentFoods.filter(
      (f) =>
        f.name.toLowerCase().includes(normalizedQuery) ||
        f.category.toLowerCase().includes(normalizedQuery)
    );
  }, [recentFoods, normalizedQuery]);

  const filteredFavoriteRecipes = useMemo(() => {
    if (!normalizedQuery) return favoriteRecipes;
    return favoriteRecipes.filter(
      (r) =>
        r.recipeName.toLowerCase().includes(normalizedQuery) ||
        r.foodCategory.toLowerCase().includes(normalizedQuery)
    );
  }, [favoriteRecipes, normalizedQuery]);

  const filteredFavoriteKb = useMemo(() => {
    if (!normalizedQuery) return favoriteKbRecords;
    return favoriteKbRecords.filter(
      (rec) =>
        rec.foodName.toLowerCase().includes(normalizedQuery) ||
        rec.foodCategory.toLowerCase().includes(normalizedQuery) ||
        rec.alternativeNames.some((a) => a.toLowerCase().includes(normalizedQuery)) ||
        rec.languageAliases.some((a) => a.toLowerCase().includes(normalizedQuery))
    );
  }, [favoriteKbRecords, normalizedQuery]);

  // Live RAG KB search matches when user types in "Search Food Library"
  const kbSearchMatches = useMemo(() => {
    if (!normalizedQuery) return [];
    return searchFoodKnowledgeBase(
      normalizedQuery,
      { category: categoryFilter === 'All' ? undefined : categoryFilter },
      6
    ).map((c) => c.record);
  }, [normalizedQuery, categoryFilter]);

  const openCreateModal = () => {
    setEditingRecipe(null);
    setBuilderOpen(true);
  };

  const openEditModal = (recipe: UserRecipe) => {
    setEditingRecipe(recipe);
    setBuilderOpen(true);
  };

  const handleSaveRecipeModal = async (draft: RecipeDraftInput, editingId?: string) => {
    if (editingId) {
      await updateRecipe(editingId, draft);
    } else {
      await saveRecipe(draft);
    }
  };

  const handleConfirmLogRecipe = async (entry: Omit<FoodLogItem, 'id'>) => {
    await addFoodLogsBatch([entry]);
  };

  const handleQuickSaveStarter = async (blueprintKey: string) => {
    const bp = STARTER_RECIPE_BLUEPRINTS.find((b) => b.key === blueprintKey);
    if (!bp) return;
    setCreatingStarterId(blueprintKey);
    try {
      const hydrated = hydrateRecipeBlueprint(bp);
      await saveRecipe(hydrated);
      setActiveSubTab('saved');
    } finally {
      setCreatingStarterId(null);
    }
  };

  const handleRelogRecent = (item: RecentFoodSummary) => {
    const src = item.latestEntry;
    addFoodLog({
      date: selectedDate,
      slot: quickLogSlot,
      name: src.name,
      category: src.category,
      servingSize: src.servingSize,
      quantity: src.quantity,
      calories: src.calories,
      proteinG: src.proteinG,
      carbsG: src.carbsG,
      fatG: src.fatG,
      fiberG: src.fiberG,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      provenance: src.provenance,
    });
  };

  const handleQuickLogKbRecord = (rec: FoodNutritionRecord) => {
    const defaultUnit = rec.defaultUnit || 'serving';
    const resolved = buildResolvedItemFromRecord(rec, 1, defaultUnit, 'medium', 'standard');
    const payload = convertResolvedItemToFoodLog(resolved, quickLogSlot, selectedDate);
    addFoodLog(payload);
  };

  const toggleExpanded = (id: string) => {
    setExpandedRecipeIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderRecipeCard = (recipe: UserRecipe) => {
    const isExpanded = Boolean(expandedRecipeIds[recipe.id]);
    const prov = provenanceSummaryLabel(recipe.provenanceSummary);
    const isConfirmingDelete = confirmDeleteId === recipe.id;
    const safeImageUrl = sanitizeClientRecipeImage(recipe.imageUrl);

    return (
      <div
        key={recipe.id}
        className="rounded-2xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] p-4 flex flex-col justify-between gap-4 hover:border-[rgba(182,242,58,0.28)] transition-colors"
      >
        <div className="space-y-3">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              {safeImageUrl ? (
                <img
                  src={safeImageUrl}
                  alt={recipe.recipeName}
                  className="h-14 w-14 rounded-xl object-cover border border-[rgba(182,242,58,0.18)] shrink-0"
                />
              ) : (
                <div className="h-12 w-12 rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#141A15] flex items-center justify-center text-[#B6F23A] shrink-0">
                  <ChefHat className="h-5 w-5" />
                </div>
              )}

              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="text-sm font-bold text-[#F5F7F2] truncate">{recipe.recipeName}</h3>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#A0A89D]">
                  <span>{recipe.foodCategory}</span>
                  <span>·</span>
                  <span className="font-mono text-[#F5F7F2]">
                    {recipe.servingCount} {recipe.servingCount === 1 ? 'serving' : 'servings'}
                  </span>
                  <span>·</span>
                  <span>{recipe.ingredients.length} ingredients</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void toggleFavoriteRecipe(recipe.id)}
              aria-label={recipe.isFavorite ? 'Remove from favorites' : 'Save to favorites'}
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                recipe.isFavorite
                  ? 'border-[#B6F23A]/45 bg-[#B6F23A]/15 text-[#B6F23A]'
                  : 'border-[rgba(182,242,58,0.12)] bg-[#121713] text-[#6F796F] hover:text-[#F5F7F2]'
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${recipe.isFavorite ? 'fill-[#B6F23A]' : ''}`} />
            </button>
          </div>

          {recipe.description && (
            <p className="text-xs text-[#A0A89D] line-clamp-2">{recipe.description}</p>
          )}

          {/* Provenance Tag */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-mono font-semibold ${
                prov.tone === 'high'
                  ? 'bg-[#B6F23A]/15 text-[#B6F23A]'
                  : prov.tone === 'medium'
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-rose-500/15 text-rose-300'
              }`}
            >
              {prov.label}
            </span>
            <span className="text-[11px] font-mono text-[#6F796F] tabular-nums">
              Total: {recipe.totalCalories} kcal · {recipe.totalWeightGrams}g
            </span>
          </div>

          {/* Per-Serving Macro Grid */}
          <div className="rounded-xl border border-[rgba(182,242,58,0.12)] bg-[#121713] p-3 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#A0A89D] font-medium">Per Serving Nutrition</span>
              <span className="font-mono text-[#6F796F] tabular-nums">
                ~{recipe.perServingNutrition.weightGrams}g / serving
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2 text-center pt-1">
              <div className="rounded-lg bg-[#0C100D] py-1.5 px-1">
                <p className="text-[10px] text-[#6F796F]">Calories</p>
                <p className="font-mono text-xs font-bold text-[#F5F7F2] tabular-nums">
                  {recipe.perServingNutrition.calories}
                </p>
              </div>
              <div className="rounded-lg bg-[#0C100D] py-1.5 px-1">
                <p className="text-[10px] text-[#6F796F]">Protein</p>
                <p className="font-mono text-xs font-bold text-[#B6F23A] tabular-nums">
                  {recipe.perServingNutrition.proteinG}g
                </p>
              </div>
              <div className="rounded-lg bg-[#0C100D] py-1.5 px-1">
                <p className="text-[10px] text-[#6F796F]">Carbs</p>
                <p className="font-mono text-xs font-semibold text-[#F5F7F2] tabular-nums">
                  {recipe.perServingNutrition.carbsG}g
                </p>
              </div>
              <div className="rounded-lg bg-[#0C100D] py-1.5 px-1">
                <p className="text-[10px] text-[#6F796F]">Fat</p>
                <p className="font-mono text-xs font-semibold text-[#F5F7F2] tabular-nums">
                  {recipe.perServingNutrition.fatG}g
                </p>
              </div>
              <div className="rounded-lg bg-[#0C100D] py-1.5 px-1">
                <p className="text-[10px] text-[#6F796F]">Fiber</p>
                <p className="font-mono text-xs font-semibold text-[#A0A89D] tabular-nums">
                  {recipe.perServingNutrition.fiberG}g
                </p>
              </div>
            </div>
          </div>

          {/* Expandable Ingredients & Prep Method Details */}
          <button
            type="button"
            onClick={() => toggleExpanded(recipe.id)}
            className="w-full flex items-center justify-between rounded-lg border border-[rgba(182,242,58,0.1)] bg-[#121713]/70 px-3 py-1.5 text-[11px] font-medium text-[#A0A89D] hover:text-[#F5F7F2]"
          >
            <span>
              {isExpanded ? 'Hide' : 'View'} Ingredients ({recipe.ingredients.length}) &amp; Method
            </span>
            {isExpanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {isExpanded && (
            <div className="rounded-xl border border-[rgba(182,242,58,0.1)] bg-[#101511] p-3 space-y-2.5 text-xs">
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-[#B6F23A]">Ingredient Breakdown</p>
                <div className="divide-y divide-[rgba(182,242,58,0.08)]">
                  {recipe.ingredients.map((ing) => (
                    <div
                      key={ing.id}
                      className="py-1.5 flex items-start justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#F5F7F2] truncate">{ing.foodName}</p>
                        <p className="text-[10px] text-[#6F796F]">
                          {ing.quantity} {ing.servingUnit}
                          {ing.consumedWeightGrams > 0 ? ` (${ing.consumedWeightGrams}g)` : ''} ·{' '}
                          {ing.sourceName}
                        </p>
                      </div>
                      <div className="text-right font-mono shrink-0 tabular-nums">
                        <p className="text-[#F5F7F2]">{ing.calories} kcal</p>
                        <p className="text-[10px] text-[#A0A89D]">
                          <span className="text-[#B6F23A]">{ing.proteinG}g P</span> · {ing.carbsG}g C
                          · {ing.fatG}g F
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {recipe.preparationMethod && (
                <div className="pt-2 border-t border-[rgba(182,242,58,0.08)] space-y-1">
                  <p className="text-[11px] font-semibold text-[#F5F7F2]">Preparation Method</p>
                  <p className="text-[11px] text-[#A0A89D] leading-relaxed whitespace-pre-line">
                    {recipe.preparationMethod}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Actions Footer */}
        <div className="pt-2 border-t border-[rgba(182,242,58,0.1)] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setLoggingRecipe(recipe)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#B6F23A] px-3 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] transition-colors whitespace-nowrap"
          >
            <Utensils className="h-3.5 w-3.5" />
            Log This Recipe
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openEditModal(recipe)}
              title="Edit recipe"
              aria-label={`Edit ${recipe.recipeName}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.14)] bg-[#121713] text-[#A0A89D] hover:text-[#F5F7F2]"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void duplicateRecipe(recipe.id)}
              title="Duplicate recipe"
              aria-label={`Duplicate ${recipe.recipeName}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.14)] bg-[#121713] text-[#A0A89D] hover:text-[#B6F23A]"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>

            {isConfirmingDelete ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    void deleteRecipe(recipe.id);
                    setConfirmDeleteId(null);
                  }}
                  className="rounded-lg bg-rose-500/20 border border-rose-500/40 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/30"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="rounded-lg border border-[rgba(182,242,58,0.14)] px-2 py-1 text-[11px] text-[#A0A89D]"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(recipe.id)}
                title="Delete recipe"
                aria-label={`Delete ${recipe.recipeName}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.14)] bg-[#121713] text-[#A0A89D] hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <SurfaceCard className="p-6 space-y-5">
      {/* Section Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[rgba(182,242,58,0.12)]">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#B6F23A]" />
            <h2
              className="text-lg font-bold text-[#F5F7F2]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              My Food &amp; Recipe Library
            </h2>
          </div>
          <p className="text-xs text-[#A0A89D]">
            Save custom homemade recipes with automatic RAG-verified nutrition per serving, browse
            recently eaten foods, and log meals in one click.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23A] px-4 py-2.5 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Create New Recipe
        </button>
      </div>

      {/* Subtle Firestore rule notice if users/{uid}/recipes rule is not yet deployed */}
      {recipesRulePending && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
          <Info className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
          <p className="leading-relaxed">
            Your custom recipes are saved privately to your account on this device while the{' '}
            <span className="font-mono text-amber-100">users/&#123;uid&#125;/recipes</span> Cloud
            Firestore security rule is pending deployment. Logging any recipe immediately syncs to
            your Cloud Firestore daily nutrition log.
          </p>
        </div>
      )}

      {/* Sub-navigation + Search Food Library + Quick Log Meal Slot */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'saved' as const, label: `My Saved Recipes (${recipes.length})` },
            { id: 'custom' as const, label: `Custom Recipes (${recipes.length})` },
            { id: 'recent' as const, label: `Recently Used Foods (${recentFoods.length})` },
            {
              id: 'favorites' as const,
              label: `Favorite Foods (${favoriteRecipes.length + favoriteKbRecords.length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeSubTab === tab.id
                  ? 'bg-[#B6F23A] text-[#080A08]'
                  : 'border border-[rgba(182,242,58,0.14)] bg-[#0C100D] text-[#A0A89D] hover:text-[#F5F7F2]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="h-3.5 w-3.5 text-[#6F796F] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Search Food Library"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Food Library..."
              className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] pl-9 pr-3 py-2 text-xs text-[#F5F7F2] placeholder:text-[#6F796F] focus:border-[#B6F23A]/50 focus:outline-none"
            />
          </div>

          {(activeSubTab === 'saved' || activeSubTab === 'custom') && (
            <select
              aria-label="Filter recipes by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All' | FoodCategory)}
              className="rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
            >
              {CATEGORY_FILTERS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}

          {(activeSubTab === 'recent' || activeSubTab === 'favorites' || Boolean(normalizedQuery)) && (
            <select
              aria-label="Quick log meal slot"
              value={quickLogSlot}
              onChange={(e) => setQuickLogSlot(e.target.value as MealSlot)}
              className="rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
            >
              {MEAL_SLOTS.map((slot) => (
                <option key={slot} value={slot}>
                  Log to {slot}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* TAB A & B: My Saved Recipes / Custom Recipes */}
      {(activeSubTab === 'saved' || activeSubTab === 'custom') && (
        <div className="space-y-5">
          {filteredRecipes.length === 0 ? (
            <div className="space-y-5">
              <EmptyState
                icon={<ChefHat className="h-5 w-5" />}
                title={
                  recipes.length === 0
                    ? 'No custom recipes saved yet'
                    : 'No recipes match your search filter'
                }
                description={
                  recipes.length === 0
                    ? 'Create your own recipe from scratch or start with a verified Indian / high-protein recipe template below (calculated live from our nutrition database).'
                    : 'Try clearing your search or choosing another food category.'
                }
                action={
                  recipes.length === 0 ? (
                    <button
                      type="button"
                      onClick={openCreateModal}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create Your First Recipe
                    </button>
                  ) : undefined
                }
              />

              {recipes.length === 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#A0A89D]">
                    <Sparkles className="h-3.5 w-3.5 text-[#B6F23A]" />
                    <span>Quick-Add Verified Starter Recipes (Calculated Live via RAG Engine)</span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {STARTER_RECIPE_BLUEPRINTS.map((bp) => (
                      <div
                        key={bp.key}
                        className="rounded-xl border border-[rgba(182,242,58,0.12)] bg-[#0C100D] p-3.5 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <p className="text-xs font-bold text-[#F5F7F2]">{bp.recipeName}</p>
                          <p className="text-[11px] text-[#6F796F]">
                            {bp.foodCategory} · {bp.servingCount} servings · {bp.ingredients.length}{' '}
                            ingredients
                          </p>
                          <p className="text-[11px] text-[#A0A89D] line-clamp-2">{bp.description}</p>
                        </div>
                        <button
                          type="button"
                          disabled={creatingStarterId === bp.key}
                          onClick={() => void handleQuickSaveStarter(bp.key)}
                          className="w-full rounded-lg border border-[rgba(182,242,58,0.22)] bg-[#141A15] py-1.5 text-xs font-semibold text-[#B6F23A] hover:bg-[#B6F23A] hover:text-[#080A08] transition-colors disabled:opacity-50"
                        >
                          {creatingStarterId === bp.key
                            ? 'Calculating & Saving...'
                            : '+ Add to My Recipes'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredRecipes.map((recipe) => renderRecipeCard(recipe))}
            </div>
          )}
        </div>
      )}

      {/* TAB C: Recently Used Foods */}
      {activeSubTab === 'recent' && (
        <div className="space-y-3">
          {filteredRecentFoods.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-5 w-5" />}
              title="No recently logged foods yet"
              description="Foods you log via the AI Food Scanner, Food Search, or Custom Recipes automatically appear here for 1-click re-logging."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredRecentFoods.map((item) => {
                const isFavKb = item.matchedFoodId
                  ? favoriteFoodIds.includes(item.matchedFoodId)
                  : false;
                return (
                  <div
                    key={item.key}
                    className="rounded-xl border border-[rgba(182,242,58,0.12)] bg-[#0C100D] p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-[#F5F7F2] truncate">{item.name}</p>
                        <span className="rounded bg-[#171E18] px-1.5 py-0.5 font-mono text-[10px] text-[#A0A89D]">
                          ×{item.timesLogged}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6F796F]">
                        {item.quantity} × {item.servingSize} · Last: {item.lastDate} ({item.lastSlot})
                      </p>
                      <p className="font-mono text-[11px] text-[#A0A89D] tabular-nums">
                        <span className="text-[#F5F7F2] font-semibold">
                          {Math.round(item.calories * item.quantity)} kcal
                        </span>{' '}
                        ·{' '}
                        <span className="text-[#B6F23A]">
                          {Math.round(item.proteinG * item.quantity * 10) / 10}g P
                        </span>{' '}
                        · {Math.round(item.carbsG * item.quantity * 10) / 10}g C ·{' '}
                        {Math.round(item.fatG * item.quantity * 10) / 10}g F
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.matchedFoodId && (
                        <button
                          type="button"
                          onClick={() => toggleFavoriteFood(item.matchedFoodId!)}
                          aria-label={isFavKb ? 'Unfavorite food' : 'Favorite food'}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${
                            isFavKb
                              ? 'border-[#B6F23A]/45 bg-[#B6F23A]/15 text-[#B6F23A]'
                              : 'border-[rgba(182,242,58,0.12)] bg-[#121713] text-[#6F796F] hover:text-[#F5F7F2]'
                          }`}
                        >
                          <Heart className={`h-3.5 w-3.5 ${isFavKb ? 'fill-[#B6F23A]' : ''}`} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRelogRecent(item)}
                        className="rounded-lg bg-[#B6F23A] px-3 py-1.5 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] whitespace-nowrap"
                      >
                        + Log to {quickLogSlot}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB D: Favorite Foods (Starred Recipes + Starred Verified KB Foods) */}
      {activeSubTab === 'favorites' && (
        <div className="space-y-5">
          {filteredFavoriteRecipes.length === 0 && filteredFavoriteKb.length === 0 ? (
            <EmptyState
              icon={<Heart className="h-5 w-5" />}
              title="No favorite recipes or foods yet"
              description="Tap the heart icon on any saved recipe, recently eaten food, or verified database item to pin your go-to meals here."
            />
          ) : (
            <>
              {filteredFavoriteRecipes.length > 0 && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-[#B6F23A]">
                    Favorite Recipes ({filteredFavoriteRecipes.length})
                  </p>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {filteredFavoriteRecipes.map((recipe) => renderRecipeCard(recipe))}
                  </div>
                </div>
              )}

              {filteredFavoriteKb.length > 0 && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-[#B6F23A]">
                    Favorite Verified Foods ({filteredFavoriteKb.length})
                  </p>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {filteredFavoriteKb.map((rec) => {
                      const preview = buildResolvedItemFromRecord(
                        rec,
                        1,
                        rec.defaultUnit || 'serving',
                        'medium',
                        'standard'
                      );
                      return (
                        <div
                          key={rec.foodId}
                          className="rounded-xl border border-[rgba(182,242,58,0.12)] bg-[#0C100D] p-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-sm font-semibold text-[#F5F7F2] truncate">
                              {rec.foodName}
                            </p>
                            <p className="text-[11px] text-[#6F796F]">
                              1 {rec.defaultUnit} ({preview.consumedWeightGrams}g) ·{' '}
                              {rec.sourceName}
                            </p>
                            <p className="font-mono text-[11px] text-[#A0A89D] tabular-nums">
                              <span className="text-[#F5F7F2] font-semibold">
                                {preview.macros.calories} kcal
                              </span>{' '}
                              ·{' '}
                              <span className="text-[#B6F23A]">{preview.macros.proteinG}g P</span> ·{' '}
                              {preview.macros.carbsG}g C · {preview.macros.fatG}g F
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => toggleFavoriteFood(rec.foodId)}
                              aria-label="Remove favorite food"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#B6F23A]/45 bg-[#B6F23A]/15 text-[#B6F23A]"
                            >
                              <Heart className="h-3.5 w-3.5 fill-[#B6F23A]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickLogKbRecord(rec)}
                              className="rounded-lg bg-[#B6F23A] px-3 py-1.5 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] whitespace-nowrap"
                            >
                              + Log to {quickLogSlot}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Cross-Library Verified RAG KB Search Results whenever user searches */}
      {normalizedQuery && kbSearchMatches.length > 0 && (
        <div className="pt-4 border-t border-[rgba(182,242,58,0.12)] space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#F5F7F2]">
              Verified Food Database Matches for &ldquo;{searchQuery.trim()}&rdquo;
            </p>
            <span className="text-[11px] text-[#6F796F]">
              Star to favorite or 1-click log to {quickLogSlot}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
            {kbSearchMatches.map((rec) => {
              const preview = buildResolvedItemFromRecord(
                rec,
                1,
                rec.defaultUnit || 'serving',
                'medium',
                'standard'
              );
              const isFav = favoriteFoodIds.includes(rec.foodId);
              return (
                <div
                  key={rec.foodId}
                  className="rounded-xl border border-[rgba(182,242,58,0.12)] bg-[#0C100D] p-3 flex items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#F5F7F2] truncate">{rec.foodName}</p>
                    <p className="text-[10px] text-[#6F796F] truncate">
                      1 {rec.defaultUnit} ({preview.consumedWeightGrams}g) ·{' '}
                      {preview.macros.calories} kcal · {preview.macros.proteinG}g P
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleFavoriteFood(rec.foodId)}
                      aria-label={isFav ? 'Remove favorite' : 'Favorite food'}
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border ${
                        isFav
                          ? 'border-[#B6F23A]/45 bg-[#B6F23A]/15 text-[#B6F23A]'
                          : 'border-[rgba(182,242,58,0.12)] bg-[#121713] text-[#6F796F] hover:text-[#F5F7F2]'
                      }`}
                    >
                      <Heart className={`h-3 w-3 ${isFav ? 'fill-[#B6F23A]' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickLogKbRecord(rec)}
                      className="rounded-lg bg-[#B6F23A] px-2.5 py-1 text-[11px] font-semibold text-[#080A08] hover:bg-[#c5f85a]"
                    >
                      + Log
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Recipe Creator / Editor Modal */}
      <RecipeBuilderModal
        open={builderOpen}
        editingRecipe={editingRecipe}
        onClose={() => {
          setBuilderOpen(false);
          setEditingRecipe(null);
        }}
        onSave={handleSaveRecipeModal}
      />

      {/* Quick Recipe Logging Modal */}
      <LogRecipeModal
        recipe={loggingRecipe}
        selectedDate={selectedDate}
        onClose={() => setLoggingRecipe(null)}
        onConfirmLog={handleConfirmLogRecipe}
      />
    </SurfaceCard>
  );
};
