import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Info,
  Loader2,
  Mic,
  MicOff,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { INDIAN_FOOD_KNOWLEDGE_BASE } from '../../data/indianFoodKnowledgeBase';
import { authenticatedFetch } from '../../lib/apiClient';
import {
  ALL_SERVING_UNITS,
  buildResolvedItemFromRecord,
  convertResolvedItemToFoodLog,
  recalculateResolvedItem,
  searchFoodKnowledgeBase,
  sumDeterministicMacros,
} from '../../lib/nutritionRagEngine';
import { FoodLogItem, MealSlot } from '../../types/fitness';
import {
  ConfidenceLevel,
  FoodCategory,
  FoodNutritionRecord,
  NutritionDataType,
  NutritionParseResponse,
  PortionSize,
  PreparationStyle,
  ResolvedFoodItem,
  ServingUnit,
} from '../../types/nutritionRag';
import { SurfaceCard } from '../ui/Primitives';

interface AiFoodScannerSectionProps {
  selectedDate: string;
  onDateChange: (dateIso: string) => void;
  onConfirmAddLogs: (items: Array<Omit<FoodLogItem, 'id'>>) => Promise<void>;
}

const MEAL_SLOTS: MealSlot[] = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const PORTION_OPTIONS: Array<{ value: PortionSize; label: string }> = [
  { value: 'half', label: 'Half (0.5×)' },
  { value: 'small', label: 'Small (0.75×)' },
  { value: 'medium', label: 'Medium (1×)' },
  { value: 'large', label: 'Large (1.3×)' },
];
const STYLE_OPTIONS: Array<{ value: PreparationStyle; label: string }> = [
  { value: 'homemade', label: 'Homemade (Light oil)' },
  { value: 'standard', label: 'Standard Recipe' },
  { value: 'restaurant', label: 'Restaurant / Hotel' },
];
const KB_CATEGORIES: Array<'All' | FoodCategory> = [
  'All',
  'South Indian Breakfast',
  'Indian Meals',
  'Protein Foods',
  'Snacks',
  'Beverages',
  'International Foods',
];

const QUICK_EXAMPLES = [
  '3 dosa with coconut chutney',
  '2 idli with sambar',
  '150g cooked rice and 100g chicken curry',
  '250ml milk',
  '2 chapati with paneer gravy',
  '1 plate chicken biryani',
  '2 boiled eggs and 2 bananas',
  '2 தோசை with சாம்பார்',
];

type SpeechRecognitionAlternativeLike = { transcript: string };
type SpeechRecognitionResultLike = { 0: SpeechRecognitionAlternativeLike };
type SpeechRecognitionEventLike = { results: ArrayLike<SpeechRecognitionResultLike> };
type SpeechRecognitionInstance = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function confidenceStyle(level: ConfidenceLevel): string {
  if (level === 'HIGH') {
    return 'bg-[#B6F23A]/15 text-[#B6F23A] border-[#B6F23A]/35';
  }
  if (level === 'MEDIUM') {
    return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
  }
  return 'bg-rose-500/15 text-rose-300 border-rose-500/35';
}

function dataTypeLabel(type: NutritionDataType): string {
  switch (type) {
    case 'verified_composition':
      return 'Verified USDA FDC';
    case 'standard_recipe_estimate':
      return 'Standard Indian Recipe';
    case 'user_recipe':
      return 'Custom User Entry';
    default:
      return 'Approximate Estimate';
  }
}

