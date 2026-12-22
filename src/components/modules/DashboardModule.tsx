import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bot,
  CheckCircle2,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  HeartPulse,
  Lock,
  Moon,
  Salad,
  Scale,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFitMind } from '../../context/FitMindContext';
import { getLocalDateIso } from '../../lib/dateUtils';
import { ASSET_PATHS } from '../../data/demoData';
import {
  DemoNotice,
  EmptyState,
  MetricCard,
  ProgressBar,
  SegmentedControl,
  SmartImage,
  SurfaceCard,
} from '../ui/Primitives';

type ChartView = 'workouts' | 'calories' | 'weight' | 'duration';
type RecentTab = 'workouts' | 'food' | 'weight';

const LOCKED_PREVIEW_MODULES = [
  { name: 'AI Workout Planner', desc: 'Equipment-matched weekly splits & editable exercises', icon: <Dumbbell className="h-4 w-4" /> },
  { name: 'AI Nutrition Planner', desc: 'Diet-safe & allergen-filtered meal logging & macros', icon: <Salad className="h-4 w-4" /> },
  { name: 'FitMind AI Assistant', desc: 'Goal-aware coaching & recovery guidance', icon: <Bot className="h-4 w-4" /> },
  { name: 'Body Transformation', desc: 'Weight timeline, 6-site measurements & progress photos', icon: <Scale className="h-4 w-4" /> },
  { name: 'Live Workout Tracker', desc: 'Set/rep tracking, rest timer & session volume logging', icon: <Activity className="h-4 w-4" /> },
  { name: 'Health & Habits', desc: 'Hydration, sleep, daily steps & personalized streaks', icon: <HeartPulse className="h-4 w-4" /> },
  { name: 'AI Fitness Analytics', desc: '7D / 30D / 90D trends & exportable summary reports', icon: <BarChart3 className="h-4 w-4" /> },
];

