import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Droplets,
  Edit3,
  Flame,
  Heart,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Utensils,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFitMind } from '../../context/FitMindContext';
import { INDIAN_FOOD_KNOWLEDGE_BASE } from '../../data/indianFoodKnowledgeBase';
import {
  buildPersonalizedMealSuggestions,
  EXPANDED_FOOD_CATALOG,
  filterFoodCatalogForUser,
} from '../../lib/fitnessEngine';
import {
  ALL_SERVING_UNITS,
  buildResolvedItemFromRecord,
  convertResolvedItemToFoodLog,
  searchFoodKnowledgeBase,
} from '../../lib/nutritionRagEngine';
import { addDaysLocalIso, getLocalDateIso } from '../../lib/dateUtils';
import { CatalogFoodItem, FoodLogItem, MealSlot } from '../../types/fitness';
import { FoodCategory, FoodNutritionRecord, ServingUnit } from '../../types/nutritionRag';
import { AiFoodScannerSection } from './AiFoodScannerSection';
import { MyFoodRecipeLibrarySection } from './MyFoodRecipeLibrarySection';
import {
  DemoNotice,
  EmptyState,
  Modal,
  ModuleHeader,
  ProgressBar,
  SegmentedControl,
  SurfaceCard,
} from '../ui/Primitives';

const MEAL_SLOTS: MealSlot[] = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const CATEGORIES = ['All', 'Complete Meal', 'Protein', 'Carbs', 'Fats', 'Snack'] as const;
const INDIAN_KB_CATEGORIES: Array<'All' | FoodCategory> = [
  'All',
  'South Indian Breakfast',
  'Indian Meals',
  'Protein Foods',
  'Snacks',
  'Beverages',
  'International Foods',
];

