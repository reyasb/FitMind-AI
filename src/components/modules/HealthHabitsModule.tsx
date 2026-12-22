import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Edit3,
  Footprints,
  HeartPulse,
  Info,
  Moon,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFitMind } from '../../context/FitMindContext';
import {
  addDaysLocalIso,
  formatFriendlyDateLabel,
  getLocalDateIso,
} from '../../lib/dateUtils';
import {
  DemoNotice,
  EmptyState,
  Modal,
  ModuleHeader,
  ProgressBar,
  RadialRing,
  SurfaceCard,
} from '../ui/Primitives';

const WEEK_DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const HealthHabitsModule: React.FC = () => {
  const {
    selectedHealthDate,
    setSelectedHealthDate,
    dailyHealthLogsByDate,
    healthSchemaRulePending,
    waterTotalMl,
    waterGoalMl,
    waterEntries,
    addWaterEntry,
    removeWaterEntry,
    setWaterGoalMl,
    sleepGoalHours,
    sleepEntries,
    addSleepEntry,
    setSleepGoalHours,
    stepsToday,
    stepGoal,
    weeklySteps,
    updateStepsToday,
    setStepGoal,
    recoveryNote,
    updateRecoveryNote,
    habits,
    toggleHabit,
    getHabitCompletedForDate,
    addHabit,
    updateHabit,
    deleteHabit,
    recoveryEstimateScore,
  } = useFitMind();

  const todayIso = getLocalDateIso();
  const isToday = selectedHealthDate === todayIso;
  const friendlyDayLabel = formatFriendlyDateLabel(selectedHealthDate);
  const loggedDayCount = Object.keys(dailyHealthLogsByDate).length;

  const [sleepModalOpen, setSleepModalOpen] = useState(false);
  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [habitForm, setHabitForm] = useState({ name: '', category: 'Recovery', targetLabel: '' });
  const [sleepForm, setSleepForm] = useState({
    date: selectedHealthDate,
    bedtime: '22:50',
    wakeTime: '06:30',
    durationHours: 7.5,
    quality: 'Optimal' as 'Optimal' | 'Good' | 'Fair',
  });

  const waterPct = Math.round((waterTotalMl / Math.max(1, waterGoalMl)) * 100);
  const latestSleep = sleepEntries[0]?.durationHours ?? 0;
  const sleepPct =
    latestSleep > 0 ? Math.round((latestSleep / Math.max(1, sleepGoalHours)) * 100) : 0;
  const stepPct = Math.round((stepsToday / Math.max(1, stepGoal)) * 100);
  const completedHabitsCount = habits.filter((h) =>
    getHabitCompletedForDate(h.id, selectedHealthDate)
  ).length;
  const habitPct =
    habits.length > 0 ? Math.round((completedHabitsCount / habits.length) * 100) : 0;

  const avgSleep =
    sleepEntries.length > 0
      ? sleepEntries.reduce((s, e) => s + e.durationHours, 0) / sleepEntries.length
      : 0;
  const bestStreak = Math.max(0, ...habits.map((h) => h.streakDays));

  // Dynamically derive insights from this user's own real data
  const bestStepDay = useMemo(() => {
    const active = weeklySteps.filter((d) => d.steps > 0);
    if (active.length === 0) return null;
    return active.reduce((best, cur) => (cur.steps > best.steps ? cur : best), active[0]);
  }, [weeklySteps]);

  const areaToImprove = useMemo(() => {
    const unchecked = habits.find((h) => !getHabitCompletedForDate(h.id, selectedHealthDate));
    if (unchecked) return unchecked.name;
    if (waterPct < 80) return 'Daily hydration target';
    if (sleepEntries.length === 0) return 'Log nightly sleep window';
    if (stepPct < 80) return 'Daily step target';
    return 'All daily targets on track';
  }, [habits, getHabitCompletedForDate, selectedHealthDate, waterPct, sleepEntries.length, stepPct]);

  const handleSaveHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!habitForm.name.trim()) return;
    if (editingHabitId) {
      updateHabit(editingHabitId, habitForm.name, habitForm.targetLabel || 'Daily');
    } else {
      addHabit(habitForm.name, habitForm.category, habitForm.targetLabel || 'Daily');
    }
    setHabitModalOpen(false);
    setEditingHabitId(null);
  };

  const handleSaveSleep = (e: React.FormEvent) => {
    e.preventDefault();
    addSleepEntry({
      ...sleepForm,
      date: sleepForm.date || selectedHealthDate,
    });
    setSleepModalOpen(false);
  };

  const openSleepModal = () => {
    setSleepForm((prev) => ({ ...prev, date: selectedHealthDate }));
    setSleepModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        meta={`Module 08 · Date-Based Daily Health History (${selectedHealthDate})`}
        title="Daily Health & Habit Tracker"
        subtitle="Each day stores its own hydration, sleep, steps, recovery notes, and habit check-ins under users/{uid}/healthLogs/{YYYY-MM-DD} without overwriting previous days."
        action={
          <>
            <button
              type="button"
              onClick={openSleepModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[rgba(182,242,58,0.18)] bg-[#171E18] px-3.5 py-2 text-xs font-semibold text-[#F5F7F2] hover:border-[#B6F23A]/45 whitespace-nowrap"
            >
              <Moon className="h-3.5 w-3.5" />
              Log Sleep
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingHabitId(null);
                setHabitForm({ name: '', category: 'Recovery', targetLabel: '' });
                setHabitModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23A] px-3.5 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              New Habit
            </button>
          </>
        }
      />

      {/* Local-Date Daily Log Selector Bar */}
      <SurfaceCard className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Calendar className="h-4 w-4 text-[#B6F23A] shrink-0" />
          <div>
            <p className="text-xs font-semibold text-[#F5F7F2]">
              Viewing {friendlyDayLabel}{' '}
              <span className="font-mono text-[#A0A89D]">({selectedHealthDate})</span>
            </p>
            <p className="text-[11px] text-[#6F796F]">
              {loggedDayCount} {loggedDayCount === 1 ? 'day' : 'days'} saved in history · Updating{' '}
              {friendlyDayLabel.toLowerCase()} never alters other dates
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedHealthDate(addDaysLocalIso(selectedHealthDate, -1))}
            aria-label="Previous day"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#0C100D] text-[#A0A89D] hover:text-[#F5F7F2]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <input
            type="date"
            aria-label="Select health log date"
            max={todayIso}
            value={selectedHealthDate}
            onChange={(e) => {
              if (e.target.value) setSelectedHealthDate(e.target.value);
            }}
            className="rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-1.5 font-mono text-xs text-[#F5F7F2]"
          />
          <button
            type="button"
            disabled={isToday}
            onClick={() => {
              const next = addDaysLocalIso(selectedHealthDate, 1);
              if (next <= todayIso) setSelectedHealthDate(next);
            }}
            aria-label="Next day"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#0C100D] text-[#A0A89D] hover:text-[#F5F7F2] disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          {!isToday && (
            <button
              type="button"
              onClick={() => setSelectedHealthDate(todayIso)}
              className="rounded-lg bg-[#B6F23A]/15 border border-[#B6F23A]/35 px-2.5 py-1.5 text-xs font-semibold text-[#B6F23A] hover:bg-[#B6F23A]/25"
            >
              Jump to Today
            </button>
          )}
        </div>
      </SurfaceCard>

      {healthSchemaRulePending && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          <Info className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
          <p>
            Extended daily recovery notes and per-day habit completion maps are waiting for{' '}
            <span className="font-mono text-amber-100">DRAFT_firestore.rules</span> deployment.
            Water, sleep, steps, and date-based logs are already syncing to Cloud Firestore.
          </p>
        </div>
      )}

      {/* Daily Health Overview Rings */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SurfaceCard className="p-5 flex items-center gap-4">
          <RadialRing
            valuePct={waterPct}
            centerLabel={`${Math.min(100, waterPct)}%`}
            centerSublabel="Water"
          />
          <div className="min-w-0">
            <p className="text-xs text-[#A0A89D]">Daily Hydration</p>
            <p className="text-lg font-bold font-mono text-[#F5F7F2] tabular-nums">
              {(waterTotalMl / 1000).toFixed(2)} L
            </p>
            <p className="text-[11px] text-[#6F796F]">
              Goal: {(waterGoalMl / 1000).toFixed(1)} L
            </p>
          </div>
        </SurfaceCard>

        <SurfaceCard className="p-5 flex items-center gap-4">
          <RadialRing
            valuePct={sleepPct}
            centerLabel={latestSleep > 0 ? `${latestSleep.toFixed(1)}h` : '—'}
            centerSublabel="Sleep"
          />
          <div className="min-w-0">
            <p className="text-xs text-[#A0A89D]">{isToday ? "Last Night's Sleep" : 'Logged Sleep'}</p>
            <p className="text-lg font-bold font-mono text-[#F5F7F2] tabular-nums">
              {sleepEntries[0]
                ? `${sleepEntries[0].bedtime}–${sleepEntries[0].wakeTime}`
                : 'Not logged'}
            </p>
            <p className="text-[11px] text-[#6F796F]">
              {avgSleep > 0 ? `Avg: ${avgSleep.toFixed(1)}h · ` : ''}Goal {sleepGoalHours}h
            </p>
          </div>
        </SurfaceCard>

        <SurfaceCard className="p-5 flex items-center gap-4">
          <RadialRing
            valuePct={stepPct}
            centerLabel={`${Math.min(100, stepPct)}%`}
            centerSublabel="Steps"
          />
          <div className="min-w-0">
            <p className="text-xs text-[#A0A89D]">Daily Steps</p>
            <p className="text-lg font-bold font-mono text-[#F5F7F2] tabular-nums">
              {stepsToday.toLocaleString()}
            </p>
            <p className="text-[11px] text-[#6F796F]">
              Goal: {stepGoal.toLocaleString()} steps
            </p>
          </div>
        </SurfaceCard>

        <SurfaceCard accent className="p-5 flex items-center gap-4">
          <RadialRing
            valuePct={recoveryEstimateScore}
            centerLabel={`${recoveryEstimateScore}`}
            centerSublabel="/ 100"
          />
          <div className="min-w-0">
            <p className="text-xs text-[#B6F23A] font-medium">Recovery Estimate</p>
            <p className="text-lg font-bold text-[#F5F7F2]">
              {recoveryEstimateScore >= 80
                ? 'Optimal'
                : recoveryEstimateScore >= 50
                ? 'Moderate'
                : 'Building'}
            </p>
            <p className="text-[11px] text-[#A0A89D]">
              Habits: {completedHabitsCount}/{habits.length} ({habitPct}%)
            </p>
          </div>
        </SurfaceCard>
      </div>

      {/* Water Tracker + Step Tracker & Weekly Chart */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <SurfaceCard className="p-6 lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Droplets className="h-4 w-4 text-[#B6F23A]" />
              <h2 className="text-base font-bold text-[#F5F7F2]">
                Water Intake ({friendlyDayLabel})
              </h2>
            </div>
            <label className="flex items-center gap-1.5 text-[11px] text-[#A0A89D]">
              Goal (ml)
              <input
                type="number"
                step="100"
                value={waterGoalMl}
                onChange={(e) => setWaterGoalMl(Math.max(1000, Number(e.target.value) || 2500))}
                className="w-18 rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2 py-1 font-mono text-xs text-[#F5F7F2]"
              />
            </label>
          </div>

          <ProgressBar value={waterPct} label="Daily water progress" />

          <div className="grid grid-cols-3 gap-2">
            {[250, 500, 750].map((ml) => (
              <button
                key={ml}
                type="button"
                onClick={() => addWaterEntry(ml)}
                className="rounded-xl bg-[#171E18] border border-[rgba(182,242,58,0.18)] py-2 text-xs font-mono font-semibold text-[#B6F23A] hover:border-[#B6F23A]/45"
              >
                +{ml} ml
              </button>
            ))}
          </div>

          {waterEntries.length === 0 ? (
            <p className="text-xs text-[#6F796F] text-center py-4">
              No water logged for {friendlyDayLabel.toLowerCase()}. Tap a quick-add button above to
              start tracking hydration.
            </p>
          ) : (
            <div className="divide-y divide-[rgba(182,242,58,0.08)] max-h-48 overflow-y-auto">
              {waterEntries.map((entry) => (
                <div key={entry.id} className="py-2.5 flex items-center justify-between text-xs">
                  <span className="font-mono text-[#A0A89D]">{entry.time}</span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-semibold text-[#F5F7F2] tabular-nums">
                      +{entry.amountMl} ml
                    </span>
                    <button
                      type="button"
                      onClick={() => removeWaterEntry(entry.id)}
                      aria-label="Remove water entry"
                      className="text-[#6F796F] hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>

        {/* Step Tracker + Weekly Steps Bar Chart */}
        <SurfaceCard className="p-6 lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Footprints className="h-4 w-4 text-[#B6F23A]" />
              <div>
                <h2 className="text-base font-bold text-[#F5F7F2]">Weekly Step Tracker</h2>
                <p className="text-xs text-[#A0A89D]">
                  {friendlyDayLabel}: {stepsToday.toLocaleString()} / {stepGoal.toLocaleString()}{' '}
                  steps
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => updateStepsToday(stepsToday + 1000)}
                className="rounded-lg bg-[#B6F23A] px-3 py-1.5 text-xs font-semibold text-[#080A08]"
              >
                +1,000 steps
              </button>
              <label className="flex items-center gap-1.5 text-[11px] text-[#A0A89D]">
                Goal
                <input
                  type="number"
                  step="500"
                  value={stepGoal}
                  onChange={(e) => setStepGoal(Math.max(2000, Number(e.target.value) || 8500))}
                  className="w-20 rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2 py-1 font-mono text-xs text-[#F5F7F2]"
                />
              </label>
            </div>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklySteps} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="rgba(182,242,58,0.07)" vertical={false} />
                <XAxis
                  dataKey="day"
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
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                  formatter={(v) => [`${Number(v ?? 0).toLocaleString()} steps`, 'Daily Steps']}
                />
                <Bar dataKey="steps" fill="#B6F23A" radius={[7, 7, 0, 0]} maxBarSize={34} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SurfaceCard>
      </div>

      {/* Editable Daily Habits + Sleep History & Daily Recovery Note */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <SurfaceCard className="p-6 xl:col-span-8 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[rgba(182,242,58,0.1)]">
            <div className="flex items-center gap-2">
              <HeartPulse className="h-4 w-4 text-[#B6F23A]" />
              <h2 className="text-base font-bold text-[#F5F7F2]">
                Daily Habit Tracker · {friendlyDayLabel}
              </h2>
            </div>
            <span className="font-mono text-xs text-[#B6F23A] tabular-nums">
              Longest streak: {bestStreak} days
            </span>
          </div>

          {habits.length === 0 ? (
            <EmptyState
              icon={<HeartPulse className="h-5 w-5" />}
              title="No daily habits configured"
              description="Create your first habit to build daily consistency streaks."
            />
          ) : (
            <div className="divide-y divide-[rgba(182,242,58,0.08)]">
              {habits.map((h) => {
                const completedForDay = getHabitCompletedForDate(h.id, selectedHealthDate);
                return (
                  <div
                    key={h.id}
                    className="py-3.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleHabit(h.id)}
                        aria-label={`Toggle ${h.name} for ${selectedHealthDate}`}
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                          completedForDay
                            ? 'bg-[#B6F23A] border-[#B6F23A] text-[#080A08]'
                            : 'border-[rgba(182,242,58,0.24)] text-transparent hover:border-[#B6F23A]'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </button>

                      <div>
                        <p className="text-sm font-semibold text-[#F5F7F2]">{h.name}</p>
                        <p className="text-xs text-[#A0A89D]">
                          {h.category} · {h.targetLabel} ·{' '}
                          <span className="font-mono text-[#B6F23A]">{h.streakDays}d streak</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pl-9 sm:pl-0 shrink-0">
                      <div className="flex items-center gap-1 mr-2">
                        {h.weekHistory.map((done, idx) => {
                          const active =
                            idx === h.weekHistory.length - 1 ? completedForDay : done;
                          return (
                            <span
                              key={`${h.id}-${idx}`}
                              className={`flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-mono ${
                                active
                                  ? 'bg-[#B6F23A]/20 text-[#B6F23A] border border-[#B6F23A]/30'
                                  : 'bg-[#0C100D] text-[#6F796F] border border-[rgba(182,242,58,0.08)]'
                              }`}
                            >
                              {WEEK_DAYS[idx]}
                            </span>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingHabitId(h.id);
                          setHabitForm({
                            name: h.name,
                            category: h.category,
                            targetLabel: h.targetLabel,
                          });
                          setHabitModalOpen(true);
                        }}
                        aria-label={`Edit ${h.name}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.12)] bg-[#0C100D] text-[#A0A89D] hover:text-[#F5F7F2]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteHabit(h.id)}
                        aria-label={`Delete ${h.name}`}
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

        {/* Sleep History + Recovery Note + Weekly Insights */}
        <div className="xl:col-span-4 space-y-5">
          <SurfaceCard className="p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#F5F7F2]">Sleep Log ({friendlyDayLabel})</h2>
              <label className="flex items-center gap-1.5 text-[11px] text-[#A0A89D]">
                Goal (h)
                <input
                  type="number"
                  step="0.5"
                  value={sleepGoalHours}
                  onChange={(e) => setSleepGoalHours(Math.max(5, Number(e.target.value) || 7.5))}
                  className="w-14 rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2 py-0.5 font-mono text-xs text-[#F5F7F2]"
                />
              </label>
            </div>
            {sleepEntries.length === 0 ? (
              <p className="text-xs text-[#6F796F] py-3">
                No sleep logged for {friendlyDayLabel.toLowerCase()}. Click Log Sleep to record
                your rest window.
              </p>
            ) : (
              <div className="divide-y divide-[rgba(182,242,58,0.08)]">
                {sleepEntries.slice(0, 5).map((sl) => (
                  <div key={sl.id} className="py-2 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-medium text-[#F5F7F2]">{sl.date}</p>
                      <p className="text-[11px] font-mono text-[#6F796F]">
                        {sl.bedtime} → {sl.wakeTime}
                      </p>
                    </div>
                    <div className="text-right font-mono">
                      <p className="font-semibold text-[#B6F23A] tabular-nums">
                        {sl.durationHours.toFixed(1)}h
                      </p>
                      <p className="text-[10px] font-sans text-[#A0A89D]">{sl.quality}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard className="p-5 space-y-2.5">
            <h2 className="text-sm font-bold text-[#F5F7F2]">
              Recovery Note ({friendlyDayLabel})
            </h2>
            <textarea
              rows={2}
              maxLength={400}
              value={recoveryNote}
              onChange={(e) => updateRecoveryNote(e.target.value)}
              placeholder="Log soreness, energy, stress, or readiness notes for this day..."
              className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2] placeholder:text-[#6F796F] focus:border-[#B6F23A]/45 focus:outline-none resize-none"
            />
          </SurfaceCard>

          <SurfaceCard accent className="p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#F5F7F2]">Weekly Wellness Insights</h2>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[#A0A89D]">Completion Rate</span>
                <span className="font-mono text-[#B6F23A]">
                  {habitPct}% ({friendlyDayLabel.toLowerCase()})
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#A0A89D]">Best Step Day</span>
                <span className="font-medium text-[#F5F7F2] text-right">
                  {bestStepDay
                    ? `${bestStepDay.day} (${bestStepDay.steps.toLocaleString()} steps)`
                    : 'No steps logged yet'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#A0A89D]">Focus Next</span>
                <span className="font-medium text-amber-400 text-right truncate max-w-[180px]">
                  {areaToImprove}
                </span>
              </div>
            </div>
          </SurfaceCard>
        </div>
      </div>

      <DemoNotice text="Recovery Estimate is a general wellness indicator calculated from your logged sleep, hydration, and habits — not a medical metric. Daily entries are archived per calendar date in Cloud Firestore." />

      {/* Log Sleep Modal */}
      <Modal
        open={sleepModalOpen}
        onClose={() => setSleepModalOpen(false)}
        title={`Log Sleep Session (${selectedHealthDate})`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveSleep} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs text-[#A0A89D]">Bedtime</span>
              <input
                type="time"
                value={sleepForm.bedtime}
                onChange={(e) => setSleepForm({ ...sleepForm, bedtime: e.target.value })}
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 font-mono text-xs text-[#F5F7F2]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#A0A89D]">Wake-Up Time</span>
              <input
                type="time"
                value={sleepForm.wakeTime}
                onChange={(e) => setSleepForm({ ...sleepForm, wakeTime: e.target.value })}
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 font-mono text-xs text-[#F5F7F2]"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs text-[#A0A89D]">Duration (hours)</span>
              <input
                type="number"
                step="0.25"
                min={2}
                max={14}
                value={sleepForm.durationHours}
                onChange={(e) =>
                  setSleepForm({ ...sleepForm, durationHours: Number(e.target.value) || 7.5 })
                }
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 font-mono text-xs text-[#F5F7F2]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#A0A89D]">Perceived Quality</span>
              <select
                value={sleepForm.quality}
                onChange={(e) =>
                  setSleepForm({
                    ...sleepForm,
                    quality: e.target.value as 'Optimal' | 'Good' | 'Fair',
                  })
                }
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
              >
                <option value="Optimal">Optimal</option>
                <option value="Good">Good</option>
                <option value="Fair">Fair</option>
              </select>
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSleepModalOpen(false)}
              className="rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#171E18] px-4 py-2 text-xs font-semibold text-[#F5F7F2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08]"
            >
              Save Sleep Log
            </button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Habit Modal */}
      <Modal
        open={habitModalOpen}
        onClose={() => setHabitModalOpen(false)}
        title={editingHabitId ? 'Edit Daily Habit' : 'Add Daily Habit'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveHabit} className="space-y-4">
          <label className="block space-y-1">
            <span className="text-xs text-[#A0A89D]">Habit Name</span>
            <input
              type="text"
              required
              value={habitForm.name}
              onChange={(e) => setHabitForm({ ...habitForm, name: e.target.value })}
              placeholder="e.g., 10 min morning sunlight"
              className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs text-[#A0A89D]">Category</span>
              <select
                value={habitForm.category}
                onChange={(e) => setHabitForm({ ...habitForm, category: e.target.value })}
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
              >
                <option value="Hydration">Hydration</option>
                <option value="Training">Training</option>
                <option value="Nutrition">Nutrition</option>
                <option value="Recovery">Recovery</option>
                <option value="Mobility">Mobility</option>
                <option value="Activity">Activity</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#A0A89D]">Target Label</span>
              <input
                type="text"
                value={habitForm.targetLabel}
                onChange={(e) => setHabitForm({ ...habitForm, targetLabel: e.target.value })}
                placeholder="e.g., 15 min daily"
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setHabitModalOpen(false)}
              className="rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#171E18] px-4 py-2 text-xs font-semibold text-[#F5F7F2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08]"
            >
              {editingHabitId ? 'Save Changes' : 'Add Habit'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
