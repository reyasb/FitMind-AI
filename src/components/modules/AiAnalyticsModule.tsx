import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Download,
  FileText,
  Flame,
  HeartPulse,
  Scale,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFitMind } from '../../context/FitMindContext';
import { addDaysLocalIso, getLocalDateIso } from '../../lib/dateUtils';
import {
  DemoNotice,
  EmptyState,
  MetricCard,
  Modal,
  ModuleHeader,
  ProgressBar,
  SegmentedControl,
  SurfaceCard,
} from '../ui/Primitives';

type TimeFilter = '7D' | '30D' | '90D' | 'custom';
type ReportScope = 'weekly' | 'monthly';

export const AiAnalyticsModule: React.FC = () => {
  const {
    profile,
    targets,
    workoutHistory,
    measurements,
    foodLogs,
    dailyNutritionTotals,
    sleepEntries,
    weeklySteps,
    waterTotalMl,
    waterGoalMl,
    habits,
    formatWeight,
    pushToast,
  } = useFitMind();

  const todayIso = getLocalDateIso();
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('30D');
  const [customStart, setCustomStart] = useState(addDaysLocalIso(todayIso, -30));
  const [customEnd, setCustomEnd] = useState(todayIso);
  const [reportScope, setReportScope] = useState<ReportScope>('weekly');
  const [reportModalOpen, setReportModalOpen] = useState(false);

  // Filter workouts by timeframe
  const filteredWorkouts = useMemo(() => {
    const nowMs = Date.now();
    return workoutHistory.filter((w) => {
      if (!w.date) return true;
      const t = new Date(w.date).getTime();
      if (Number.isNaN(t)) return true;
      if (timeFilter === '7D') return nowMs - t <= 7 * 86400000;
      if (timeFilter === '30D') return nowMs - t <= 30 * 86400000;
      if (timeFilter === '90D') return nowMs - t <= 90 * 86400000;
      return w.date >= customStart && w.date <= customEnd;
    });
  }, [workoutHistory, timeFilter, customStart, customEnd]);

  const totalWorkouts = filteredWorkouts.length;
  const totalVolume = filteredWorkouts.reduce((s, w) => s + w.totalVolumeKg, 0);
  const avgDuration =
    totalWorkouts > 0
      ? Math.round(filteredWorkouts.reduce((s, w) => s + w.durationMin, 0) / totalWorkouts)
      : 0;
  const consistencyPct =
    totalWorkouts > 0
      ? Math.min(100, Math.round((totalWorkouts / Math.max(1, profile.weeklySessionTarget)) * 100))
      : 0;

  const volumeChartData = useMemo(() => {
    return [...filteredWorkouts].reverse().map((w) => ({
      label: w.date ? w.date.slice(5) : w.dayShort,
      volume: w.totalVolumeKg,
      duration: w.durationMin,
    }));
  }, [filteredWorkouts]);

  const muscleDistribution = useMemo(() => {
    const map: Record<string, number> = {};
    filteredWorkouts.forEach((w) => {
      w.muscleGroups.forEach((m) => {
        map[m] =
          (map[m] ?? 0) +
          Math.max(2, Math.round(w.completedSets / Math.max(1, w.muscleGroups.length)));
      });
    });
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [filteredWorkouts]);

  // Body Analytics
  const weightTrend = useMemo(
    () =>
      [...measurements].reverse().map((m) => ({
        date: m.date ? m.date.slice(5) : 'Log',
        weight:
          profile.units === 'imperial'
            ? Number((m.weightKg * 2.20462).toFixed(1))
            : m.weightKg,
        waist: m.waistCm > 0 ? m.waistCm : null,
      })),
    [measurements, profile.units]
  );

  const isGaining = profile.targetWeightKg > profile.startWeightKg;
  const totalGoalSpan = Math.abs(profile.targetWeightKg - profile.startWeightKg);
  const progressKg = isGaining
    ? Math.max(0, profile.currentWeightKg - profile.startWeightKg)
    : Math.max(0, profile.startWeightKg - profile.currentWeightKg);
  const targetProgressPct =
    totalGoalSpan < 0.2
      ? 100
      : Math.min(100, Math.max(0, Math.round((progressKg / totalGoalSpan) * 100)));

  // Nutrition Analytics derived directly from user's Firestore foodLogs
  const nutritionDays = useMemo(() => {
    const map: Record<string, { calories: number; protein: number; carbs: number; fat: number }> =
      {};
    foodLogs.forEach((f) => {
      const k = f.date || todayIso;
      if (!map[k]) map[k] = { calories: 0, protein: 0, carbs: 0, fat: 0 };
      map[k].calories += Math.round(f.calories * f.quantity);
      map[k].protein += Math.round(f.proteinG * f.quantity);
      map[k].carbs += Math.round(f.carbsG * f.quantity);
      map[k].fat += Math.round(f.fatG * f.quantity);
    });
    return Object.values(map);
  }, [foodLogs, todayIso]);

  const avgCalories =
    nutritionDays.length > 0
      ? Math.round(nutritionDays.reduce((s, d) => s + d.calories, 0) / nutritionDays.length)
      : 0;
  const avgProtein =
    nutritionDays.length > 0
      ? Math.round(nutritionDays.reduce((s, d) => s + d.protein, 0) / nutritionDays.length)
      : 0;
  const nutritionGoalPct =
    !targets.isUnder18 && profile.dailyProteinTargetG > 0 && avgProtein > 0
      ? Math.min(100, Math.round((avgProtein / profile.dailyProteinTargetG) * 100))
      : 0;

  const macroPieData = [
    { name: 'Protein', value: dailyNutritionTotals.proteinG * 4 || 1, color: '#B6F23A' },
    { name: 'Carbs', value: dailyNutritionTotals.carbsG * 4 || 1, color: '#8FBF31' },
    { name: 'Fats', value: dailyNutritionTotals.fatG * 9 || 1, color: '#3F5242' },
  ];

  // Health Analytics
  const avgSleep =
    sleepEntries.length > 0
      ? sleepEntries.reduce((s, e) => s + e.durationHours, 0) / sleepEntries.length
      : 0;
  const activeStepDays = weeklySteps.filter((d) => d.steps > 0);
  const avgSteps =
    activeStepDays.length > 0
      ? Math.round(activeStepDays.reduce((s, d) => s + d.steps, 0) / activeStepDays.length)
      : 0;
  const habitConsistencyPct =
    habits.length > 0
      ? Math.round((habits.filter((h) => h.completed).length / habits.length) * 100)
      : 0;

  // Downloadable Report Generator
  const buildReportText = () => {
    const scopeTitle =
      reportScope === 'weekly' ? 'Weekly Performance Summary' : 'Monthly Performance Summary';
    return [
      `FITMIND AI — ${scopeTitle.toUpperCase()}`,
      `Generated: ${new Date().toLocaleDateString()} | Filter: ${
        timeFilter === 'custom' ? `${customStart} to ${customEnd}` : timeFilter
      }`,
      `Athlete: ${profile.fullName} | Goal: ${profile.primaryGoal} | Setup: ${profile.gymAccess}`,
      '',
      '1. WORKOUT ANALYTICS',
      `- Completed Workouts: ${totalWorkouts}`,
      `- Cumulative Strength Volume: ${totalVolume.toLocaleString()} kg`,
      `- Avg Session Duration: ${avgDuration} min`,
      `- Weekly Cadence Alignment: ${consistencyPct}%`,
      '',
      '2. BODY COMPOSITION ANALYTICS',
      `- Starting Weight: ${formatWeight(profile.startWeightKg)}`,
      `- Current Weight: ${formatWeight(profile.currentWeightKg)}`,
      `- Target Weight: ${formatWeight(profile.targetWeightKg)} (${targetProgressPct}% complete)`,
      '',
      '3. NUTRITION & HEALTH ANALYTICS',
      targets.isUnder18
        ? `- Nutrition Mode: Youth-safe whole-food guidance (${foodLogs.length} meals logged)`
        : `- Avg Logged Calories: ${avgCalories} kcal (Est. Target: ${profile.dailyCalorieTarget} kcal)\n- Avg Logged Protein: ${avgProtein}g (Est. Target: ${profile.dailyProteinTargetG}g)`,
      `- Avg Logged Sleep: ${avgSleep > 0 ? `${avgSleep.toFixed(1)} hrs` : 'No sleep logged'} | Avg Steps: ${avgSteps.toLocaleString()}`,
      `- Today's Water Intake: ${(waterTotalMl / 1000).toFixed(2)}L / ${(waterGoalMl / 1000).toFixed(1)}L`,
      '',
      'Note: Summarized from your personal FitMind AI Cloud Firestore records. Figures are general fitness estimates, not medical diagnostics.',
    ].join('\n');
  };

  const handleDownloadReport = () => {
    const content = buildReportText();
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fitmind-${reportScope}-report-${todayIso}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    pushToast(`Downloaded ${reportScope} performance report.`);
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        meta={`Module 09 · Cross-Module Performance Intelligence · ${profile.primaryGoal}`}
        title="AI Fitness Analytics"
        subtitle="Unified summary of your logged workouts, body composition, nutrition entries, and daily recovery across customizable timeframes."
        action={
          <>
            <SegmentedControl
              ariaLabel="Analytics timeframe"
              value={timeFilter}
              onChange={setTimeFilter}
              options={[
                { value: '7D', label: '7D' },
                { value: '30D', label: '30D' },
                { value: '90D', label: '90D' },
                { value: 'custom', label: 'Custom' },
              ]}
            />
            <button
              type="button"
              onClick={() => setReportModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23A] px-3.5 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5" />
              View Reports
            </button>
          </>
        }
      />

      {timeFilter === 'custom' && (
        <SurfaceCard className="p-4 flex flex-wrap items-center gap-4">
          <span className="text-xs font-semibold text-[#B6F23A]">Custom Date Range:</span>
          <label className="flex items-center gap-2 text-xs text-[#A0A89D]">
            From
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-1 font-mono text-xs text-[#F5F7F2]"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-[#A0A89D]">
            To
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-1 font-mono text-xs text-[#F5F7F2]"
            />
          </label>
        </SurfaceCard>
      )}

      {/* Top Cross-Module KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Logged Workouts & Volume"
          value={`${totalWorkouts}`}
          unit="sessions"
          sublabel={
            totalWorkouts > 0
              ? `${totalVolume.toLocaleString()} kg · avg ${avgDuration}m`
              : `Target: ${profile.weeklySessionTarget} sessions/wk`
          }
          delta={`${consistencyPct}%`}
          progressPct={consistencyPct}
          icon={<BarChart3 className="h-4 w-4" />}
        />
        <MetricCard
          label="Body Target Progress"
          value={formatWeight(profile.currentWeightKg).split(' ')[0]}
          unit={formatWeight(profile.currentWeightKg).split(' ')[1]}
          sublabel={`Start ${formatWeight(profile.startWeightKg)} → ${formatWeight(profile.targetWeightKg)}`}
          delta={`${targetProgressPct}%`}
          progressPct={targetProgressPct}
          icon={<Scale className="h-4 w-4" />}
        />
        <MetricCard
          label={targets.isUnder18 ? 'Logged Meals' : 'Nutrition Averages'}
          value={
            targets.isUnder18
              ? `${foodLogs.length}`
              : avgCalories > 0
              ? `${avgCalories.toLocaleString()}`
              : '—'
          }
          unit={targets.isUnder18 ? 'entries' : avgCalories > 0 ? 'kcal/day' : ''}
          sublabel={
            targets.isUnder18
              ? 'Balanced whole-food focus (under 18)'
              : avgProtein > 0
              ? `Avg protein ${avgProtein}g / ${profile.dailyProteinTargetG}g`
              : 'Log meals in Nutrition Planner'
          }
          delta={targets.isUnder18 ? 'Youth Safe' : `${nutritionGoalPct}%`}
          progressPct={targets.isUnder18 ? undefined : nutritionGoalPct}
          icon={<Flame className="h-4 w-4" />}
        />
        <MetricCard
          label="Health & Recovery"
          value={avgSleep > 0 ? `${avgSleep.toFixed(1)}h` : '—'}
          unit={avgSleep > 0 ? 'avg sleep' : ''}
          sublabel={`${avgSteps.toLocaleString()} avg steps · ${habitConsistencyPct}% habits`}
          delta={`${(waterTotalMl / 1000).toFixed(1)}L H2O`}
          icon={<HeartPulse className="h-4 w-4" />}
        />
      </div>

      {/* Workout Volume Chart + Muscle Group Distribution */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <SurfaceCard className="p-6 xl:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#F5F7F2]">
                Workout Volume Progression ({timeFilter === 'custom' ? 'Custom' : timeFilter})
              </h2>
              <p className="text-xs text-[#A0A89D]">
                Strength tonnage lifted across your logged sessions (kg)
              </p>
            </div>
            <Activity className="h-4 w-4 text-[#B6F23A]" />
          </div>

          {volumeChartData.length === 0 ? (
            <EmptyState
              icon={<Activity className="h-5 w-5" />}
              title="No workout sessions in this range"
              description="Complete sessions in the Workout Tracker to populate your strength tonnage progression chart."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={volumeChartData}
                  margin={{ top: 8, right: 8, left: -10, bottom: 0 }}
                >
                  <CartesianGrid stroke="rgba(182,242,58,0.07)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="#6F796F"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#6F796F"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `${(Number(v) / 1000).toFixed(0)}k`}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(182,242,58,0.05)' }}
                    contentStyle={{
                      backgroundColor: '#0C100D',
                      borderColor: 'rgba(182,242,58,0.28)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                    formatter={(v) => [`${Number(v ?? 0).toLocaleString()} kg`, 'Total Volume']}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', color: '#A0A89D' }} />
                  <Bar
                    name="Strength Volume (kg)"
                    dataKey="volume"
                    fill="#B6F23A"
                    radius={[8, 8, 0, 0]}
                    maxBarSize={42}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard className="p-6 xl:col-span-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#F5F7F2]">Muscle Group Distribution</h2>
            <p className="text-xs text-[#A0A89D]">
              Logged set share by muscle group from completed workouts
            </p>
          </div>

          {muscleDistribution.length === 0 ? (
            <EmptyState
              icon={<BarChart3 className="h-5 w-5" />}
              title="Awaiting first logged session"
              description="Once you finish a workout in Workout Tracker, set distribution across muscle groups will appear here."
            />
          ) : (
            <div className="space-y-3.5 pt-1">
              {muscleDistribution.map(([group, sets]) => (
                <div key={group} className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[#F5F7F2]">{group}</span>
                    <span className="font-mono text-[#B6F23A] tabular-nums">{sets} sets</span>
                  </div>
                  <ProgressBar value={Math.min(100, (sets / 20) * 100)} label={group} />
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>
      </div>

      {/* Body Analytics + Nutrition Analytics */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <SurfaceCard className="p-6 xl:col-span-7 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#F5F7F2]">Body Weight & Waist Trend</h2>
            <p className="text-xs text-[#A0A89D]">
              Progression from your Body Transformation check-ins
            </p>
          </div>

          {weightTrend.length === 0 ? (
            <EmptyState
              icon={<Scale className="h-5 w-5" />}
              title="No body check-ins logged"
              description="Record check-ins in Body Transformation to visualize your weight and waist trend."
            />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weightTrend} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(182,242,58,0.07)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    stroke="#6F796F"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#6F796F"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    domain={['dataMin - 2', 'dataMax + 2']}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0C100D',
                      borderColor: 'rgba(182,242,58,0.28)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line
                    name={`Weight (${profile.units === 'imperial' ? 'lb' : 'kg'})`}
                    type="monotone"
                    dataKey="weight"
                    stroke="#B6F23A"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#080A08', stroke: '#B6F23A', strokeWidth: 2 }}
                  />
                  <Line
                    name="Waist (cm)"
                    type="monotone"
                    dataKey="waist"
                    stroke="#8FBF31"
                    strokeDasharray="4 4"
                    strokeWidth={2}
                    connectNulls
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard className="p-6 xl:col-span-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#F5F7F2]">Today’s Nutrition Macro Split</h2>
            <p className="text-xs text-[#A0A89D]">
              Caloric share across Protein, Carbohydrates, and Fats
            </p>
          </div>

          {dailyNutritionTotals.calories === 0 ? (
            <EmptyState
              icon={<Flame className="h-5 w-5" />}
              title="No meals logged today"
              description="Add meals in Nutrition Planner to view your live macro split."
            />
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={macroPieData}
                    dataKey="value"
                    innerRadius={48}
                    outerRadius={74}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {macroPieData.map((entry) => (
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
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </SurfaceCard>
      </div>

      {/* Personalized Insights */}
      <SurfaceCard accent className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#B6F23A]" />
            <h2 className="text-base font-bold text-[#F5F7F2]">
              Personalized Performance Insights
            </h2>
          </div>
          <button
            type="button"
            onClick={handleDownloadReport}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B6F23A] hover:underline"
          >
            <Download className="h-3.5 w-3.5" />
            Download Report
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          {[
            {
              title: 'Training Output',
              body:
                totalWorkouts > 0
                  ? `Averaging ${Math.round(totalVolume / totalWorkouts).toLocaleString()} kg per session across ${totalWorkouts} completed workouts.`
                  : `Ready for session #1 of your ${profile.weeklySessionTarget}-day ${targets.recommendedSplit} schedule.`,
            },
            {
              title: 'Goal Trajectory',
              body: `Targeting ${profile.primaryGoal} (${formatWeight(profile.currentWeightKg)} → ${formatWeight(profile.targetWeightKg)}).`,
            },
            {
              title: 'Nutrition Alignment',
              body: targets.isUnder18
                ? `Youth-safe balanced nutrition active (${profile.mealsPerDay} meals/day · ${profile.dietaryPreference}).`
                : avgProtein > 0
                ? `Average logged protein is ${avgProtein}g vs ~${profile.dailyProteinTargetG}g estimated target.`
                : `Estimated daily target is ~${profile.dailyCalorieTarget.toLocaleString()} kcal & ${profile.dailyProteinTargetG}g protein.`,
            },
            {
              title: 'Recovery Signals',
              body:
                avgSleep > 0
                  ? `Average logged sleep is ${avgSleep.toFixed(1)}h with ${avgSteps.toLocaleString()} avg daily steps.`
                  : `Aim for ${targets.recommendedSleepHours}h sleep and ${(waterGoalMl / 1000).toFixed(1)}L daily hydration.`,
            },
            {
              title: 'Next Focus',
              body: targets.guidanceNote,
            },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.1)] p-4 space-y-1.5"
            >
              <p className="text-xs font-semibold text-[#B6F23A]">{card.title}</p>
              <p className="text-xs text-[#A0A89D] leading-relaxed">{card.body}</p>
            </div>
          ))}
        </div>
      </SurfaceCard>

      <DemoNotice text="All analytics charts dynamically summarize your isolated Cloud Firestore data across Workouts, Transformation, Nutrition, and Health & Habits." />

      {/* Weekly & Monthly Report Modal */}
      <Modal
        open={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        title="Performance Summary Reports"
        subtitle="Preview and export your Weekly or Monthly FitMind AI report"
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">
          <SegmentedControl
            ariaLabel="Select report scope"
            value={reportScope}
            onChange={setReportScope}
            options={[
              { value: 'weekly', label: 'Weekly Summary' },
              { value: 'monthly', label: 'Monthly Summary' },
            ]}
          />

          <pre className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.14)] p-4 font-mono text-xs text-[#F5F7F2] whitespace-pre-wrap leading-relaxed max-h-80 overflow-y-auto">
            {buildReportText()}
          </pre>

          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setReportModalOpen(false)}
              className="rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#171E18] px-4 py-2 text-xs font-semibold text-[#F5F7F2]"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleDownloadReport}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08]"
            >
              <Download className="h-3.5 w-3.5" />
              Download .TXT Report
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