export const AiFoodScannerSection: React.FC<AiFoodScannerSectionProps> = ({
  selectedDate,
  onDateChange,
  onConfirmAddLogs,
}) => {
  const [inputText, setInputText] = useState('');
  const [mealSlot, setMealSlot] = useState<MealSlot>('Breakfast');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [assistantNote, setAssistantNote] = useState<string>('');
  const [previewItems, setPreviewItems] = useState<ResolvedFoodItem[]>([]);
  const [expandedAssumptions, setExpandedAssumptions] = useState<Record<string, boolean>>({});

  // Voice input state (en-IN / ta-IN)
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'ta-IN'>('en-IN');
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);

  // Manual RAG Knowledge Base Search state
  const [manualOpen, setManualOpen] = useState(false);
  const [manualQuery, setManualQuery] = useState('');
  const [manualCategory, setManualCategory] = useState<'All' | FoodCategory>('All');
  const [manualQty, setManualQty] = useState<number>(1);
  const [manualUnit, setManualUnit] = useState<ServingUnit>('piece');
  const [manualSelectedId, setManualSelectedId] = useState<string>('');

  const manualResults = useMemo(() => {
    const q = manualQuery.trim();
    if (!q) {
      const list =
        manualCategory === 'All'
          ? INDIAN_FOOD_KNOWLEDGE_BASE
          : INDIAN_FOOD_KNOWLEDGE_BASE.filter((r) => r.foodCategory === manualCategory);
      return list.slice(0, 12);
    }
    return searchFoodKnowledgeBase(
      q,
      { category: manualCategory === 'All' ? undefined : manualCategory },
      12
    ).map((c) => c.record);
  }, [manualQuery, manualCategory]);

  const previewTotals = useMemo(() => sumDeterministicMacros(previewItems), [previewItems]);

  const hasUnresolvedZeroItem = useMemo(
    () => previewItems.some((item) => item.status === 'unmatched' && item.macros.calories === 0),
    [previewItems]
  );

  // =========================================================================
  // Analyze Natural Language Input via Server-Side Gemini + RAG API
  // =========================================================================

  const handleAnalyzeFood = async (overrideText?: string) => {
    const text = (overrideText ?? inputText).trim();
    if (!text || isAnalyzing) return;

    setApiError(null);
    setVoiceNotice(null);
    setIsAnalyzing(true);

    try {
      const response = await authenticatedFetch('/api/nutrition/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, mealSlot }),
      });

      const data = (await response.json()) as Partial<NutritionParseResponse> & { error?: string };

      if (!response.ok) {
        setApiError(
          data.error || 'Could not analyze food description. Please retry or use Manual Food Search.'
        );
        return;
      }

      const items = Array.isArray(data.items) ? data.items : [];
      if (items.length === 0) {
        setApiError(
          'No recognizable food items were detected in that sentence. Try naming specific foods and quantities, or use Manual Food Search.'
        );
        return;
      }

      setPreviewItems(items);
      setAssistantNote(data.assistantNote || '');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : '';
      if (message.includes('sign in') || message.includes('verify your email')) {
        setApiError(message);
      } else {
        setApiError(
          'Network error while reaching the nutrition analysis server. You can still add verified Indian foods using Manual Food Search below.'
        );
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  // =========================================================================
  // Voice Input Handler (Web Speech API)
  // =========================================================================

  const toggleVoiceInput = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceNotice('Voice recognition is not supported in this browser. Type your meal above instead.');
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    setVoiceNotice(null);
    const recognition = new Ctor();
    recognition.lang = voiceLang;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        setInputText((prev) => (prev.trim() ? `${prev.trim()}, ${transcript}` : transcript));
      }
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error === 'not-allowed') {
        setVoiceNotice('Microphone permission was denied. Please allow mic access or type your meal.');
      } else if (event.error !== 'aborted') {
        setVoiceNotice('Could not capture voice audio clearly. Please try again or type your meal.');
      }
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  // =========================================================================
  // Manual Food Knowledge Base Add -> Confirmation Preview
  // =========================================================================

  const handleSelectManualRecord = (rec: FoodNutritionRecord) => {
    setManualSelectedId(rec.foodId);
    setManualUnit(rec.defaultUnit);
    setManualQty(rec.defaultUnit === 'g' || rec.defaultUnit === 'ml' ? rec.servingWeightGrams : 1);
  };

  const handleAddManualRecordToPreview = (rec: FoodNutritionRecord) => {
    const useUnit = manualSelectedId === rec.foodId ? manualUnit : rec.defaultUnit;
    const useQty =
      manualSelectedId === rec.foodId
        ? manualQty
        : rec.defaultUnit === 'g' || rec.defaultUnit === 'ml'
        ? rec.servingWeightGrams
        : 1;

    const resolved = buildResolvedItemFromRecord(rec, useQty, useUnit, 'medium', 'standard');
    setPreviewItems((prev) => [...prev, resolved]);
    setAssistantNote(
      'Added from FitMind verified Indian & global nutrition knowledge base. Review portions and confirm to save.'
    );
    setApiError(null);
  };

  // =========================================================================
  // Preview Item Interactive Edits (Pure Deterministic Recalculation)
  // =========================================================================

  const handleUpdatePreviewItem = (
    tempId: string,
    updates: Parameters<typeof recalculateResolvedItem>[1]
  ) => {
    setPreviewItems((prev) =>
      prev.map((item) => (item.tempId === tempId ? recalculateResolvedItem(item, updates) : item))
    );
  };

  const handleRemovePreviewItem = (tempId: string) => {
    setPreviewItems((prev) => prev.filter((item) => item.tempId !== tempId));
  };

  // =========================================================================
  // Confirm & Persist to Authenticated User's Firestore Food Log
  // =========================================================================

  const handleConfirmSave = async () => {
    if (previewItems.length === 0 || isSaving) return;
    setIsSaving(true);
    try {
      const timeLabel = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      const logsToCreate = previewItems.map((item) =>
        convertResolvedItemToFoodLog(item, mealSlot, selectedDate, timeLabel)
      );
      await onConfirmAddLogs(logsToCreate);
      setPreviewItems([]);
      setInputText('');
      setAssistantNote('');
      setApiError(null);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SurfaceCard className="p-6 space-y-5 border-[rgba(182,242,58,0.22)]">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#B6F23A]/15 text-[#B6F23A] border border-[#B6F23A]/30">
              <Sparkles className="h-4 w-4" />
            </span>
            <h2
              className="text-base sm:text-lg font-bold text-[#F5F7F2]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              AI Food Scanner &amp; Nutrition Logger
            </h2>
          </div>
          <p className="text-xs text-[#A0A89D]">
            Describe South Indian, North Indian, or global meals in English or Tamil. Nutrition is
            calculated deterministically from structured USDA &amp; Indian culinary records—never
            guessed.
          </p>
        </div>

        {/* Meal Category & Log Date Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-1.5 text-xs">
            <Calendar className="h-3.5 w-3.5 text-[#B6F23A]" />
            <span className="sr-only">Log Date</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => onDateChange(e.target.value)}
              className="bg-transparent text-xs font-mono text-[#F5F7F2] focus:outline-none"
            />
          </label>

          <select
            aria-label="Meal category"
            value={mealSlot}
            onChange={(e) => setMealSlot(e.target.value as MealSlot)}
            className="rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs font-semibold text-[#F5F7F2] focus:border-[#B6F23A]/50 focus:outline-none"
          >
            {MEAL_SLOTS.map((slot) => (
              <option key={slot} value={slot}>
                {slot}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Natural-Language Input Bar + Voice + Search / Manual Toggle */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleAnalyzeFood();
        }}
        className="space-y-3"
      >
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="What did you eat today? Example: 3 dosa with coconut chutney"
              aria-label="Natural language food description"
              maxLength={600}
              className="w-full rounded-xl border border-[rgba(182,242,58,0.2)] bg-[#0C100D] pl-4 pr-24 py-3 text-sm text-[#F5F7F2] placeholder:text-[#6F796F] focus:border-[#B6F23A]/60 focus:outline-none"
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {speechSupported && (
                <button
                  type="button"
                  onClick={() => setVoiceLang((l) => (l === 'en-IN' ? 'ta-IN' : 'en-IN'))}
                  title="Switch voice recognition language (English India / Tamil)"
                  className="rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#141A15] px-2 py-1 text-[10px] font-mono text-[#A0A89D] hover:text-[#F5F7F2]"
                >
                  {voiceLang === 'en-IN' ? 'EN' : 'தமிழ்'}
                </button>
              )}
              <button
                type="button"
                onClick={toggleVoiceInput}
                disabled={!speechSupported}
                title={
                  speechSupported
                    ? isListening
                      ? 'Stop voice input'
                      : `Speak food item (${voiceLang})`
                    : 'Voice input unavailable in this browser'
                }
                aria-label="Voice food input"
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                  isListening
                    ? 'border-rose-400 bg-rose-500/20 text-rose-300 animate-pulse'
                    : speechSupported
                    ? 'border-[rgba(182,242,58,0.18)] bg-[#141A15] text-[#B6F23A] hover:bg-[#1b241c]'
                    : 'border-white/10 bg-[#141A15] text-[#6F796F] opacity-50 cursor-not-allowed'
                }`}
              >
                {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={isAnalyzing || !inputText.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#B6F23A] px-5 py-3 text-xs font-bold text-[#080A08] hover:bg-[#c5f85a] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Analyzing...
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  Search Food
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setManualOpen((prev) => !prev)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                manualOpen
                  ? 'border-[#B6F23A]/50 bg-[#B6F23A]/15 text-[#B6F23A]'
                  : 'border-[rgba(182,242,58,0.18)] bg-[#141A15] text-[#F5F7F2] hover:border-[#B6F23A]/40'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              Manual Search
            </button>
          </div>
        </div>

        {/* Quick Examples Row */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#6F796F] mr-1">Try:</span>
          {QUICK_EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                setInputText(example);
                void handleAnalyzeFood(example);
              }}
              className="rounded-lg border border-[rgba(182,242,58,0.12)] bg-[#0C100D] px-2.5 py-1 text-[11px] text-[#A0A89D] hover:border-[#B6F23A]/40 hover:text-[#F5F7F2] transition-colors"
            >
              {example}
            </button>
          ))}
        </div>
      </form>

      {/* Voice Notice or API Error */}
      {voiceNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
          <Info className="h-4 w-4 shrink-0 text-amber-400" />
          <span>{voiceNotice}</span>
        </div>
      )}

      {apiError && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
            <span>{apiError}</span>
          </div>
          <button
            type="button"
            onClick={() => setApiError(null)}
            aria-label="Dismiss error"
            className="text-rose-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Manual Indian & International Food Knowledge Base Drawer */}
      {manualOpen && (
        <div className="rounded-2xl border border-[rgba(182,242,58,0.18)] bg-[#0C100D] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-[#F5F7F2]">
                Manual Indian &amp; Global Food Search ({INDIAN_FOOD_KNOWLEDGE_BASE.length} verified records)
              </h3>
              <p className="text-[11px] text-[#A0A89D]">
                Supports English, Tamil script (தோசை, இட்லி, சாம்பார்), and transliterations (dosai, idly, thayir, biriyani).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setManualOpen(false)}
              className="text-xs text-[#A0A89D] hover:text-[#F5F7F2]"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5 relative">
              <Search className="h-3.5 w-3.5 text-[#6F796F] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={manualQuery}
                onChange={(e) => setManualQuery(e.target.value)}
                placeholder="Search dosa, idli, pongal, biryani, milk, தோசை..."
                className="w-full rounded-xl border border-[rgba(182,242,58,0.15)] bg-[#121713] pl-9 pr-3 py-2 text-xs text-[#F5F7F2] placeholder:text-[#6F796F] focus:border-[#B6F23A]/50 focus:outline-none"
              />
            </div>

            <select
              aria-label="Food category filter"
              value={manualCategory}
              onChange={(e) => setManualCategory(e.target.value as 'All' | FoodCategory)}
              className="sm:col-span-3 rounded-xl border border-[rgba(182,242,58,0.15)] bg-[#121713] px-3 py-2 text-xs text-[#F5F7F2]"
            >
              {KB_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <input
              type="number"
              aria-label="Manual quantity"
              step="0.5"
              min="0.1"
              max="2000"
              value={manualQty}
              onChange={(e) => setManualQty(Math.max(0.1, Number(e.target.value) || 1))}
              className="sm:col-span-2 rounded-xl border border-[rgba(182,242,58,0.15)] bg-[#121713] px-3 py-2 font-mono text-xs text-[#F5F7F2]"
            />

            <select
              aria-label="Manual serving unit"
              value={manualUnit}
              onChange={(e) => setManualUnit(e.target.value as ServingUnit)}
              className="sm:col-span-2 rounded-xl border border-[rgba(182,242,58,0.15)] bg-[#121713] px-3 py-2 text-xs text-[#F5F7F2]"
            >
              {ALL_SERVING_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-[rgba(182,242,58,0.08)] pr-1">
            {manualResults.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#A0A89D]">
                No matching foods in the knowledge base. Try another spelling or category.
              </p>
            ) : (
              manualResults.map((rec) => {
                const isSelected = manualSelectedId === rec.foodId;
                const servingKcal = Math.round(
                  (rec.caloriesPer100g * rec.servingWeightGrams) / 100
                );
                return (
                  <div
                    key={rec.foodId}
                    onClick={() => handleSelectManualRecord(rec)}
                    className={`py-2.5 px-2 flex items-center justify-between gap-3 cursor-pointer rounded-lg transition-colors ${
                      isSelected ? 'bg-[#B6F23A]/10' : 'hover:bg-[#141A15]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F5F7F2] truncate">
                        {rec.foodName}{' '}
                        <span className="font-normal text-[#6F796F]">· {rec.foodCategory}</span>
                      </p>
                      <p className="text-[11px] text-[#A0A89D] truncate">
                        {rec.servingDescription} (~{servingKcal} kcal) ·{' '}
                        <span className="font-mono text-[#6F796F]">
                          {rec.caloriesPer100g} kcal/100g
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAddManualRecordToPreview(rec);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#B6F23A] px-3 py-1.5 text-[11px] font-bold text-[#080A08] hover:bg-[#c5f85a] shrink-0"
                    >
                      <Plus className="h-3 w-3" />
                      Add Food
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* USER CONFIRMATION PREVIEW (NEVER AUTO-SAVES WITHOUT CONFIRMATION)   */}
      {/* =================================================================== */}
      {previewItems.length > 0 && (
        <div className="rounded-2xl border border-[#B6F23A]/30 bg-[#0C100D] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[rgba(182,242,58,0.12)]">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#B6F23A]" />
                <h3 className="text-sm font-bold text-[#F5F7F2]">
                  Review &amp; Confirm Nutrition Preview ({previewItems.length}{' '}
                  {previewItems.length === 1 ? 'item' : 'items'} → {mealSlot} · {selectedDate})
                </h3>
              </div>
              {assistantNote && <p className="text-xs text-[#A0A89D]">{assistantNote}</p>}
            </div>

            <button
              type="button"
              onClick={() => {
                setPreviewItems([]);
                setAssistantNote('');
              }}
              className="text-xs text-[#A0A89D] hover:text-rose-300"
            >
              Clear Preview
            </button>
          </div>

          {/* Combined Totals Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 rounded-xl bg-[#121713] border border-[rgba(182,242,58,0.14)] p-3">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#6F796F]">Total Calories</p>
              <p className="text-base font-bold font-mono text-[#B6F23A] tabular-nums">
                {previewTotals.calories} kcal
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#6F796F]">Protein</p>
              <p className="text-sm font-bold font-mono text-[#F5F7F2] tabular-nums">
                {previewTotals.proteinG}g
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#6F796F]">Carbs</p>
              <p className="text-sm font-bold font-mono text-[#F5F7F2] tabular-nums">
                {previewTotals.carbsG}g
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#6F796F]">Fat</p>
              <p className="text-sm font-bold font-mono text-[#F5F7F2] tabular-nums">
                {previewTotals.fatG}g
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#6F796F]">Fiber</p>
              <p className="text-sm font-bold font-mono text-[#F5F7F2] tabular-nums">
                {previewTotals.fiberG}g
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#6F796F]">Resolved Weight</p>
              <p className="text-sm font-bold font-mono text-[#A0A89D] tabular-nums">
                {previewTotals.consumedWeightGrams}g
              </p>
            </div>
          </div>

          {/* Individual Food Item Cards */}
          <div className="space-y-3">
            {previewItems.map((item) => {
              const showAssumptions = Boolean(expandedAssumptions[item.tempId]);
              const isWeightUnit = item.servingUnit === 'g' || item.servingUnit === 'kg' || item.servingUnit === 'ml';

              return (
                <div
                  key={item.tempId}
                  className="rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#121713] p-4 space-y-3"
                >
                  {/* Card Top Row */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-bold text-[#F5F7F2]">{item.foodName}</h4>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-mono font-semibold ${confidenceStyle(
                            item.confidence
                          )}`}
                        >
                          {item.confidence} CONFIDENCE
                        </span>
                        <span className="rounded-md border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-2 py-0.5 text-[10px] text-[#A0A89D]">
                          {dataTypeLabel(item.dataType)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#A0A89D]">
                        {item.weightResolutionNote} ·{' '}
                        <span className="text-[#6F796F]">Source: {item.sourceName}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right font-mono tabular-nums">
                        <p className="text-sm font-bold text-[#B6F23A]">
                          {item.macros.calories} kcal
                        </p>
                        <p className="text-[11px] text-[#A0A89D]">
                          {item.macros.proteinG}g P · {item.macros.carbsG}g C · {item.macros.fatG}g
                          F · {item.macros.fiberG}g Fib
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemovePreviewItem(item.tempId)}
                        aria-label={`Remove ${item.foodName}`}
                        title="Remove food"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.14)] bg-[#0C100D] text-[#A0A89D] hover:text-rose-400 hover:border-rose-400/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Clarification Prompts (Ambiguous / Unknown) */}
                  {item.clarificationQuestions.length > 0 && (
                    <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200 space-y-1">
                      {item.clarificationQuestions.map((q, idx) => (
                        <p key={idx} className="flex items-start gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400 mt-0.5" />
                          <span>{q}</span>
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Editable Portion Controls */}
                  {item.matchedRecord ? (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                      <label className="space-y-1">
                        <span className="text-[10px] uppercase tracking-wider text-[#6F796F]">
                          Quantity
                        </span>
                        <input
                          type="number"
                          step={isWeightUnit ? '10' : '0.5'}
                          min="0.1"
                          max="5000"
                          value={item.quantity}
                          onChange={(e) =>
                            handleUpdatePreviewItem(item.tempId, {
                              quantity: Math.max(0.1, Number(e.target.value) || 0.1),
                              customWeightOverrideGrams: null,
                            })
                          }
                          className="w-full rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-1.5 font-mono text-xs text-[#F5F7F2]"
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="text-[10px] uppercase tracking-wider text-[#6F796F]">
                          Serving Unit
                        </span>
                        <select
                          value={item.servingUnit}
                          onChange={(e) =>
                            handleUpdatePreviewItem(item.tempId, {
                              servingUnit: e.target.value as ServingUnit,
                              customWeightOverrideGrams: null,
                            })
                          }
                          className="w-full rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-1.5 text-xs text-[#F5F7F2]"
                        >
                          {ALL_SERVING_UNITS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="text-[10px] uppercase tracking-wider text-[#6F796F]">
                          Portion Size
                        </span>
                        <select
                          value={item.portionSize}
                          disabled={isWeightUnit}
                          onChange={(e) =>
                            handleUpdatePreviewItem(item.tempId, {
                              portionSize: e.target.value as PortionSize,
                              customWeightOverrideGrams: null,
                            })
                          }
                          className="w-full rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-1.5 text-xs text-[#F5F7F2] disabled:opacity-50"
                        >
                          {PORTION_OPTIONS.map((p) => (
                            <option key={p.value} value={p.value}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="text-[10px] uppercase tracking-wider text-[#6F796F]">
                          Cooking Style
                        </span>
                        <select
                          value={item.preparationStyle}
                          onChange={(e) =>
                            handleUpdatePreviewItem(item.tempId, {
                              preparationStyle: e.target.value as PreparationStyle,
                            })
                          }
                          className="w-full rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-1.5 text-xs text-[#F5F7F2]"
                        >
                          {STYLE_OPTIONS.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="text-[10px] uppercase tracking-wider text-[#6F796F]">
                          Exact Grams (g)
                        </span>
                        <input
                          type="number"
                          min="1"
                          max="5000"
                          value={Math.round(item.consumedWeightGrams)}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (val > 0) {
                              handleUpdatePreviewItem(item.tempId, {
                                customWeightOverrideGrams: val,
                              });
                            }
                          }}
                          className="w-full rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-1.5 font-mono text-xs text-[#F5F7F2]"
                        />
                      </label>
                    </div>
                  ) : (
                    /* Unmatched Food: Manual Verified Label Entry Fallback */
                    <div className="space-y-2.5 rounded-lg border border-rose-500/20 bg-[#0C100D] p-3">
                      <p className="text-[11px] font-semibold text-rose-200">
                        Unknown Food — Enter Nutrition Manually or Pick a Closest Match Below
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
                          <label key={field} className="space-y-1">
                            <span className="text-[10px] text-[#A0A89D]">{label}</span>
                            <input
                              type="number"
                              min={0}
                              step="0.5"
                              value={item.manualOverride?.[field] ?? 0}
                              onChange={(e) => {
                                const nextManual = {
                                  calories: item.manualOverride?.calories ?? 0,
                                  proteinG: item.manualOverride?.proteinG ?? 0,
                                  carbsG: item.manualOverride?.carbsG ?? 0,
                                  fatG: item.manualOverride?.fatG ?? 0,
                                  fiberG: item.manualOverride?.fiberG ?? 0,
                                  [field]: Math.max(0, Number(e.target.value) || 0),
                                };
                                handleUpdatePreviewItem(item.tempId, {
                                  manualOverride: nextManual,
                                });
                              }}
                              className="w-full rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#121713] px-2 py-1.5 font-mono text-xs text-[#F5F7F2]"
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Related Variant Switcher (Plain vs Masala vs Rava vs Set Dosa, etc.) */}
                  {item.alternativeMatches.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] text-[#6F796F]">
                        {item.matchedRecord ? 'Switch variant:' : 'Closest verified matches:'}
                      </span>
                      {item.alternativeMatches.map((alt) => (
                        <button
                          key={alt.foodId}
                          type="button"
                          onClick={() =>
                            handleUpdatePreviewItem(item.tempId, { foodId: alt.foodId })
                          }
                          className="rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-1 text-[11px] text-[#A0A89D] hover:border-[#B6F23A]/50 hover:text-[#B6F23A] transition-colors"
                        >
                          {alt.foodName}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Expandable Source & Assumptions Audit Drawer */}
                  <div className="pt-1 border-t border-[rgba(182,242,58,0.08)]">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedAssumptions((prev) => ({
                          ...prev,
                          [item.tempId]: !prev[item.tempId],
                        }))
                      }
                      className="inline-flex items-center gap-1 text-[11px] text-[#A0A89D] hover:text-[#F5F7F2]"
                    >
                      {showAssumptions ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                      Source provenance &amp; calculation assumptions ({item.assumptions.length})
                    </button>

                    {showAssumptions && (
                      <div className="mt-2 space-y-1.5 rounded-lg bg-[#0C100D] p-3 text-[11px] text-[#A0A89D]">
                        <p>
                          <span className="font-semibold text-[#F5F7F2]">Reference:</span>{' '}
                          {item.sourceReference} ({item.sourceVersion})
                        </p>
                        {item.matchedRecord && (
                          <p className="font-mono text-[#6F796F]">
                            Per 100g: {item.matchedRecord.caloriesPer100g} kcal ·{' '}
                            {item.matchedRecord.proteinPer100g}g P ·{' '}
                            {item.matchedRecord.carbohydratesPer100g}g C ·{' '}
                            {item.matchedRecord.fatPer100g}g F · {item.matchedRecord.fiberPer100g}g
                            Fiber
                          </p>
                        )}
                        <ul className="list-disc pl-4 space-y-0.5">
                          {item.assumptions.map((a, i) => (
                            <li key={i}>{a}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Confirm Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-[11px] text-[#A0A89D]">
              {hasUnresolvedZeroItem
                ? 'One or more unknown items have 0 kcal. Pick a match, enter nutrition manually, or remove them before saving.'
                : 'Totals update Nutrition Planner, Dashboard, and AI Analytics immediately upon confirmation.'}
            </p>
            <button
              type="button"
              disabled={isSaving || previewItems.length === 0}
              onClick={() => void handleConfirmSave()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#B6F23A] px-5 py-2.5 text-xs font-bold text-[#080A08] hover:bg-[#c5f85a] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving to Food Log...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Confirm &amp; Add to Food Log
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </SurfaceCard>
  );
};