export const DashboardModule: React.FC = () => {
  const {
    onboardingCompleted,
    onboardingStep,
    profile,
    targets,
    weekPlan,
    foodLogs,
    dailyNutritionTotals,
    measurements,
    trackerExercises,
    workoutHistory,
    waterTotalMl,
    waterGoalMl,
    sleepEntries,
    stepsToday,
    stepGoal,
    habits,
    recoveryEstimateScore,
    formatWeight,
    navigate,
    navigateToModule,
    openLockedModal,
    loadDayIntoTracker,
  } = useFitMind();

  const [chartView, setChartView] = useState<ChartView>('workouts');
  const [recentTab, setRecentTab] = useState<RecentTab>('workouts');

  const todayFormatted = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  }).format(new Date());

  // =========================================================================
  // STEP 2 — RESTRICTED DASHBOARD (Before Onboarding Completion)
  // =========================================================================
  if (!onboardingCompleted) {
    const onboardingPct = Math.min(95, Math.max(10, Math.round((onboardingStep / 5) * 100)));
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Prominent Onboarding Card */}
          <SurfaceCard accent className="p-7 sm:p-8 xl:col-span-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#A0A89D]">
                <span className="text-[#B6F23A] font-semibold">{todayFormatted}</span>
                <span aria-hidden="true">·</span>
                <span>Account Active</span>
                <span aria-hidden="true">·</span>
                <span>Onboarding Required</span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F5F7F2]">
                Welcome, <span className="italic text-[#B6F23A]">{profile.firstName}</span> —
                Complete Your Fitness Profile
              </h1>

              <p className="text-sm text-[#A0A89D] max-w-2xl leading-relaxed">
                FitMind AI builds your workout split, exercise selection, daily protein and energy
                estimates, and recovery targets from your real body details, equipment access,
                dietary preferences, and fitness goal. Complete your 5-step profile setup to unlock
                all nine personalized modules.
              </p>
            </div>

            <div className="space-y-2.5 rounded-2xl bg-[#0C100D] border border-[rgba(182,242,58,0.14)] p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#F5F7F2]">Onboarding Progress</span>
                <span className="font-mono font-semibold text-[#B6F23A] tabular-nums">
                  Step {Math.min(5, onboardingStep + 1)} of 5 ({onboardingPct}%)
                </span>
              </div>
              <ProgressBar value={onboardingPct} label="Onboarding progress" />
              <p className="text-[11px] text-[#6F796F]">
                Steps: Basic Info → Fitness Background → Fitness Goal → Nutrition Preferences →
                Review & Unlock
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/onboarding')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#B6F23A] px-6 py-3 text-sm font-semibold text-[#080A08] hover:bg-[#c5f85a] transition-colors lime-glow-btn"
              >
                <Sparkles className="h-4 w-4" />
                Set Up My Fitness Profile
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigateToModule('profile')}
                className="inline-flex items-center gap-2 rounded-xl border border-[rgba(182,242,58,0.18)] bg-[#171E18] px-4 py-3 text-xs font-semibold text-[#F5F7F2] hover:border-[#B6F23A]/40"
              >
                View Account Profile
              </button>
            </div>
          </SurfaceCard>

          {/* Visual Anchor */}
          <SurfaceCard className="xl:col-span-4 relative overflow-hidden flex flex-col justify-between min-h-[240px]">
            <SmartImage
              src={ASSET_PATHS.strengthGym}
              alt="Strength training rack in moody gym lighting"
              fallbackTitle="Personalized Training Ready"
              className="absolute inset-0 h-full w-full object-cover opacity-35"
            />
            <div
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0C100D] via-[#0C100D]/80 to-[#0C100D]/55"
              aria-hidden="true"
            />
            <div className="relative z-10 p-6 flex flex-col justify-between h-full gap-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B6F23A]">
                <Lock className="h-3.5 w-3.5" /> 7 Modules Locked Until Setup
              </span>
              <div className="space-y-1.5">
                <h2 className="text-lg font-bold text-[#F5F7F2]">
                  Zero generic plans. Built strictly around you.
                </h2>
                <p className="text-xs text-[#A0A89D] leading-relaxed">
                  Whether you train 3 days at home with bodyweight or 5 days in a commercial gym,
                  every exercise and target adapts to your selections.
                </p>
              </div>
              <p className="text-[11px] font-mono text-[#8FBF31]">Takes ~2 minutes · Auto-saves</p>
            </div>
          </SurfaceCard>
        </div>

        {/* Locked Modules Grid Preview */}
        <SurfaceCard className="p-6 space-y-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between pb-3 border-b border-[rgba(182,242,58,0.1)]">
            <div>
              <h2 className="text-base font-bold text-[#F5F7F2]">Modules Ready to Unlock</h2>
              <p className="text-xs text-[#A0A89D]">
                Finish your fitness profile to unlock full access across FitMind AI
              </p>
            </div>
            <span className="text-xs font-mono text-[#6F796F]">0 / 7 unlocked</span>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {LOCKED_PREVIEW_MODULES.map((mod) => (
              <button
                key={mod.name}
                type="button"
                onClick={() => openLockedModal(mod.name)}
                className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.1)] p-4 text-left hover:border-[#B6F23A]/30 transition-colors space-y-2.5 opacity-85"
              >
                <div className="flex items-center justify-between text-[#6F796F]">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#121713] text-[#8FBF31]">
                    {mod.icon}
                  </span>
                  <Lock className="h-3.5 w-3.5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#F5F7F2]">{mod.name}</p>
                  <p className="mt-1 text-[11px] text-[#6F796F] leading-snug">{mod.desc}</p>
                </div>
              </button>
            ))}
          </div>
        </SurfaceCard>
      </div>
    );
  }

  // =========================================================================
  // STEP 7 — UNLOCKED PERSONALIZED DASHBOARD
  // =========================================================================
  const totalDelta = Math.abs(profile.startWeightKg - profile.targetWeightKg) || 1;
  const weightProgressPct = Math.min(
    100,
    Math.max(
      0,
      (Math.abs(profile.startWeightKg - profile.currentWeightKg) / totalDelta) * 100
    )
  );
  const weightRemainingKg = Math.abs(profile.currentWeightKg - profile.targetWeightKg);

  const completedSetsToday = trackerExercises.reduce(
    (s, ex) => s + ex.sets.filter((st) => st.completed).length,
    0
  );
  const totalSetsToday = trackerExercises.reduce((s, ex) => s + ex.sets.length, 0);
  const todayCompletionPct = Math.round(
    (completedSetsToday / Math.max(1, totalSetsToday)) * 100
  );
  const weeklyWorkoutsCount = Math.min(7, workoutHistory.length);
  const weeklyConsistencyPct = Math.min(
    100,
    Math.round((weeklyWorkoutsCount / Math.max(1, profile.weeklySessionTarget)) * 100)
  );

  const scheduledToday = weekPlan.find((d) => !d.isRestDay) ?? weekPlan[0];
  const scheduledMuscles = scheduledToday
    ? Array.from(new Set(scheduledToday.exercises.map((e) => e.muscleGroup)))
    : [];

  const calTarget = targets.isUnder18 ? 0 : profile.dailyCalorieTarget;
  const protTarget = targets.isUnder18 ? 0 : profile.dailyProteinTargetG;
  const calPct = calTarget > 0 ? Math.round((dailyNutritionTotals.calories / calTarget) * 100) : 0;
  const proteinPct = protTarget > 0 ? Math.round((dailyNutritionTotals.proteinG / protTarget) * 100) : 0;
  const remainingCalories = Math.max(0, calTarget - dailyNutritionTotals.calories);
  const remainingProtein = Math.max(0, protTarget - dailyNutritionTotals.proteinG);

  const latestSleep = sleepEntries[0]?.durationHours ?? 0;
  const completedHabitsCount = habits.filter((h) => h.completed).length;
  const habitPct = Math.round((completedHabitsCount / Math.max(1, habits.length)) * 100);

  const workoutChartData = useMemo(() => {
    return [...workoutHistory]
      .slice(0, 7)
      .reverse()
      .map((w) => ({
        label: w.dayShort,
        volume: w.totalVolumeKg,
        calories: w.calories,
        duration: w.durationMin,
      }));
  }, [workoutHistory]);

  const weightChartData = useMemo(() => {
    return [...measurements]
      .slice(0, 7)
      .reverse()
      .map((m) => ({
        label: m.date.slice(5),
        weight:
          profile.units === 'imperial'
            ? Number((m.weightKg * 2.20462).toFixed(1))
            : m.weightKg,
      }));
  }, [measurements, profile.units]);

  return (
    <div className="space-y-6">
      {/* Under-18 Safety Notice when applicable */}
      {targets.isUnder18 && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-5 py-4 text-xs text-amber-100">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
          <p className="leading-relaxed">
            <span className="font-semibold text-amber-300">Youth-Safe Mode Active:</span>{' '}
            {targets.guidanceNote}
          </p>
        </div>
      )}

      {/* A. Personalized Welcome + Today's Plan Spotlight */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <SurfaceCard className="p-6 xl:col-span-8 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#A0A89D]">
              <span className="text-[#B6F23A] font-medium">{todayFormatted}</span>
              <span aria-hidden="true">·</span>
              <span>Goal: {profile.primaryGoal}</span>
              <span aria-hidden="true">·</span>
              <span>
                {profile.experienceLevel} · {profile.gymAccess} ({profile.weeklySessionTarget}d/wk)
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F5F7F2]">
              Welcome back, <span className="italic text-[#B6F23A]">{profile.firstName}</span>.
            </h1>

            <p className="text-sm text-[#A0A89D] max-w-2xl leading-relaxed">
              {targets.guidanceNote}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => navigateToModule('workout-tracker')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#B6F23A] px-5 py-2.5 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] transition-colors lime-glow-btn whitespace-nowrap"
            >
              Start Today’s Workout
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => navigateToModule('nutrition-planner')}
              className="inline-flex items-center gap-2 rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#171E18] px-4 py-2.5 text-xs font-semibold text-[#F5F7F2] hover:border-[#B6F23A]/40 transition-colors whitespace-nowrap"
            >
              Log Food
            </button>
            <button
              type="button"
              onClick={() => navigateToModule('body-transformation')}
              className="inline-flex items-center gap-2 rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#171E18] px-4 py-2.5 text-xs font-semibold text-[#F5F7F2] hover:border-[#B6F23A]/40 transition-colors whitespace-nowrap"
            >
              Log Weight
            </button>
          </div>
        </SurfaceCard>

        {/* Selective High-Impact Dashboard Visual Card */}
        <SurfaceCard accent className="xl:col-span-4 relative overflow-hidden flex flex-col justify-between min-h-[210px]">
          <SmartImage
            src={ASSET_PATHS.strengthGym}
            alt="Performance training studio"
            fallbackTitle="Today's Scheduled Training"
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0C100D] via-[#0C100D]/80 to-[#0C100D]/55"
            aria-hidden="true"
          />

          <div className="relative z-10 p-5 flex flex-col justify-between h-full gap-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#B6F23A]">Today’s Scheduled Plan</span>
              <span className="font-mono text-[#F5F7F2] tabular-nums">
                {completedSetsToday > 0 ? 'In Progress' : 'Ready'}
              </span>
            </div>

            {scheduledToday ? (
              <div>
                <h2 className="text-lg font-bold text-[#F5F7F2] leading-snug">
                  {scheduledToday.title}
                </h2>
                <p className="mt-1 text-xs text-[#A0A89D]">
                  {scheduledMuscles.slice(0, 3).join(' · ') || scheduledToday.focus}
                </p>
                <p className="mt-2 text-xs font-mono text-[#F5F7F2]/85 tabular-nums">
                  {scheduledToday.exercises.length} exercises · {scheduledToday.durationMin} min · ~
                  {scheduledToday.estimatedKcal} kcal
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#A0A89D]">Generate your weekly split in Workout Planner.</p>
            )}

            <div className="flex items-center gap-2">
              {scheduledToday && (
                <button
                  type="button"
                  onClick={() => loadDayIntoTracker(scheduledToday)}
                  className="flex-1 rounded-xl bg-[#B6F23A] px-3.5 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] transition-colors whitespace-nowrap"
                >
                  Load into Tracker
                </button>
              )}
              <button
                type="button"
                onClick={() => navigateToModule('workout-planner')}
                className="rounded-xl border border-[rgba(182,242,58,0.22)] bg-[#121713]/90 px-3 py-2 text-xs font-semibold text-[#F5F7F2] hover:bg-[#171E18] whitespace-nowrap"
              >
                Edit Plan
              </button>
            </div>
          </div>
        </SurfaceCard>
      </div>

      {/* B. Main Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <MetricCard
          label="Current Weight"
          value={formatWeight(profile.currentWeightKg).split(' ')[0]}
          unit={formatWeight(profile.currentWeightKg).split(' ')[1]}
          sublabel={targets.bmi ? `BMI ${targets.bmi} (info)` : `Start ${formatWeight(profile.startWeightKg)}`}
          delta={`${Math.round(weightProgressPct)}%`}
          progressPct={weightProgressPct}
          icon={<Scale className="h-4 w-4" />}
          onClick={() => navigateToModule('body-transformation')}
        />
        <MetricCard
          label="Target Weight"
          value={formatWeight(profile.targetWeightKg).split(' ')[0]}
          unit={formatWeight(profile.targetWeightKg).split(' ')[1]}
          sublabel={`${formatWeight(weightRemainingKg)} diff`}
          delta={profile.primaryGoal.split(' ')[0]}
          deltaTone="neutral"
          icon={<Target className="h-4 w-4" />}
          onClick={() => navigateToModule('body-transformation')}
        />
        <MetricCard
          label={targets.isUnder18 ? 'Logged Energy' : 'Daily Calories (Est.)'}
          value={dailyNutritionTotals.calories.toLocaleString()}
          unit="kcal"
          sublabel={
            targets.isUnder18
              ? 'Balanced whole foods'
              : `Est. ${calTarget.toLocaleString()} kcal`
          }
          delta={targets.isUnder18 ? 'Youth-safe' : `${calPct}%`}
          progressPct={targets.isUnder18 ? undefined : calPct}
          icon={<Flame className="h-4 w-4" />}
          onClick={() => navigateToModule('nutrition-planner')}
        />
        <MetricCard
          label={targets.isUnder18 ? 'Logged Protein' : 'Protein Target (Est.)'}
          value={`${dailyNutritionTotals.proteinG}`}
          unit={targets.isUnder18 ? 'g' : `/${protTarget}g`}
          sublabel={
            targets.isUnder18
              ? `${profile.mealsPerDay} meals/day`
              : `${remainingProtein}g remaining`
          }
          delta={targets.isUnder18 ? profile.dietaryPreference : `${proteinPct}%`}
          progressPct={targets.isUnder18 ? undefined : proteinPct}
          icon={<Salad className="h-4 w-4" />}
          onClick={() => navigateToModule('nutrition-planner')}
        />
        <MetricCard
          label="Today’s Workout"
          value={`${completedSetsToday}/${totalSetsToday}`}
          unit="sets"
          sublabel={todayCompletionPct === 100 ? 'Complete' : 'Active tracker'}
          delta={`${todayCompletionPct}%`}
          progressPct={todayCompletionPct}
          icon={<Dumbbell className="h-4 w-4" />}
          onClick={() => navigateToModule('workout-tracker')}
        />
        <MetricCard
          label="Weekly Consistency"
          value={`${weeklyWorkoutsCount}/${profile.weeklySessionTarget}`}
          unit="sessions"
          sublabel={`${profile.sessionDurationMin}m target`}
          delta={`${weeklyConsistencyPct}%`}
          progressPct={weeklyConsistencyPct}
          icon={<TrendingUp className="h-4 w-4" />}
          onClick={() => navigateToModule('ai-analytics')}
        />
      </div>

      {/* C. Activity Analytics + Personalized Daily Recommendations */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <SurfaceCard className="p-6 xl:col-span-8 flex flex-col justify-between gap-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-[#F5F7F2]">Activity Analytics</h2>
              <p className="text-xs text-[#A0A89D] mt-0.5">
                Live roll-up from your logged workouts and body check-ins
              </p>
            </div>

            <SegmentedControl
              ariaLabel="Select dashboard analytics chart"
              value={chartView}
              onChange={setChartView}
              options={[
                { value: 'workouts', label: 'Volume' },
                { value: 'calories', label: 'Calorie Burn' },
                { value: 'weight', label: 'Weight Trend' },
                { value: 'duration', label: 'Duration' },
              ]}
            />
          </div>

          <div className="h-64 w-full">
            {(chartView === 'weight' ? weightChartData.length === 0 : workoutChartData.length === 0) ? (
              <EmptyState
                icon={<TrendingUp className="h-5 w-5" />}
                title={chartView === 'weight' ? 'No weight check-ins logged yet' : 'No completed workouts logged yet'}
                description={
                  chartView === 'weight'
                    ? 'Add your next check-in in Body Transformation to chart your weight trajectory.'
                    : 'Finish your first session in Workout Tracker to see your live volume, duration, and calorie charts.'
                }
                action={
                  <button
                    type="button"
                    onClick={() =>
                      navigateToModule(
                        chartView === 'weight' ? 'body-transformation' : 'workout-tracker'
                      )
                    }
                    className="rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08]"
                  >
                    {chartView === 'weight' ? 'Log Check-In' : 'Start First Workout'}
                  </button>
                }
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {chartView === 'weight' ? (
                  <LineChart data={weightChartData} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
                    <CartesianGrid stroke="rgba(182,242,58,0.07)" vertical={false} />
                    <XAxis dataKey="label" stroke="#6F796F" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis domain={['dataMin - 1', 'dataMax + 1']} stroke="#6F796F" fontSize={12} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0C100D',
                        borderColor: 'rgba(182,242,58,0.28)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                      formatter={(v) => [
                        `${v ?? 0} ${profile.units === 'imperial' ? 'lb' : 'kg'}`,
                        'Weight',
                      ]}
                    />
                    <Line
                      type="monotone"
                      dataKey="weight"
                      stroke="#B6F23A"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: '#080A08', stroke: '#B6F23A', strokeWidth: 2 }}
                    />
                  </LineChart>
                ) : chartView === 'duration' ? (
                  <BarChart data={workoutChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke="rgba(182,242,58,0.07)" vertical={false} />
                    <XAxis dataKey="label" stroke="#6F796F" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis stroke="#6F796F" fontSize={12} tickLine={false} axisLine={false} />
                    <Tooltip
                      cursor={{ fill: 'rgba(182,242,58,0.05)' }}
                      contentStyle={{
                        backgroundColor: '#0C100D',
                        borderColor: 'rgba(182,242,58,0.28)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                      formatter={(v) => [`${v ?? 0} min`, 'Session Duration']}
                    />
                    <Bar dataKey="duration" fill="#B6F23A" radius={[8, 8, 0, 0]} maxBarSize={36} />
                  </BarChart>
                ) : (
                  <AreaChart data={workoutChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="dashLimeArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#B6F23A" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="#B6F23A" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="rgba(182,242,58,0.07)" vertical={false} />
                    <XAxis dataKey="label" stroke="#6F796F" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis
                      stroke="#6F796F"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : `${v}`)}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0C100D',
                        borderColor: 'rgba(182,242,58,0.28)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                      formatter={(v) => [
                        chartView === 'workouts'
                          ? `${Number(v ?? 0).toLocaleString()} kg`
                          : `${Number(v ?? 0).toLocaleString()} kcal`,
                        chartView === 'workouts' ? 'Training Volume' : 'Active Calories',
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey={chartView === 'workouts' ? 'volume' : 'calories'}
                      stroke="#B6F23A"
                      strokeWidth={2.5}
                      fill="url(#dashLimeArea)"
                    />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            )}
          </div>
        </SurfaceCard>

        {/* Personalized Daily Recommendations */}
        <SurfaceCard accent className="p-6 xl:col-span-4 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#B6F23A]">
                Personalized Focus · {profile.primaryGoal}
              </span>
              <Sparkles className="h-4 w-4 text-[#B6F23A]" aria-hidden="true" />
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => navigateToModule('workout-planner')}
                className="w-full text-left rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.1)] p-3.5 hover:border-[#B6F23A]/35 transition-colors"
              >
                <p className="text-[11px] font-semibold text-[#B6F23A]">Training Priority</p>
                <p className="mt-1 text-xs text-[#F5F7F2] leading-relaxed">
                  Your {targets.recommendedSplit} plan uses only your selected equipment (
                  {profile.availableEquipment.slice(0, 2).join(', ')}) for {profile.sessionDurationMin}{' '}
                  min sessions.
                </p>
              </button>

              <button
                type="button"
                onClick={() => navigateToModule('nutrition-planner')}
                className="w-full text-left rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.1)] p-3.5 hover:border-[#B6F23A]/35 transition-colors"
              >
                <p className="text-[11px] font-semibold text-[#B6F23A]">Nutrition Alignment</p>
                <p className="mt-1 text-xs text-[#F5F7F2] leading-relaxed">
                  {targets.isUnder18
                    ? `Focus on ${profile.mealsPerDay} balanced ${profile.dietaryPreference.toLowerCase()} meals and steady hydration.`
                    : remainingProtein > 0
                    ? `Target ~${remainingProtein}g more protein within ~${remainingCalories} kcal remaining (${profile.dietaryPreference}).`
                    : `Daily estimated protein target reached (${protTarget}g).`}
                </p>
              </button>

              <button
                type="button"
                onClick={() => navigateToModule('health-habits')}
                className="w-full text-left rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.1)] p-3.5 hover:border-[#B6F23A]/35 transition-colors"
              >
                <p className="text-[11px] font-semibold text-[#B6F23A]">Recovery & Hydration</p>
                <p className="mt-1 text-xs text-[#F5F7F2] leading-relaxed">
                  Daily goal: {(waterGoalMl / 1000).toFixed(1)}L water,{' '}
                  {stepGoal.toLocaleString()} steps, and {targets.recommendedSleepHours}h sleep.
                  Readiness estimate: {recoveryEstimateScore}/100.
                </p>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigateToModule('ai-assistant')}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[rgba(182,242,58,0.2)] bg-[#171E18] px-4 py-2.5 text-xs font-semibold text-[#F5F7F2] hover:border-[#B6F23A]/45 transition-colors"
          >
            Ask FitMind Assistant
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </SurfaceCard>
      </div>

      {/* E. Nutrition Summary + F. Recovery Summary + G. Recent Activity */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <SurfaceCard className="p-6 xl:col-span-4 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#F5F7F2]">Nutrition Summary</h2>
                <p className="text-xs text-[#A0A89D]">
                  {targets.isUnder18
                    ? `${profile.dietaryPreference} · Balanced meal tracking`
                    : `${remainingCalories.toLocaleString()} est. kcal remaining`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateToModule('nutrition-planner')}
                className="text-xs font-semibold text-[#B6F23A] hover:underline"
              >
                Open →
              </button>
            </div>

            {targets.isUnder18 ? (
              <div className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.1)] p-4 space-y-2 text-xs text-[#A0A89D]">
                <p className="font-semibold text-[#F5F7F2]">Balanced Fueling Focus</p>
                <p>
                  Logged today:{' '}
                  {
                    foodLogs.filter(
                      (f) => !f.date || f.date === getLocalDateIso()
                    ).length
                  }{' '}
                  entries ({dailyNutritionTotals.proteinG}g protein · {dailyNutritionTotals.fiberG}g
                  fiber). Calorie targets are intentionally hidden for users under 18.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {[
                  { label: 'Calories', cur: dailyNutritionTotals.calories, target: profile.dailyCalorieTarget, unit: 'kcal' },
                  { label: 'Protein', cur: dailyNutritionTotals.proteinG, target: profile.dailyProteinTargetG, unit: 'g' },
                  { label: 'Carbs', cur: dailyNutritionTotals.carbsG, target: profile.dailyCarbTargetG, unit: 'g' },
                  { label: 'Fats', cur: dailyNutritionTotals.fatG, target: profile.dailyFatTargetG, unit: 'g' },
                ].map((m) => (
                  <div key={m.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#F5F7F2] font-medium">{m.label}</span>
                      <span className="font-mono text-[#A0A89D] tabular-nums">
                        <span className="text-[#F5F7F2] font-semibold">{m.cur}</span> / {m.target}{' '}
                        {m.unit}
                      </span>
                    </div>
                    <ProgressBar value={(m.cur / Math.max(1, m.target)) * 100} label={m.label} />
                  </div>
                ))}
                <p className="text-[11px] font-mono text-[#6F796F] tabular-nums pt-1">
                  Fiber logged today: <span className="text-[#F5F7F2]">{dailyNutritionTotals.fiberG}g</span>
                </p>
              </div>
            )}
          </div>
        </SurfaceCard>

        <SurfaceCard className="p-6 xl:col-span-3 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#F5F7F2]">Recovery Summary</h2>
              <p className="text-xs text-[#A0A89D]">Daily wellness check</p>
            </div>
            <button
              type="button"
              onClick={() => navigateToModule('health-habits')}
              className="text-xs font-semibold text-[#B6F23A] hover:underline"
            >
              Open →
            </button>
          </div>

          <div className="space-y-3">
            {[
              {
                icon: <Droplets className="h-4 w-4 text-[#B6F23A]" />,
                label: 'Water Intake',
                value: `${(waterTotalMl / 1000).toFixed(2)} / ${(waterGoalMl / 1000).toFixed(1)} L`,
              },
              {
                icon: <Moon className="h-4 w-4 text-[#B6F23A]" />,
                label: 'Last Sleep',
                value: latestSleep > 0 ? `${latestSleep.toFixed(1)} hrs` : 'Not logged',
              },
              {
                icon: <Footprints className="h-4 w-4 text-[#B6F23A]" />,
                label: 'Daily Steps',
                value: `${stepsToday.toLocaleString()} / ${stepGoal.toLocaleString()}`,
              },
              {
                icon: <HeartPulse className="h-4 w-4 text-[#B6F23A]" />,
                label: 'Habits',
                value: `${completedHabitsCount}/${habits.length} (${habitPct}%)`,
              },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.09)] px-3.5 py-2.5"
              >
                <span className="inline-flex items-center gap-2.5 text-xs text-[#A0A89D]">
                  {row.icon}
                  {row.label}
                </span>
                <span className="font-mono text-xs font-semibold text-[#F5F7F2] tabular-nums">
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        </SurfaceCard>

        <SurfaceCard className="p-6 xl:col-span-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-bold text-[#F5F7F2]">Recent Activity</h2>
            <SegmentedControl
              ariaLabel="Filter recent activity feed"
              value={recentTab}
              onChange={setRecentTab}
              options={[
                { value: 'workouts', label: 'Workouts' },
                { value: 'food', label: 'Food Logs' },
                { value: 'weight', label: 'Weight' },
              ]}
            />
          </div>

          <div className="divide-y divide-[rgba(182,242,58,0.08)]">
            {recentTab === 'workouts' &&
              (workoutHistory.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#6F796F]">
                  No workouts logged yet. Complete your first session in Workout Tracker.
                </p>
              ) : (
                workoutHistory.slice(0, 4).map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => navigateToModule('workout-tracker')}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#171E18]/60 -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F5F7F2] truncate">{w.title}</p>
                      <p className="text-[11px] text-[#A0A89D]">
                        {w.date} · {w.durationMin} min · {w.totalVolumeKg.toLocaleString()} kg
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono text-xs text-[#B6F23A] shrink-0 tabular-nums">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {w.calories} kcal
                    </span>
                  </button>
                ))
              ))}

            {recentTab === 'food' &&
              (foodLogs.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#6F796F]">
                  No food logged yet today. Add meals in Nutrition Planner.
                </p>
              ) : (
                foodLogs.slice(0, 4).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => navigateToModule('nutrition-planner')}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#171E18]/60 -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F5F7F2] truncate">{f.name}</p>
                      <p className="text-[11px] text-[#A0A89D]">
                        {f.slot} · {f.time} · {Math.round(f.proteinG * f.quantity)}g protein
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#F5F7F2] shrink-0 tabular-nums">
                      {Math.round(f.calories * f.quantity)} kcal
                    </span>
                  </button>
                ))
              ))}

            {recentTab === 'weight' &&
              (measurements.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#6F796F]">
                  No body check-ins logged yet.
                </p>
              ) : (
                measurements.slice(0, 4).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => navigateToModule('body-transformation')}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#171E18]/60 -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F5F7F2] truncate">
                        {formatWeight(m.weightKg)}
                        {m.bodyFatPct > 0 ? ` · ${m.bodyFatPct.toFixed(1)}% est. BF` : ''}
                      </p>
                      <p className="text-[11px] text-[#A0A89D] truncate">
                        {m.date} · {m.note}
                      </p>
                    </div>
                    <Activity className="h-4 w-4 text-[#B6F23A] shrink-0" />
                  </button>
                ))
              ))}
          </div>
        </SurfaceCard>
      </div>

      <DemoNotice text="All energy, BMR/TDEE, BMI, and macro numbers are general informational estimates synced to your private Firebase account — not medical measurements." />
    </div>
  );
};
