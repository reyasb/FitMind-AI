import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Clock,
  Dumbbell,
  Edit3,
  Flame,
  HeartPulse,
  Loader2,
  Plus,
  RefreshCw,
  Repeat,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useFitMind } from '../../context/FitMindContext';
import {
  FULL_EXERCISE_LIBRARY,
  getExercisesForUserEquipment,
} from '../../lib/fitnessEngine';
import {
  generatePersonalizedWorkoutPlanWithAI,
  StructuredAiWorkoutPlan,
} from '../../services/firebaseAiService';
import {
  ExperienceLevel,
  FitnessGoal,
  PlannedExercise,
  TrainingLocation,
  TrainingSplit,
} from '../../types/fitness';
import {
  DemoNotice,
  EmptyState,
  Modal,
  ModuleHeader,
  ProgressBar,
  SkeletonBlock,
  SurfaceCard,
} from '../ui/Primitives';

const GOALS: FitnessGoal[] = [
  'Bulk / Muscle Gain',
  'Cut / Fat Loss',
  'Body Recomposition',
  'Strength',
  'Endurance',
  'General Fitness',
];
const LEVELS: ExperienceLevel[] = ['Beginner', 'Intermediate', 'Advanced'];
const SPLITS: TrainingSplit[] = [
  'Push/Pull/Legs',
  'Upper/Lower',
  'Full Body',
  'Bro Split',
  'Custom',
];
const EQUIPMENT_OPTIONS = [
  'Full gym equipment',
  'Barbell',
  'Dumbbells',
  'Cables',
  'Pull-Up Bar',
  'Bench',
  'Machine',
  'Resistance bands',
  'Bodyweight only',
];
const MUSCLE_OPTIONS = ['Chest', 'Back', 'Quads', 'Hamstrings', 'Shoulders', 'Arms', 'Core'];