export const NutritionPlannerModule: React.FC = () => {
  const {
    profile,
    targets,
    foodLogs,
    getNutritionTotalsForDate,
    addFoodLog,
    addFoodLogsBatch,
    updateFoodLog,
    deleteFoodLog,
    waterTotalMl,
    waterGoalMl,
    addWaterEntry,
    favoriteFoodIds,
    toggleFavoriteFood,
  } = useFitMind();

  const todayIso = getLocalDateIso();
  const yesterdayIso = addDaysLocalIso(todayIso, -1);

  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [activeTab, setActiveTab] = useState<'daily' | 'library' | 'search' | 'weekly'>('daily');
  const [searchSource, setSearchSource] = useState<'indian_kb' | 'catalog'>('indian_kb');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [kbCategoryFilter, setKbCategoryFilter] = useState<'All' | FoodCategory>('All');
  const [showAllFoods, setShowAllFoods] = useState(false);
  const [targetSlot, setTargetSlot] = useState<MealSlot>('Lunch');
  const [servingQty, setServingQty] = useState<number>(1);
  const [kbUnit, setKbUnit] = useState<ServingUnit>('piece');

  // Add/Edit custom food modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FoodLogItem | null>(null);
  const [formState, setFormState] = useState({
    date: todayIso,
    slot: 'Lunch' as MealSlot,
    name: '',
    category: 'Complete Meal',
    servingSize: '1 serving',
    quantity: 1,
    calories: 400,
    proteinG: 35,
    carbsG: 40,
    fatG: 12,
    fiberG: 4,
    time: '01:00 PM',
  });

  const selectedDayLogs = useMemo(
    () => foodLogs.filter((f) => (f.date ? f.date === selectedDate : selectedDate === todayIso)),
    [foodLogs, selectedDate, todayIso]
  );

  const selectedDayTotals = useMemo(
    () => getNutritionTotalsForDate(selectedDate),
    [getNutritionTotalsForDate, selectedDate]
  );

  const effectiveCalorieTarget = targets.isUnder18 ? 0 : profile.dailyCalorieTarget;
  const remainingCalories = Math.max(0, effectiveCalorieTarget - selectedDayTotals.calories);
  const remainingProtein = Math.max(0, Math.round(profile.dailyProteinTargetG - selectedDayTotals.proteinG));
  const caloriePct =
    effectiveCalorieTarget > 0
      ? Math.round((selectedDayTotals.calories / effectiveCalorieTarget) * 100)
      : 0;

  const macroDistributionData = useMemo(() => {
    const pCal = selectedDayTotals.proteinG * 4;
    const cCal = selectedDayTotals.carbsG * 4;
    const fCal = selectedDayTotals.fatG * 9;
    return [
      { name: 'Protein', value: pCal || 1, grams: selectedDayTotals.proteinG, color: '#B6F23A' },
      { name: 'Carbs', value: cCal || 1, grams: selectedDayTotals.carbsG, color: '#8FBF31' },
      { name: 'Fats', value: fCal || 1, grams: selectedDayTotals.fatG, color: '#3F5242' },
    ];
  }, [selectedDayTotals]);

  // Build 7-day trend strictly from this authenticated user's real Firestore foodLogs
  const weeklyTrendData = useMemo(() => {
    const byDate: Record<string, { calories: number; protein: number; carbs: number; fat: number }> =
      {};
    foodLogs.forEach((f) => {
      const key = f.date || todayIso;
      if (!byDate[key]) {
        byDate[key] = { calories: 0, protein: 0, carbs: 0, fat: 0 };
      }
      byDate[key].calories += Math.round(f.calories * f.quantity);
      byDate[key].protein += Math.round(f.proteinG * f.quantity);
      byDate[key].carbs += Math.round(f.carbsG * f.quantity);
      byDate[key].fat += Math.round(f.fatG * f.quantity);
    });
    return Object.entries(byDate)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-7)
      .map(([date, totals]) => ({
        day: date === todayIso ? 'Today' : date.slice(5),
        ...totals,
      }));
  }, [foodLogs, todayIso]);

  const userSafeCatalog = useMemo(() => filterFoodCatalogForUser(profile), [profile]);
  const catalogSource = showAllFoods ? EXPANDED_FOOD_CATALOG : userSafeCatalog;

  const filteredCatalog = catalogSource.filter((item) => {
    const matchesQuery = item.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCat = categoryFilter === 'All' || item.category === categoryFilter;
    return matchesQuery && matchesCat;
  });

  const filteredIndianKb = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) {
      return kbCategoryFilter === 'All'
        ? INDIAN_FOOD_KNOWLEDGE_BASE
        : INDIAN_FOOD_KNOWLEDGE_BASE.filter((r) => r.foodCategory === kbCategoryFilter);
    }
    return searchFoodKnowledgeBase(
      q,
      { category: kbCategoryFilter === 'All' ? undefined : kbCategoryFilter },
      25
    ).map((c) => c.record);
  }, [searchQuery, kbCategoryFilter]);

  const mealSuggestions = useMemo(() => buildPersonalizedMealSuggestions(profile), [profile]);

  const openAddModal = (slot: MealSlot) => {
    setEditingItem(null);
    setFormState({
      date: selectedDate,
      slot,
      name: '',
      category: 'Complete Meal',
      servingSize: '1 serving',
      quantity: 1,
      calories: 420,
      proteinG: 36,
      carbsG: 42,
      fatG: 12,
      fiberG: 4,
      time:
        slot === 'Breakfast'
          ? '08:00 AM'
          : slot === 'Lunch'
          ? '01:00 PM'
          : slot === 'Dinner'
          ? '07:30 PM'
          : '04:00 PM',
    });
    setModalOpen(true);
  };

  const openEditModal = (item: FoodLogItem) => {
    setEditingItem(item);
    setFormState({
      date: item.date || selectedDate,
      slot: item.slot,
      name: item.name,
      category: item.category,
      servingSize: item.servingSize,
      quantity: item.quantity,
      calories: item.calories,
      proteinG: item.proteinG,
      carbsG: item.carbsG,
      fatG: item.fatG,
      fiberG: item.fiberG ?? item.provenance?.fiberG ?? 0,
      time: item.time,
    });
    setModalOpen(true);
  };

  const handleSaveFoodForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.name.trim()) return;
    if (editingItem) {
      updateFoodLog({ ...editingItem, ...formState });
    } else {
      addFoodLog(formState);
    }
    setModalOpen(false);
  };

  const handleQuickLogCatalog = (item: CatalogFoodItem) => {
    addFoodLog({
      date: selectedDate,
      slot: targetSlot,
      name: item.name,
      category: item.category,
      servingSize: item.servingSize,
      quantity: servingQty,
      calories: item.calories,
      proteinG: item.proteinG,
      carbsG: item.carbsG,
      fatG: item.fatG,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
  };

  const handleQuickLogIndianKb = (rec: FoodNutritionRecord) => {
    const unitToUse = kbUnit;
    const resolved = buildResolvedItemFromRecord(rec, servingQty, unitToUse, 'medium', 'standard');
    const logPayload = convertResolvedItemToFoodLog(resolved, targetSlot, selectedDate);
    addFoodLog(logPayload);
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        meta={`Module 04 · ${profile.dietaryPreference} · ${profile.mealsPerDay} meals/day · Allergies: ${profile.allergies.join(', ') || 'None'}`}
        title="AI Nutrition & Diet Planner"
        subtitle="Log daily meals with live macro charts and dietary/allergen-safe meal suggestions matched to your personal profile."
        action={
          <>
            <SegmentedControl
              ariaLabel="Nutrition planner view"
              value={activeTab}
              onChange={setActiveTab}
              options={[
                { value: 'daily', label: 'Daily Log' },
                { value: 'library', label: 'Recipe Library' },
                { value: 'search', label: 'Food Search' },
                { value: 'weekly', label: 'Meal Plan & Trends' },
              ]}
            />
            <button
              type="button"
              onClick={() => openAddModal('Lunch')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Food
            </button>
          </>
        }
      />

      {/* Under-18 Safety Banner */}
      {targets.isUnder18 && (
        <div className="flex items-start gap-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 text-xs text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-amber-100">
              Youth-Safe Balanced Nutrition Mode (Under 18)
            </p>
            <p className="leading-relaxed text-amber-200/90">{targets.guidanceNote}</p>
          </div>
        </div>
      )}

      {/* RAG-Powered Indian & Global AI Food Scanner & Nutrition Logger */}
      <AiFoodScannerSection
        selectedDate={selectedDate}
        onDateChange={setSelectedDate}
        onConfirmAddLogs={addFoodLogsBatch}
      />

      {/* Daily Overview + Macro Distribution Chart + Quick Hydration */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <SurfaceCard className="p-6 xl:col-span-5 flex flex-col justify-between gap-4">
          {targets.isUnder18 ? (
            <>
              <div>
                <p className="text-xs text-[#B6F23A] font-medium">
                  Balanced Whole-Food Logging ({selectedDate === todayIso ? 'Today' : selectedDate})
                </p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span
                    className="text-3xl font-bold text-[#F5F7F2] tabular-nums"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {selectedDayLogs.length}
                  </span>
                  <span className="text-xs text-[#A0A89D]">
                    / {profile.mealsPerDay} balanced meals logged
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[#A0A89D]">
                  Calorie restriction targets are hidden for athletes under 18. Focus on colorful
                  whole foods, steady hydration, and sleep.
                </p>
              </div>
              <ProgressBar
                value={(selectedDayLogs.length / Math.max(1, profile.mealsPerDay)) * 100}
                label="Daily meals logged"
              />
              <div className="grid grid-cols-4 gap-2.5 pt-2 border-t border-[rgba(182,242,58,0.1)] text-xs">
                <div>
                  <p className="text-[#A0A89D]">Protein</p>
                  <p className="font-mono font-semibold text-[#F5F7F2] tabular-nums mt-0.5">
                    {selectedDayTotals.proteinG}g
                  </p>
                </div>
                <div>
                  <p className="text-[#A0A89D]">Carbs</p>
                  <p className="font-mono font-semibold text-[#F5F7F2] tabular-nums mt-0.5">
                    {selectedDayTotals.carbsG}g
                  </p>
                </div>
                <div>
                  <p className="text-[#A0A89D]">Fats</p>
                  <p className="font-mono font-semibold text-[#F5F7F2] tabular-nums mt-0.5">
                    {selectedDayTotals.fatG}g
                  </p>
                </div>
                <div>
                  <p className="text-[#A0A89D]">Fiber</p>
                  <p className="font-mono font-semibold text-[#F5F7F2] tabular-nums mt-0.5">
                    {selectedDayTotals.fiberG}g
                  </p>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-[#A0A89D]">
                    Daily Calorie Intake ({selectedDate === todayIso ? 'Today' : selectedDate})
                  </p>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span
                      className="text-3xl font-bold text-[#F5F7F2] tabular-nums"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {selectedDayTotals.calories.toLocaleString()}
                    </span>
                    <span className="text-xs font-mono text-[#A0A89D] tabular-nums">
                      / {profile.dailyCalorieTarget.toLocaleString()} kcal
                    </span>
                  </div>
                  {targets.calorieRangeMin && targets.calorieRangeMax && (
                    <p className="text-[11px] font-mono text-[#6F796F] mt-0.5 tabular-nums">
                      Range: {targets.calorieRangeMin.toLocaleString()}–
                      {targets.calorieRangeMax.toLocaleString()} kcal · Fiber:{' '}
                      {selectedDayTotals.fiberG}g
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-xs text-[#A0A89D]">Remaining</p>
                  <p className="text-lg font-bold font-mono text-[#B6F23A] tabular-nums">
                    {remainingCalories.toLocaleString()} kcal
                  </p>
                  <p className="text-[11px] font-mono text-[#6F796F] tabular-nums">
                    {remainingProtein}g P left
                  </p>
                </div>
              </div>

              <ProgressBar value={caloriePct} label="Daily calorie intake" />

              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[rgba(182,242,58,0.1)]">
                {[
                  {
                    label: 'Protein',
                    cur: selectedDayTotals.proteinG,
                    target: profile.dailyProteinTargetG,
                  },
                  {
                    label: 'Carbs',
                    cur: selectedDayTotals.carbsG,
                    target: profile.dailyCarbTargetG,
                  },
                  {
                    label: 'Fats',
                    cur: selectedDayTotals.fatG,
                    target: profile.dailyFatTargetG,
                  },
                ].map((m) => (
                  <div key={m.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#A0A89D]">{m.label}</span>
                      <span className="font-mono text-[#F5F7F2] tabular-nums">
                        {m.cur}/{m.target}g
                      </span>
                    </div>
                    <ProgressBar value={(m.cur / Math.max(1, m.target)) * 100} label={m.label} />
                  </div>
                ))}
              </div>
            </>
          )}
        </SurfaceCard>

        {/* Macro Donut Visualization */}
        <SurfaceCard className="p-6 xl:col-span-4 flex items-center gap-5">
          <div className="h-36 w-36 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={macroDistributionData}
                  dataKey="value"
                  innerRadius={42}
                  outerRadius={62}
                  paddingAngle={3}
                  stroke="none"
                >
                  {macroDistributionData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0C100D',
                    borderColor: 'rgba(182,242,58,0.28)',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                  formatter={(v, name) => [`${Number(v ?? 0)} kcal`, String(name)]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-2.5 flex-1 min-w-0">
            <h2 className="text-sm font-bold text-[#F5F7F2]">Macro Split</h2>
            {macroDistributionData.map((m) => (
              <div key={m.name} className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-2 text-[#A0A89D]">
                  <span
                    className="h-2.5 w-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: m.color }}
                  />
                  {m.name}
                </span>
                <span className="font-mono font-semibold text-[#F5F7F2] tabular-nums">
                  {m.grams}g
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between text-xs pt-1.5 border-t border-[rgba(182,242,58,0.08)]">
              <span className="text-[#A0A89D]">Dietary Fiber</span>
              <span className="font-mono font-semibold text-[#B6F23A] tabular-nums">
                {selectedDayTotals.fiberG}g
              </span>
            </div>
          </div>
        </SurfaceCard>

        {/* Synced Hydration Mini Card */}
        <SurfaceCard className="p-6 xl:col-span-3 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-[#A0A89D]">Daily Hydration</p>
              <p className="mt-1 text-2xl font-bold font-mono text-[#F5F7F2] tabular-nums">
                {(waterTotalMl / 1000).toFixed(2)}{' '}
                <span className="text-xs font-sans text-[#6F796F]">
                  / {(waterGoalMl / 1000).toFixed(1)} L
                </span>
              </p>
            </div>
            <Droplets className="h-5 w-5 text-[#B6F23A]" />
          </div>
          <ProgressBar value={(waterTotalMl / Math.max(1, waterGoalMl)) * 100} label="Hydration" />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => addWaterEntry(250)}
              className="rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] py-2 text-xs font-semibold text-[#F5F7F2] hover:border-[#B6F23A]/40"
            >
              +250 ml
            </button>
            <button
              type="button"
              onClick={() => addWaterEntry(500)}
              className="rounded-xl bg-[#B6F23A] py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a]"
            >
              +500 ml
            </button>
          </div>
        </SurfaceCard>
      </div>

      {/* Tab 1: Meal Management (Multi-Date Aware) */}
      {activeTab === 'daily' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[rgba(182,242,58,0.12)] bg-[#121713] px-4 py-3">
            <div className="flex items-center gap-2 text-xs text-[#A0A89D]">
              <Calendar className="h-4 w-4 text-[#B6F23A]" />
              <span>Viewing food log for:</span>
              <span className="font-mono font-semibold text-[#F5F7F2]">
                {selectedDate === todayIso
                  ? `Today (${selectedDate})`
                  : selectedDate === yesterdayIso
                  ? `Yesterday (${selectedDate})`
                  : selectedDate}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedDate(todayIso)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  selectedDate === todayIso
                    ? 'bg-[#B6F23A] text-[#080A08]'
                    : 'border border-[rgba(182,242,58,0.16)] bg-[#0C100D] text-[#A0A89D] hover:text-[#F5F7F2]'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(yesterdayIso)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  selectedDate === yesterdayIso
                    ? 'bg-[#B6F23A] text-[#080A08]'
                    : 'border border-[rgba(182,242,58,0.16)] bg-[#0C100D] text-[#A0A89D] hover:text-[#F5F7F2]'
                }`}
              >
                Yesterday
              </button>
              <input
                type="date"
                aria-label="Select log date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-1 font-mono text-xs text-[#F5F7F2]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {MEAL_SLOTS.map((slot) => {
              const slotItems = selectedDayLogs.filter((f) => f.slot === slot);
              const slotKcal = slotItems.reduce(
                (s, f) => s + Math.round(f.calories * f.quantity),
                0
              );
              const slotProtein = Math.round(
                slotItems.reduce((s, f) => s + f.proteinG * f.quantity, 0) * 10
              ) / 10;

              return (
                <SurfaceCard key={slot} className="p-5 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-[rgba(182,242,58,0.1)]">
                    <div>
                      <h2 className="text-base font-bold text-[#F5F7F2]">{slot}</h2>
                      <p className="text-xs font-mono text-[#A0A89D] tabular-nums">
                        {slotKcal} kcal · <span className="text-[#B6F23A]">{slotProtein}g P</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openAddModal(slot)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[rgba(182,242,58,0.18)] bg-[#171E18] px-3 py-1.5 text-xs font-semibold text-[#F5F7F2] hover:border-[#B6F23A]/45"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </button>
                  </div>

                  {slotItems.length === 0 ? (
                    <EmptyState
                      icon={<Utensils className="h-4 w-4" />}
                      title={`No ${slot.toLowerCase()} logged for ${
                        selectedDate === todayIso ? 'today' : selectedDate
                      }`}
                      description="Use the AI Food Scanner above, Manual Food Search, or Add to log meals."
                    />
                  ) : (
                    <div className="divide-y divide-[rgba(182,242,58,0.08)]">
                      {slotItems.map((item) => {
                        const itemFiber =
                          item.fiberG !== undefined
                            ? Math.round(item.fiberG * item.quantity * 10) / 10
                            : item.provenance?.fiberG;

                        return (
                          <div
                            key={item.id}
                            className="py-3 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-sm font-semibold text-[#F5F7F2] truncate">
                                  {item.name}
                                </p>
                                {item.provenance?.confidence && (
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[9px] font-mono font-semibold ${
                                      item.provenance.confidence === 'HIGH'
                                        ? 'bg-[#B6F23A]/15 text-[#B6F23A]'
                                        : item.provenance.confidence === 'MEDIUM'
                                        ? 'bg-amber-500/15 text-amber-300'
                                        : 'bg-rose-500/15 text-rose-300'
                                    }`}
                                  >
                                    {item.provenance.confidence}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[#A0A89D]">
                                {item.quantity} × {item.servingSize} · {item.time}
                              </p>
                              <p className="text-[11px] font-mono text-[#6F796F] tabular-nums">
                                <span className="text-[#B6F23A]">
                                  {Math.round(item.proteinG * item.quantity * 10) / 10}g P
                                </span>{' '}
                                · {Math.round(item.carbsG * item.quantity * 10) / 10}g C ·{' '}
                                {Math.round(item.fatG * item.quantity * 10) / 10}g F
                                {itemFiber ? ` · ${itemFiber}g Fib` : ''}
                              </p>
                              {item.provenance?.sourceName && (
                                <p className="text-[10px] text-[#6F796F] truncate">
                                  Source: {item.provenance.sourceName}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono text-xs font-semibold text-[#F5F7F2] tabular-nums mr-1">
                                {Math.round(item.calories * item.quantity)} kcal
                              </span>
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                aria-label={`Edit ${item.name}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.12)] bg-[#0C100D] text-[#A0A89D] hover:text-[#F5F7F2]"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteFoodLog(item.id)}
                                aria-label={`Delete ${item.name}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.12)] bg-[#0C100D] text-[#A0A89D] hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </SurfaceCard>
              );
            })}
          </div>

          {/* Personal Food & Recipe Library (always discoverable on Daily view) */}
          <MyFoodRecipeLibrarySection selectedDate={selectedDate} />
        </div>
      )}

      {/* Focused Tab: My Food & Recipe Library */}
      {activeTab === 'library' && <MyFoodRecipeLibrarySection selectedDate={selectedDate} />}

      {/* Tab 2: Searchable Indian RAG Knowledge Base & Dietary Catalog */}
      {activeTab === 'search' && (
        <SurfaceCard className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[rgba(182,242,58,0.1)]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSearchSource('indian_kb')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  searchSource === 'indian_kb'
                    ? 'bg-[#B6F23A] text-[#080A08]'
                    : 'border border-[rgba(182,242,58,0.16)] bg-[#0C100D] text-[#A0A89D] hover:text-[#F5F7F2]'
                }`}
              >
                Indian &amp; Global RAG KB ({INDIAN_FOOD_KNOWLEDGE_BASE.length})
              </button>
              <button
                type="button"
                onClick={() => setSearchSource('catalog')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  searchSource === 'catalog'
                    ? 'bg-[#B6F23A] text-[#080A08]'
                    : 'border border-[rgba(182,242,58,0.16)] bg-[#0C100D] text-[#A0A89D] hover:text-[#F5F7F2]'
                }`}
              >
                Diet-Matched Quick Catalog ({userSafeCatalog.length})
              </button>
            </div>
            {searchSource === 'catalog' ? (
              <button
                type="button"
                onClick={() => setShowAllFoods((p) => !p)}
                className="text-xs font-semibold text-[#B6F23A] hover:underline"
              >
                {showAllFoods ? 'Filter to My Diet & Allergies' : 'Show Full Quick Catalog'}
              </button>
            ) : (
              <p className="text-xs text-[#A0A89D]">
                English, Tamil (தோசை, இட்லி, சாம்பார்) &amp; transliterations supported
              </p>
            )}
          </div>

          {searchSource === 'indian_kb' ? (
            <>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-end">
                <label className="lg:col-span-4 space-y-1.5">
                  <span className="text-xs text-[#A0A89D]">Search Verified Food Database</span>
                  <div className="relative">
                    <Search className="h-4 w-4 text-[#6F796F] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="dosa, idli, pongal, sambar, biryani, milk, தோசை..."
                      className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] pl-10 pr-4 py-2.5 text-xs text-[#F5F7F2] placeholder:text-[#6F796F] focus:border-[#B6F23A]/50 focus:outline-none"
                    />
                  </div>
                </label>

                <label className="lg:col-span-2 space-y-1.5">
                  <span className="text-xs text-[#A0A89D]">Category</span>
                  <select
                    value={kbCategoryFilter}
                    onChange={(e) => setKbCategoryFilter(e.target.value as 'All' | FoodCategory)}
                    className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2.5 text-xs text-[#F5F7F2]"
                  >
                    {INDIAN_KB_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="lg:col-span-2 space-y-1.5">
                  <span className="text-xs text-[#A0A89D]">Log to Meal</span>
                  <select
                    value={targetSlot}
                    onChange={(e) => setTargetSlot(e.target.value as MealSlot)}
                    className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2.5 text-xs text-[#F5F7F2]"
                  >
                    {MEAL_SLOTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="lg:col-span-2 space-y-1.5">
                  <span className="text-xs text-[#A0A89D]">Quantity</span>
                  <input
                    type="number"
                    step="0.5"
                    min="0.1"
                    max="2000"
                    value={servingQty}
                    onChange={(e) => setServingQty(Math.max(0.1, Number(e.target.value) || 1))}
                    className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2.5 font-mono text-xs text-[#F5F7F2]"
                  />
                </label>

                <label className="lg:col-span-2 space-y-1.5">
                  <span className="text-xs text-[#A0A89D]">Serving Unit</span>
                  <select
                    value={kbUnit}
                    onChange={(e) => setKbUnit(e.target.value as ServingUnit)}
                    className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2.5 text-xs text-[#F5F7F2]"
                  >
                    {ALL_SERVING_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="overflow-x-auto">
                {filteredIndianKb.length === 0 ? (
                  <EmptyState
                    icon={<Utensils className="h-5 w-5" />}
                    title="No matching foods in the verified database"
                    description="Try a different spelling, Tamil name, or add a custom food entry."
                  />
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[rgba(182,242,58,0.1)] text-xs text-[#A0A89D]">
                        <th className="py-2.5 pr-4">Food Item &amp; Source</th>
                        <th className="py-2.5 px-3">Portion</th>
                        <th className="py-2.5 px-3 text-right">Calories</th>
                        <th className="py-2.5 px-3 text-right">Protein</th>
                        <th className="py-2.5 px-3 text-right">Carbs</th>
                        <th className="py-2.5 px-3 text-right">Fat</th>
                        <th className="py-2.5 px-3 text-right">Fiber</th>
                        <th className="py-2.5 pl-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[rgba(182,242,58,0.08)] text-xs">
                      {filteredIndianKb.map((rec) => {
                        const preview = buildResolvedItemFromRecord(
                          rec,
                          servingQty,
                          kbUnit,
                          'medium',
                          'standard'
                        );
                        return (
                          <tr key={rec.foodId} className="hover:bg-[#171E18]/50">
                            <td className="py-3 pr-4">
                              <p className="font-semibold text-[#F5F7F2]">{rec.foodName}</p>
                              <p className="text-[11px] text-[#6F796F]">
                                {rec.foodCategory} · {rec.sourceName}
                              </p>
                            </td>
                            <td className="py-3 px-3 text-[#A0A89D] whitespace-nowrap font-mono text-[11px]">
                              {servingQty} {kbUnit} ({preview.consumedWeightGrams}g)
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-[#F5F7F2] tabular-nums">
                              {preview.macros.calories}
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-[#B6F23A] tabular-nums">
                              {preview.macros.proteinG}g
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-[#A0A89D] tabular-nums">
                              {preview.macros.carbsG}g
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-[#A0A89D] tabular-nums">
                              {preview.macros.fatG}g
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-[#A0A89D] tabular-nums">
                              {preview.macros.fiberG}g
                            </td>
                            <td className="py-3 pl-3 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => toggleFavoriteFood(rec.foodId)}
                                  aria-label={
                                    favoriteFoodIds.includes(rec.foodId)
                                      ? `Remove ${rec.foodName} from favorites`
                                      : `Add ${rec.foodName} to favorites`
                                  }
                                  className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                                    favoriteFoodIds.includes(rec.foodId)
                                      ? 'border-[#B6F23A]/45 bg-[#B6F23A]/15 text-[#B6F23A]'
                                      : 'border-[rgba(182,242,58,0.14)] bg-[#0C100D] text-[#6F796F] hover:text-[#F5F7F2]'
                                  }`}
                                >
                                  <Heart
                                    className={`h-3.5 w-3.5 ${
                                      favoriteFoodIds.includes(rec.foodId) ? 'fill-[#B6F23A]' : ''
                                    }`}
                                  />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleQuickLogIndianKb(rec)}
                                  className="rounded-lg bg-[#B6F23A] px-3 py-1.5 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] whitespace-nowrap"
                                >
                                  Add to {targetSlot}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-end">
                <label className="lg:col-span-5 space-y-1.5">
                  <span className="text-xs text-[#A0A89D]">Search Quick Catalog</span>
                  <div className="relative">
                    <Search className="h-4 w-4 text-[#6F796F] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search paneer, salmon, chicken, lentils, oats..."
                      className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] pl-10 pr-4 py-2.5 text-xs text-[#F5F7F2] placeholder:text-[#6F796F] focus:border-[#B6F23A]/50 focus:outline-none"
                    />
                  </div>
                </label>

                <label className="lg:col-span-3 space-y-1.5">
                  <span className="text-xs text-[#A0A89D]">Category</span>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2.5 text-xs text-[#F5F7F2]"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="lg:col-span-2 space-y-1.5">
                  <span className="text-xs text-[#A0A89D]">Log to Meal</span>
                  <select
                    value={targetSlot}
                    onChange={(e) => setTargetSlot(e.target.value as MealSlot)}
                    className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2.5 text-xs text-[#F5F7F2]"
                  >
                    {MEAL_SLOTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="lg:col-span-2 space-y-1.5">
                  <span className="text-xs text-[#A0A89D]">Servings</span>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="5"
                    value={servingQty}
                    onChange={(e) => setServingQty(Math.max(0.5, Number(e.target.value) || 1))}
                    className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2.5 font-mono text-xs text-[#F5F7F2]"
                  />
                </label>
              </div>

              <div className="overflow-x-auto">
                {filteredCatalog.length === 0 ? (
                  <EmptyState
                    icon={<Utensils className="h-5 w-5" />}
                    title="No matching foods found"
                    description="Try adjusting your search query, adding a custom food entry, or showing the full catalog."
                  />
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[rgba(182,242,58,0.1)] text-xs text-[#A0A89D]">
                        <th className="py-2.5 pr-4">Food Item</th>
                        <th className="py-2.5 px-3">Serving</th>
                        <th className="py-2.5 px-3 text-right">Calories</th>
                        <th className="py-2.5 px-3 text-right">Protein</th>
                        <th className="py-2.5 px-3 text-right">Carbs</th>
                        <th className="py-2.5 px-3 text-right">Fat</th>
                        <th className="py-2.5 pl-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[rgba(182,242,58,0.08)] text-xs">
                      {filteredCatalog.map((item) => (
                        <tr key={item.id} className="hover:bg-[#171E18]/50">
                          <td className="py-3 pr-4">
                            <p className="font-semibold text-[#F5F7F2]">{item.name}</p>
                            <p className="text-[11px] text-[#6F796F]">
                              {item.category} · {item.budgetTier}
                              {item.allergens.length > 0
                                ? ` · Contains: ${item.allergens.join(', ')}`
                                : ''}
                            </p>
                          </td>
                          <td className="py-3 px-3 text-[#A0A89D] whitespace-nowrap">
                            {item.servingSize}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-[#F5F7F2] tabular-nums">
                            {Math.round(item.calories * servingQty)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-[#B6F23A] tabular-nums">
                            {Math.round(item.proteinG * servingQty)}g
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-[#A0A89D] tabular-nums">
                            {Math.round(item.carbsG * servingQty)}g
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-[#A0A89D] tabular-nums">
                            {Math.round(item.fatG * servingQty)}g
                          </td>
                          <td className="py-3 pl-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleQuickLogCatalog(item)}
                              className="rounded-lg bg-[#B6F23A] px-3 py-1.5 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] whitespace-nowrap"
                            >
                              Add to {targetSlot}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}
        </SurfaceCard>
      )}

      {/* Tab 3: Weekly Meal Plan & Logged Nutrition Trends */}
      {activeTab === 'weekly' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <SurfaceCard className="p-6 lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#F5F7F2]">Logged Calorie History</h2>
                <p className="text-xs text-[#A0A89D]">
                  {targets.isUnder18
                    ? 'Informational meal log trend (calorie restriction disabled for under-18 users)'
                    : `Estimated target: ${profile.dailyCalorieTarget.toLocaleString()} kcal · ${profile.dailyProteinTargetG}g protein`}
                </p>
              </div>
              <Flame className="h-4 w-4 text-[#B6F23A]" />
            </div>

            {weeklyTrendData.length === 0 ? (
              <EmptyState
                icon={<Flame className="h-5 w-5" />}
                title="No nutrition history logged yet"
                description="Log your first meal from Daily Log or Food Search to start tracking your personal calorie and macro trends."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={weeklyTrendData}
                    margin={{ top: 8, right: 8, left: -14, bottom: 0 }}
                  >
                    <CartesianGrid stroke="rgba(182,242,58,0.07)" vertical={false} />
                    <XAxis
                      dataKey="day"
                      stroke="#6F796F"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis stroke="#6F796F" fontSize={12} tickLine={false} axisLine={false} />
                    <Tooltip
                      cursor={{ fill: 'rgba(182,242,58,0.05)' }}
                      contentStyle={{
                        backgroundColor: '#0C100D',
                        borderColor: 'rgba(182,242,58,0.28)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                      formatter={(v) => [`${Number(v ?? 0).toLocaleString()} kcal`, 'Calories']}
                    />
                    <Bar dataKey="calories" fill="#B6F23A" radius={[8, 8, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard className="p-6 lg:col-span-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#F5F7F2]">
                Personalized Meal Structure ({profile.dietaryPreference})
              </h2>
              <p className="text-xs text-[#A0A89D]">
                {profile.mealsPerDay} meals/day · filtered for your dietary preferences & allergies
              </p>
            </div>

            <div className="space-y-3">
              {mealSuggestions.map((s) => (
                <div
                  key={s.slot}
                  className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.1)] p-3.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#B6F23A]">{s.slot}</span>
                    <span className="font-mono text-[#6F796F]">{s.time}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#F5F7F2]">{s.idea}</p>
                </div>
              ))}
            </div>
          </SurfaceCard>
        </div>
      )}

      <DemoNotice text="Nutrition Targets & Cloud Sync: Calorie and macro figures are general fitness estimates based on your profile, not medical prescriptions. All food logs persist privately to your Cloud Firestore account." />

      {/* Add / Edit Food Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? 'Edit Logged Food' : 'Add Custom Food Entry'}
        subtitle="Changes immediately recalculate your daily macros and Dashboard totals"
      >
        <form onSubmit={handleSaveFoodForm} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="text-xs text-[#A0A89D]">Date</span>
              <input
                type="date"
                value={formState.date}
                disabled={Boolean(editingItem)}
                onChange={(e) => setFormState({ ...formState, date: e.target.value })}
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-2 font-mono text-xs text-[#F5F7F2] disabled:opacity-50"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#A0A89D]">Meal Section</span>
              <select
                value={formState.slot}
                onChange={(e) => setFormState({ ...formState, slot: e.target.value as MealSlot })}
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
              <span className="text-xs text-[#A0A89D]">Time</span>
              <input
                type="text"
                value={formState.time}
                onChange={(e) => setFormState({ ...formState, time: e.target.value })}
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs text-[#A0A89D]">Food Name</span>
            <input
              type="text"
              required
              value={formState.name}
              onChange={(e) => setFormState({ ...formState, name: e.target.value })}
              placeholder="e.g., Paneer Tikka & Brown Rice Bowl"
              className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs text-[#A0A89D]">Serving Size</span>
              <input
                type="text"
                value={formState.servingSize}
                onChange={(e) => setFormState({ ...formState, servingSize: e.target.value })}
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#A0A89D]">Quantity</span>
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={formState.quantity}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    quantity: Math.max(0.5, Number(e.target.value) || 1),
                  })
                }
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 font-mono text-xs text-[#F5F7F2]"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <label className="space-y-1">
              <span className="text-xs text-[#A0A89D]">Calories</span>
              <input
                type="number"
                min={0}
                step="0.5"
                value={formState.calories}
                onChange={(e) =>
                  setFormState({ ...formState, calories: Number(e.target.value) || 0 })
                }
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-2 font-mono text-xs text-[#F5F7F2]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#A0A89D]">Protein (g)</span>
              <input
                type="number"
                min={0}
                step="0.1"
                value={formState.proteinG}
                onChange={(e) =>
                  setFormState({ ...formState, proteinG: Number(e.target.value) || 0 })
                }
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-2 font-mono text-xs text-[#F5F7F2]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#A0A89D]">Carbs (g)</span>
              <input
                type="number"
                min={0}
                step="0.1"
                value={formState.carbsG}
                onChange={(e) =>
                  setFormState({ ...formState, carbsG: Number(e.target.value) || 0 })
                }
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-2 font-mono text-xs text-[#F5F7F2]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#A0A89D]">Fat (g)</span>
              <input
                type="number"
                min={0}
                step="0.1"
                value={formState.fatG}
                onChange={(e) => setFormState({ ...formState, fatG: Number(e.target.value) || 0 })}
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-2 font-mono text-xs text-[#F5F7F2]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#A0A89D]">Fiber (g)</span>
              <input
                type="number"
                min={0}
                step="0.1"
                value={formState.fiberG}
                onChange={(e) =>
                  setFormState({ ...formState, fiberG: Number(e.target.value) || 0 })
                }
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-2 font-mono text-xs text-[#F5F7F2]"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#171E18] px-4 py-2 text-xs font-semibold text-[#F5F7F2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a]"
            >
              {editingItem ? 'Save Changes' : 'Add to Daily Log'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