export const WorkoutPlannerModule: React.FC = () => {
  const {
    profile,
    plannerConfig,
    weekPlan,
    updatePlannerConfig,
    regenerateWeekPlan,
    updateWeekPlan,
    loadDayIntoTracker,
    pushToast,
  } = useFitMind();

  const [selectedDayKey, setSelectedDayKey] = useState<string>(weekPlan[0]?.dayKey ?? 'mon');
  const [editMode, setEditMode] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [customFocus, setCustomFocus] = useState('');
  const [aiPlanMeta, setAiPlanMeta] = useState<StructuredAiWorkoutPlan | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);
  const [librarySearch, setLibrarySearch] = useState('');
  const [showAllExercises, setShowAllExercises] = useState(false);

  const activeDay = weekPlan.find((d) => d.dayKey === selectedDayKey) ?? weekPlan[0];

  const handleGenerateTemplate = () => {
    setAiError(null);
    setGenerating(true);
    window.setTimeout(() => {
      regenerateWeekPlan(plannerConfig);
      setGenerating(false);
    }, 250);
  };

  const handleGenerateAiPlan = async () => {
    if (generatingAi) return;
    setAiError(null);
    setGeneratingAi(true);
    try {
      const generated = await generatePersonalizedWorkoutPlanWithAI({
        profile,
        plannerConfig,
        customFocus,
      });
      setAiPlanMeta(generated);
      updateWeekPlan(generated.weeklySchedule);
      const firstTraining = generated.weeklySchedule.find((d) => !d.isRestDay);
      if (firstTraining) {
        setSelectedDayKey(firstTraining.dayKey);
      }
      pushToast(`AI workout plan "${generated.planTitle}" generated & saved to Firestore!`);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not generate an AI workout plan right now. You can retry or use Quick Template Split.';
      setAiError(msg);
      pushToast(msg, 'error');
    } finally {
      setGeneratingAi(false);
    }
  };

  const toggleEquipment = (item: string) => {
    const exists = plannerConfig.equipment.includes(item);
    const next = exists
      ? plannerConfig.equipment.filter((e) => e !== item)
      : [...plannerConfig.equipment, item];
    updatePlannerConfig({
      ...plannerConfig,
      equipment: next.length ? next : ['Bodyweight only'],
    });
  };

  const toggleMuscle = (muscle: string) => {
    const exists = plannerConfig.preferredMuscles.includes(muscle);
    const next = exists
      ? plannerConfig.preferredMuscles.filter((m) => m !== muscle)
      : [...plannerConfig.preferredMuscles, muscle];
    updatePlannerConfig({ ...plannerConfig, preferredMuscles: next });
  };

  const mutateActiveExercises = (updater: (list: PlannedExercise[]) => PlannedExercise[]) => {
    if (!activeDay) return;
    const nextWeek = weekPlan.map((day) =>
      day.dayKey === activeDay.dayKey
        ? {
            ...day,
            isRestDay: false,
            exercises: updater(day.exercises),
          }
        : day
    );
    updateWeekPlan(nextWeek);
  };

  const handleAddOrReplaceExercise = (template: PlannedExercise) => {
    if (!activeDay) return;
    const cloned: PlannedExercise = {
      ...template,
      id: `ex-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    };
    if (replaceTargetId) {
      mutateActiveExercises((list) =>
        list.map((ex) => (ex.id === replaceTargetId ? cloned : ex))
      );
      pushToast(`Replaced exercise with ${template.name}.`);
    } else {
      mutateActiveExercises((list) => [...list, cloned]);
      pushToast(`Added ${template.name} to ${activeDay.dayName}.`);
    }
    setAddModalOpen(false);
    setReplaceTargetId(null);
  };

  const handleMoveExercise = (index: number, direction: -1 | 1) => {
    mutateActiveExercises((list) => {
      const target = index + direction;
      if (target < 0 || target >= list.length) return list;
      const copy = [...list];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleRemoveExercise = (id: string) => {
    mutateActiveExercises((list) => list.filter((ex) => ex.id !== id));
    pushToast('Exercise removed from schedule.', 'info');
  };

  const handleEditExerciseField = (
    id: string,
    field: 'sets' | 'reps' | 'restSeconds' | 'notes',
    value: string | number
  ) => {
    mutateActiveExercises((list) =>
      list.map((ex) => (ex.id === id ? { ...ex, [field]: value } : ex))
    );
  };

  // Muscle group weekly set distribution
  const muscleDistribution = useMemo(() => {
    const counts: Record<string, number> = {};
    weekPlan.forEach((day) => {
      day.exercises.forEach((ex) => {
        counts[ex.muscleGroup] = (counts[ex.muscleGroup] ?? 0) + ex.sets;
      });
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [weekPlan]);

  const effectiveAccess =
    plannerConfig.location === 'Home'
      ? 'Home workout'
      : plannerConfig.location === 'Both'
      ? 'Both'
      : 'Commercial gym';

  const equipmentMatchedPool = useMemo(
    () => getExercisesForUserEquipment(effectiveAccess, plannerConfig.equipment),
    [effectiveAccess, plannerConfig.equipment]
  );

  const librarySource = showAllExercises ? FULL_EXERCISE_LIBRARY : equipmentMatchedPool;
  const filteredLibrary = librarySource.filter(
    (e) =>
      e.name.toLowerCase().includes(librarySearch.toLowerCase()) ||
      e.muscleGroup.toLowerCase().includes(librarySearch.toLowerCase()) ||
      e.equipment.toLowerCase().includes(librarySearch.toLowerCase())
  );

  const activeTrainingDaysCount = weekPlan.filter((d) => !d.isRestDay).length;
  const weeklyDurationTotal = weekPlan.reduce((sum, d) => sum + d.durationMin, 0);

  return (
    <div className="space-y-6">
      <ModuleHeader
        meta={`Module 03 · Synced with ${profile.firstName}’s Goal (${profile.primaryGoal}) · ${profile.gymAccess}`}
        title="AI Workout Planner"
        subtitle="Configure your goal, split architecture, and available equipment — exercises automatically respect your gym or home equipment setup."
        action={
          <>
            <button
              type="button"
              disabled={generatingAi}
              onClick={() => void handleGenerateAiPlan()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#B6F23A] px-4 py-2.5 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] transition-colors lime-glow-btn whitespace-nowrap disabled:opacity-60"
            >
              {generatingAi ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Generating AI Plan...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  Generate AI Plan
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => pushToast('Workout plan is synced to your Cloud Firestore account.')}
              className="inline-flex items-center gap-2 rounded-xl border border-[rgba(182,242,58,0.18)] bg-[#171E18] px-4 py-2.5 text-xs font-semibold text-[#F5F7F2] hover:border-[#B6F23A]/40 transition-colors whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" />
              Saved to Cloud
            </button>
          </>
        }
      />

      {/* Configuration Panel */}
      <SurfaceCard className="p-6 space-y-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[rgba(182,242,58,0.1)] pb-4">
          <div>
            <h2 className="text-base font-bold text-[#F5F7F2]">Program Configuration</h2>
            <p className="text-xs text-[#A0A89D]">
              Tailored to your Firestore profile — adjust parameters and click Generate AI Plan
            </p>
          </div>
          <button
            type="button"
            disabled={generating || generatingAi}
            onClick={handleGenerateTemplate}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B6F23A] hover:underline self-start sm:self-auto disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Quick Template Split
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <label className="space-y-1.5">
            <span className="text-xs text-[#A0A89D]">Primary Goal</span>
            <select
              value={plannerConfig.goal}
              onChange={(e) =>
                updatePlannerConfig({ ...plannerConfig, goal: e.target.value as FitnessGoal })
              }
              className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2] focus:border-[#B6F23A]/50 focus:outline-none"
            >
              {GOALS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs text-[#A0A89D]">Experience Level</span>
            <select
              value={plannerConfig.experience}
              onChange={(e) =>
                updatePlannerConfig({
                  ...plannerConfig,
                  experience: e.target.value as ExperienceLevel,
                })
              }
              className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2] focus:border-[#B6F23A]/50 focus:outline-none"
            >
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs text-[#A0A89D]">Workout Split</span>
            <select
              value={plannerConfig.split}
              onChange={(e) =>
                updatePlannerConfig({ ...plannerConfig, split: e.target.value as TrainingSplit })
              }
              className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2] focus:border-[#B6F23A]/50 focus:outline-none"
            >
              {SPLITS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs text-[#A0A89D]">Days / Week & Duration</span>
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Training days per week"
                value={plannerConfig.daysPerWeek}
                onChange={(e) =>
                  updatePlannerConfig({
                    ...plannerConfig,
                    daysPerWeek: Number(e.target.value),
                  })
                }
                className="rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-2.5 py-2 text-xs font-mono text-[#F5F7F2]"
              >
                {[2, 3, 4, 5, 6].map((d) => (
                  <option key={d} value={d}>
                    {d} days
                  </option>
                ))}
              </select>
              <select
                aria-label="Session duration"
                value={plannerConfig.sessionDurationMin}
                onChange={(e) =>
                  updatePlannerConfig({
                    ...plannerConfig,
                    sessionDurationMin: Number(e.target.value),
                  })
                }
                className="rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-2.5 py-2 text-xs font-mono text-[#F5F7F2]"
              >
                {[30, 45, 60, 90].map((m) => (
                  <option key={m} value={m}>
                    {m} min
                  </option>
                ))}
              </select>
            </div>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs text-[#A0A89D]">Environment</span>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#0C100D] p-1 border border-[rgba(182,242,58,0.14)]">
              {(['Gym', 'Home', 'Both'] as TrainingLocation[]).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => updatePlannerConfig({ ...plannerConfig, location: loc })}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                    plannerConfig.location === loc
                      ? 'bg-[#B6F23A] text-[#080A08]'
                      : 'text-[#A0A89D] hover:text-[#F5F7F2]'
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>
          </label>
        </div>

        {/* Equipment & Preferred Muscle Group Selectors */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 pt-2 border-t border-[rgba(182,242,58,0.08)]">
          <div className="space-y-2">
            <span className="text-xs text-[#A0A89D]">
              Available Equipment ({equipmentMatchedPool.length} compatible exercises)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {EQUIPMENT_OPTIONS.map((eq) => {
                const active = plannerConfig.equipment.includes(eq);
                return (
                  <button
                    key={eq}
                    type="button"
                    onClick={() => toggleEquipment(eq)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-[#171E18] border-[#B6F23A]/40 text-[#B6F23A]'
                        : 'bg-[#0C100D] border-[rgba(182,242,58,0.1)] text-[#6F796F] hover:text-[#F5F7F2]'
                    }`}
                  >
                    {eq}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs text-[#A0A89D]">Priority Muscle Groups</span>
            <div className="flex flex-wrap gap-1.5">
              {MUSCLE_OPTIONS.map((m) => {
                const active = plannerConfig.preferredMuscles.includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleMuscle(m)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-[#171E18] border-[#B6F23A]/40 text-[#B6F23A]'
                        : 'bg-[#0C100D] border-[rgba(182,242,58,0.1)] text-[#6F796F] hover:text-[#F5F7F2]'
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        {/* Optional AI Focus / Coaching Request */}
        <div className="pt-3 border-t border-[rgba(182,242,58,0.08)] flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex-1 space-y-1.5">
            <span className="text-xs text-[#A0A89D]">
              Custom AI Coaching Notes (Optional — e.g., focus areas, low-impact knees, core finisher)
            </span>
            <input
              type="text"
              value={customFocus}
              onChange={(e) => setCustomFocus(e.target.value)}
              maxLength={300}
              placeholder="e.g., Emphasize upper back & shoulders, include 10-min mobility warm-up..."
              className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3.5 py-2 text-xs text-[#F5F7F2] placeholder:text-[#6F796F] focus:border-[#B6F23A]/50 focus:outline-none"
            />
          </label>
          <button
            type="button"
            disabled={generatingAi}
            onClick={() => void handleGenerateAiPlan()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] disabled:opacity-60 whitespace-nowrap"
          >
            {generatingAi ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Building Plan...
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                Generate With Firebase AI
              </>
            )}
          </button>
        </div>

        {aiError && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
              <p className="leading-relaxed">{aiError}</p>
            </div>
            <button
              type="button"
              onClick={handleGenerateTemplate}
              className="rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/25 whitespace-nowrap"
            >
              Use Quick Template
            </button>
          </div>
        )}
      </SurfaceCard>

      {/* AI Generated Program Summary & Recovery Recommendations */}
      {aiPlanMeta && (
        <SurfaceCard accent className="p-6 space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[rgba(182,242,58,0.12)] pb-3.5">
            <div>
              <p className="text-[11px] font-semibold text-[#B6F23A] inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                Firebase AI Personalized Program
              </p>
              <h2 className="text-base font-bold text-[#F5F7F2] mt-0.5">{aiPlanMeta.planTitle}</h2>
            </div>
            <span className="self-start sm:self-auto rounded-lg bg-[#171E18] border border-[#B6F23A]/35 px-3 py-1 text-xs font-semibold text-[#B6F23A]">
              Difficulty: {aiPlanMeta.difficultyLevel}
            </span>
          </div>

          <p className="text-xs text-[#D8E2D6] leading-relaxed">{aiPlanMeta.summary}</p>

          {aiPlanMeta.recoveryRecommendations.length > 0 && (
            <div className="space-y-2.5 pt-1">
              <p className="text-xs font-bold text-[#F5F7F2] inline-flex items-center gap-1.5">
                <HeartPulse className="h-3.5 w-3.5 text-[#B6F23A]" />
                Recovery Recommendations
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {aiPlanMeta.recoveryRecommendations.map((rec, idx) => (
                  <div
                    key={`${rec.category}-${idx}`}
                    className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.12)] p-3.5 space-y-1"
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#B6F23A]">
                      {rec.category}
                    </p>
                    <p className="text-xs font-semibold text-[#F5F7F2]">{rec.title}</p>
                    <p className="text-[11px] text-[#A0A89D] leading-relaxed">{rec.guidance}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </SurfaceCard>
      )}

      {weekPlan.length === 0 || !activeDay ? (
        <SurfaceCard className="p-8">
          <EmptyState
            icon={<Dumbbell className="h-5 w-5" />}
            title="No Weekly Split Generated Yet"
            description="Generate your personalized training week based on your selected goal, experience level, and available equipment."
            action={
              <button
                type="button"
                disabled={generatingAi}
                onClick={() => void handleGenerateAiPlan()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#B6F23A] px-5 py-2.5 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Generate My AI Workout Plan
              </button>
            }
          />
        </SurfaceCard>
      ) : (
        <>
          {/* Weekly Schedule Selector (Mon–Sun) */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
            {weekPlan.map((day) => {
              const isSelected = day.dayKey === activeDay.dayKey;
              return (
                <button
                  key={day.dayKey}
                  type="button"
                  onClick={() => setSelectedDayKey(day.dayKey)}
                  className={`rounded-2xl border p-3.5 text-left transition-all duration-150 ${
                    isSelected
                      ? 'bg-[#171E18] border-[#B6F23A]/45'
                      : 'bg-[#121713] border-[rgba(182,242,58,0.12)] hover:border-[rgba(182,242,58,0.24)]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={
                        isSelected ? 'font-bold text-[#B6F23A]' : 'font-semibold text-[#A0A89D]'
                      }
                    >
                      {day.dayName}
                    </span>
                    <span className="font-mono text-[11px] text-[#6F796F] tabular-nums">
                      {day.isRestDay ? 'Rest' : `${day.durationMin}m`}
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-semibold text-[#F5F7F2] line-clamp-2 leading-snug">
                    {day.title}
                  </p>
                  <p className="mt-1 text-[11px] text-[#6F796F] truncate">
                    {day.isRestDay ? 'Recovery' : `${day.exercises.length} exercises`}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Exercise Plan Table + Muscle Distribution */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <SurfaceCard className="p-6 xl:col-span-8 space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-[rgba(182,242,58,0.1)]">
                <div>
                  <p className="text-xs font-medium text-[#B6F23A]">
                    {activeDay.dayName} ·{' '}
                    {activeDay.isRestDay
                      ? 'Rest & Recovery'
                      : `${activeDay.durationMin} min · ~${activeDay.estimatedKcal} kcal est.`}
                  </p>
                  <h2 className="text-lg font-bold text-[#F5F7F2] mt-0.5">{activeDay.title}</h2>
                  <p className="text-xs text-[#A0A89D]">{activeDay.focus}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditMode((p) => !p)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      editMode
                        ? 'border-[#B6F23A]/45 bg-[#171E18] text-[#B6F23A]'
                        : 'border-[rgba(182,242,58,0.14)] bg-[#0C100D] text-[#A0A89D] hover:text-[#F5F7F2]'
                    }`}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    {editMode ? 'Done Editing' : 'Edit Plan'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setReplaceTargetId(null);
                      setAddModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[rgba(182,242,58,0.18)] bg-[#171E18] px-3 py-2 text-xs font-semibold text-[#F5F7F2] hover:border-[#B6F23A]/40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Exercise
                  </button>

                  {!activeDay.isRestDay && (
                    <button
                      type="button"
                      onClick={() => loadDayIntoTracker(activeDay)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23A] px-3.5 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] transition-colors"
                    >
                      Start Workout
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {generating || generatingAi ? (
                <div className="space-y-3 py-2">
                  <SkeletonBlock className="h-14 w-full" />
                  <SkeletonBlock className="h-14 w-full" />
                  <SkeletonBlock className="h-14 w-full" />
                  <SkeletonBlock className="h-14 w-full" />
                </div>
              ) : activeDay.exercises.length === 0 ? (
                <EmptyState
                  icon={<Dumbbell className="h-5 w-5" />}
                  title="Scheduled Recovery Day"
                  description="Prioritize light walking, mobility flow, and quality sleep. You can also convert this day into a training session by adding exercises."
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        setReplaceTargetId(null);
                        setAddModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Exercise to {activeDay.dayName}
                    </button>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {activeDay.exercises.map((ex, idx) => (
                    <div
                      key={ex.id}
                      className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.1)] p-4 flex flex-col gap-3"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#171E18] font-mono text-xs font-semibold text-[#B6F23A] tabular-nums">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#F5F7F2]">{ex.name}</p>
                            <p className="text-xs text-[#A0A89D]">
                              {ex.muscleGroup} · {ex.equipment} · Rest {ex.restSeconds}s
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pl-10 sm:pl-0 shrink-0">
                          {editMode ? (
                            <>
                              <input
                                type="number"
                                min={1}
                                max={10}
                                aria-label="Sets"
                                value={ex.sets}
                                onChange={(e) =>
                                  handleEditExerciseField(
                                    ex.id,
                                    'sets',
                                    Math.max(1, Number(e.target.value) || 1)
                                  )
                                }
                                className="w-14 rounded-lg border border-[rgba(182,242,58,0.2)] bg-[#121713] px-2 py-1 font-mono text-xs text-[#F5F7F2]"
                              />
                              <span className="text-xs text-[#6F796F]">×</span>
                              <input
                                type="text"
                                aria-label="Reps"
                                value={ex.reps}
                                onChange={(e) =>
                                  handleEditExerciseField(ex.id, 'reps', e.target.value)
                                }
                                className="w-20 rounded-lg border border-[rgba(182,242,58,0.2)] bg-[#121713] px-2 py-1 font-mono text-xs text-[#F5F7F2]"
                              />
                            </>
                          ) : (
                            <span className="font-mono text-xs font-semibold text-[#B6F23A] tabular-nums mr-1">
                              {ex.sets} × {ex.reps}
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => handleMoveExercise(idx, -1)}
                            disabled={idx === 0}
                            aria-label="Move exercise up"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.12)] bg-[#121713] text-[#A0A89D] hover:text-[#F5F7F2] disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveExercise(idx, 1)}
                            disabled={idx === activeDay.exercises.length - 1}
                            aria-label="Move exercise down"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.12)] bg-[#121713] text-[#A0A89D] hover:text-[#F5F7F2] disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReplaceTargetId(ex.id);
                              setAddModalOpen(true);
                            }}
                            aria-label={`Replace ${ex.name}`}
                            title="Replace exercise"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.12)] bg-[#121713] text-[#A0A89D] hover:text-[#B6F23A]"
                          >
                            <Repeat className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveExercise(ex.id)}
                            aria-label={`Remove ${ex.name}`}
                            title="Remove exercise"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.12)] bg-[#121713] text-[#A0A89D] hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <p className="text-xs text-[#6F796F] pl-10 leading-relaxed">{ex.notes}</p>
                    </div>
                  ))}
                </div>
              )}
            </SurfaceCard>

            {/* Muscle Group Distribution & Weekly Totals */}
            <SurfaceCard className="p-6 xl:col-span-4 space-y-6 h-fit">
              <div>
                <h2 className="text-base font-bold text-[#F5F7F2]">Weekly Muscle Distribution</h2>
                <p className="text-xs text-[#A0A89D] mt-0.5">
                  Total planned working sets across {activeTrainingDaysCount} active sessions
                </p>
              </div>

              {muscleDistribution.length === 0 ? (
                <p className="text-xs text-[#6F796F]">
                  No planned sets yet. Add exercises or generate a split.
                </p>
              ) : (
                <div className="space-y-3.5">
                  {muscleDistribution.map(([muscle, sets]) => (
                    <div key={muscle} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#F5F7F2]">{muscle}</span>
                        <span className="font-mono text-[#B6F23A] tabular-nums">{sets} sets/wk</span>
                      </div>
                      <ProgressBar value={Math.min(100, (sets / 18) * 100)} label={muscle} />
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-4 border-t border-[rgba(182,242,58,0.1)] space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-[#A0A89D]">
                    <Clock className="h-3.5 w-3.5 text-[#B6F23A]" />
                    Weekly Time Commitment
                  </span>
                  <span className="font-mono font-semibold text-[#F5F7F2] tabular-nums">
                    {weeklyDurationTotal} min
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-[#A0A89D]">
                    <Flame className="h-3.5 w-3.5 text-[#B6F23A]" />
                    Training vs Rest Days
                  </span>
                  <span className="font-mono font-semibold text-[#B6F23A] tabular-nums">
                    {activeTrainingDaysCount} train · {7 - activeTrainingDaysCount} rest
                  </span>
                </div>
              </div>
            </SurfaceCard>
          </div>
        </>
      )}

      <DemoNotice text="Personalized Workout Engine: Plans filter exercises strictly by your selected training location and equipment and sync directly to your private Cloud Firestore profile." />

      {/* Add / Replace Exercise Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => {
          setAddModalOpen(false);
          setReplaceTargetId(null);
        }}
        title={
          replaceTargetId
            ? 'Replace Exercise'
            : `Add Exercise to ${activeDay?.dayName ?? 'Day'}`
        }
        subtitle={
          showAllExercises
            ? 'Showing complete exercise library'
            : `Filtered for ${plannerConfig.location} (${plannerConfig.equipment.join(', ')})`
        }
      >
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              value={librarySearch}
              onChange={(e) => setLibrarySearch(e.target.value)}
              placeholder="Search by exercise, muscle, or equipment..."
              className="flex-1 rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3.5 py-2.5 text-xs text-[#F5F7F2] placeholder:text-[#6F796F] focus:border-[#B6F23A]/50 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowAllExercises((p) => !p)}
              className="rounded-xl border border-[rgba(182,242,58,0.18)] bg-[#171E18] px-3 py-2 text-[11px] font-semibold text-[#A0A89D] hover:text-[#F5F7F2] whitespace-nowrap"
            >
              {showAllExercises ? 'Filter to My Equipment' : 'Show Full Library'}
            </button>
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {filteredLibrary.length === 0 ? (
              <p className="text-xs text-[#6F796F] text-center py-6">
                No matching exercises found. Try clearing your search or showing the full library.
              </p>
            ) : (
              filteredLibrary.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => handleAddOrReplaceExercise(ex)}
                  className="w-full text-left rounded-xl border border-[rgba(182,242,58,0.1)] bg-[#0C100D] p-3 hover:border-[#B6F23A]/45 hover:bg-[#171E18] transition-colors flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#F5F7F2]">{ex.name}</p>
                    <p className="text-[11px] text-[#A0A89D]">
                      {ex.muscleGroup} · {ex.equipment} · {ex.sets} × {ex.reps}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#B6F23A] shrink-0">
                    {replaceTargetId ? 'Replace' : 'Add'}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
};
