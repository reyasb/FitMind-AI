import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Dumbbell,
  Edit3,
  Eye,
  Info,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  Trophy,
} from 'lucide-react';
import { useFitMind } from '../../context/FitMindContext';
import { recalculateWorkoutMetrics } from '../../lib/dataMigration';
import {
  FULL_EXERCISE_LIBRARY,
  getExercisesForUserEquipment,
} from '../../lib/fitnessEngine';
import { CompletedWorkoutRecord, TrackedExercise } from '../../types/fitness';
import {
  ConfirmDialog,
  DemoNotice,
  EmptyState,
  Modal,
  ModuleHeader,
  ProgressBar,
  SurfaceCard,
} from '../ui/Primitives';

type SessionStatus = 'idle' | 'active' | 'paused' | 'completed';

export const WorkoutTrackerModule: React.FC = () => {
  const {
    profile,
    plannerConfig,
    activeSessionTitle,
    trackerExercises,
    workoutHistory,
    workoutsRulePending,
    setTrackerExercises,
    addExerciseToTracker,
    removeExerciseFromTracker,
    completeWorkoutSession,
    updateWorkoutSession,
    deleteWorkoutSession,
    navigateToModule,
    pushToast,
  } = useFitMind();

  const [sessionStatus, setSessionStatus] = useState<SessionStatus>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [restDuration, setRestDuration] = useState(90);
  const [restLeft, setRestLeft] = useState(90);
  const [restRunning, setRestRunning] = useState(false);
  const [sessionNotes, setSessionNotes] = useState('');
  const [addExerciseOpen, setAddExerciseOpen] = useState(false);
  const [showAllExercises, setShowAllExercises] = useState(false);
  const [finishedRecord, setFinishedRecord] = useState<CompletedWorkoutRecord | null>(null);

  // Detailed history inspection, editing & deletion
  const [viewingWorkout, setViewingWorkout] = useState<CompletedWorkoutRecord | null>(null);
  const [editingWorkout, setEditingWorkout] = useState<CompletedWorkoutRecord | null>(null);
  const [editExercises, setEditExercises] = useState<TrackedExercise[]>([]);
  const [deleteWorkoutId, setDeleteWorkoutId] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const equipmentPool = useMemo(
    () => getExercisesForUserEquipment(profile.gymAccess, plannerConfig.equipment),
    [profile.gymAccess, plannerConfig.equipment]
  );
  const modalExercises = showAllExercises ? FULL_EXERCISE_LIBRARY : equipmentPool;

  // Live workout duration timer
  useEffect(() => {
    if (sessionStatus !== 'active') return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [sessionStatus]);

  // Rest countdown timer
  useEffect(() => {
    if (!restRunning) return;
    if (restLeft <= 0) {
      setRestRunning(false);
      pushToast('Rest interval complete — ready for next set.', 'info');
      return;
    }
    const id = window.setInterval(() => {
      setRestLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [restRunning, restLeft, pushToast]);

  const formatDuration = (sec: number) => {
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const rem = sec % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const completedSets = trackerExercises.reduce(
    (sum, ex) => sum + ex.sets.filter((s) => s.completed).length,
    0
  );
  const totalSets = trackerExercises.reduce((sum, ex) => sum + ex.sets.length, 0);
  const completionPct =
    totalSets > 0 ? Math.round((completedSets / totalSets) * 100) : 0;
  const totalVolumeKg = Math.round(
    trackerExercises.reduce(
      (sum, ex) =>
        sum +
        ex.sets
          .filter((s) => s.completed)
          .reduce((sSum, s) => sSum + s.weightKg * s.reps, 0),
      0
    )
  );

  const toggleSet = (exerciseId: string, setNumber: number, exerciseRest: number) => {
    if (sessionStatus === 'idle') setSessionStatus('active');

    const targetExercise = trackerExercises.find((ex) => ex.id === exerciseId);
    const targetSet = targetExercise?.sets.find((s) => s.setNumber === setNumber);
    const willComplete = targetSet ? !targetSet.completed : false;

    setTrackerExercises((prev) =>
      prev.map((ex) =>
        ex.id === exerciseId
          ? {
              ...ex,
              sets: ex.sets.map((s) =>
                s.setNumber === setNumber ? { ...s, completed: !s.completed } : s
              ),
            }
          : ex
      )
    );

    if (willComplete) {
      setRestDuration(exerciseRest);
      setRestLeft(exerciseRest);
      setRestRunning(true);
    }
  };

  const updateSetField = (
    exerciseId: string,
    setNumber: number,
    field: 'weightKg' | 'reps',
    value: number
  ) => {
    setTrackerExercises((prev) =>
      prev.map((ex) =>
        ex.id === exerciseId
          ? {
              ...ex,
              sets: ex.sets.map((s) =>
                s.setNumber === setNumber ? { ...s, [field]: Math.max(0, value) } : s
              ),
            }
          : ex
      )
    );
  };

  const addSetToExercise = (exerciseId: string) => {
    setTrackerExercises((prev) =>
      prev.map((ex) => {
        if (ex.id !== exerciseId) return ex;
        const last = ex.sets[ex.sets.length - 1];
        return {
          ...ex,
          sets: [
            ...ex.sets,
            {
              setNumber: ex.sets.length + 1,
              weightKg: last?.weightKg ?? 0,
              reps: last?.reps ?? 10,
              completed: false,
            },
          ],
        };
      })
    );
  };

  const handleFinishSession = () => {
    const mins = Math.max(15, Math.round(elapsedSeconds / 60) || profile.sessionDurationMin || 45);
    const saved = completeWorkoutSession(mins, sessionNotes.trim() || undefined);
    setSessionStatus('completed');
    setRestRunning(false);
    setSessionNotes('');
    setFinishedRecord(saved);
  };

  const openEditWorkout = (workout: CompletedWorkoutRecord) => {
    setEditingWorkout({ ...workout });
    setEditExercises(
      (workout.exercises ?? []).map((ex) => ({
        ...ex,
        sets: ex.sets.map((s) => ({ ...s })),
      }))
    );
  };

  const updateEditSet = (
    exerciseId: string,
    setNumber: number,
    field: 'weightKg' | 'reps' | 'completed',
    value: number | boolean
  ) => {
    setEditExercises((prev) =>
      prev.map((ex) =>
        ex.id === exerciseId
          ? {
              ...ex,
              sets: ex.sets.map((s) =>
                s.setNumber === setNumber ? { ...s, [field]: value } : s
              ),
            }
          : ex
      )
    );
  };

  const handleSaveWorkoutEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWorkout || isSavingEdit) return;
    setIsSavingEdit(true);
    try {
      const updatedRecord: CompletedWorkoutRecord = {
        ...editingWorkout,
        title: editingWorkout.title.trim() || 'Completed Workout',
        durationMin: Math.max(1, Number(editingWorkout.durationMin) || 30),
        notes: editingWorkout.notes?.trim() || undefined,
        exercises: editExercises.length > 0 ? editExercises : editingWorkout.exercises,
      };
      const recalculated =
        editExercises.length > 0 ? recalculateWorkoutMetrics(updatedRecord) : updatedRecord;
      await updateWorkoutSession(recalculated);
      setEditingWorkout(null);
      setEditExercises([]);
    } finally {
      setIsSavingEdit(false);
    }
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        meta={`Module 07 · Session Status: ${sessionStatus.toUpperCase()} · ${profile.gymAccess}`}
        title="Workout Tracker"
        subtitle="Execute live sessions loaded from your Workout Planner, track sets, reps, weights, and session notes, and manage your complete workout history in Cloud Firestore."
        action={
          <>
            <button
              type="button"
              onClick={() => setAddExerciseOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[rgba(182,242,58,0.18)] bg-[#171E18] px-3.5 py-2 text-xs font-semibold text-[#F5F7F2] hover:border-[#B6F23A]/45 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Exercise
            </button>

            {sessionStatus === 'idle' || sessionStatus === 'completed' ? (
              <button
                type="button"
                onClick={() => {
                  if (sessionStatus === 'completed') setElapsedSeconds(0);
                  setSessionStatus('active');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] lime-glow-btn whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                Start Workout
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setSessionStatus((s) => (s === 'active' ? 'paused' : 'active'))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[rgba(182,242,58,0.2)] bg-[#171E18] px-3.5 py-2 text-xs font-semibold text-[#F5F7F2] whitespace-nowrap"
                >
                  {sessionStatus === 'active' ? (
                    <>
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" /> Resume
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleFinishSession}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] lime-glow-btn whitespace-nowrap"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Finish & Save
                </button>
              </>
            )}
          </>
        }
      />

      {workoutsRulePending && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          <Info className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
          <p>
            Detailed exercise arrays and workout edits are saved locally and awaiting the merged{' '}
            <span className="font-mono text-amber-100">DRAFT_firestore.rules</span> deployment for
            full cloud persistence of exercise-level details. Summary records remain synced.
          </p>
        </div>
      )}

      {/* Live Workout Timer + Rest Timer + Live Summary */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <SurfaceCard className="p-6 lg:col-span-7 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#B6F23A]">Active Session</p>
              <h2 className="text-lg font-bold text-[#F5F7F2] mt-0.5">{activeSessionTitle}</h2>
            </div>

            <div className="flex items-center gap-5 font-mono">
              <div>
                <p className="text-[11px] font-sans text-[#A0A89D]">Elapsed</p>
                <p className="text-lg font-bold text-[#F5F7F2] tabular-nums inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-[#B6F23A]" />
                  {formatDuration(elapsedSeconds)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-sans text-[#A0A89D]">Volume</p>
                <p className="text-lg font-bold text-[#F5F7F2] tabular-nums">
                  {totalVolumeKg.toLocaleString()} kg
                </p>
              </div>
              <div>
                <p className="text-[11px] font-sans text-[#A0A89D]">Sets</p>
                <p className="text-lg font-bold text-[#B6F23A] tabular-nums">
                  {completedSets}/{totalSets}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-[#A0A89D]">
                <span>
                  {trackerExercises.length} exercises · {completedSets} sets completed
                </span>
                <span className="font-mono text-[#F5F7F2] tabular-nums">{completionPct}%</span>
              </div>
              <ProgressBar value={completionPct} label="Workout completion" />
            </div>

            <div>
              <label className="block text-[11px] text-[#A0A89D] mb-1">
                Session Notes (optional — saved with your workout record)
              </label>
              <input
                type="text"
                maxLength={500}
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
                placeholder="e.g., Felt strong on top set, slight shoulder tightness on warm-up..."
                className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2] placeholder:text-[#6F796F] focus:border-[#B6F23A]/45 focus:outline-none"
              />
            </div>
          </div>
        </SurfaceCard>

        {/* Rest Countdown Timer */}
        <SurfaceCard accent className="p-6 lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#B6F23A]">
              <Timer className="h-4 w-4" />
              Rest Countdown
            </span>
            <div className="flex items-center gap-1">
              {[60, 90, 120, 150].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => {
                    setRestDuration(sec);
                    setRestLeft(sec);
                    setRestRunning(false);
                  }}
                  className={`rounded-lg px-2 py-1 font-mono text-[11px] transition-colors ${
                    restDuration === sec
                      ? 'bg-[#B6F23A] text-[#080A08] font-bold'
                      : 'bg-[#0C100D] text-[#A0A89D] hover:text-[#F5F7F2]'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-3xl sm:text-4xl font-bold font-mono text-[#F5F7F2] tabular-nums">
              {formatDuration(restLeft)}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRestRunning((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23A] px-3.5 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a]"
              >
                {restRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {restRunning ? 'Pause' : 'Start'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRestRunning(false);
                  setRestLeft(restDuration);
                }}
                aria-label="Reset rest timer"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] text-[#A0A89D] hover:text-[#F5F7F2]"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>
        </SurfaceCard>
      </div>

      {/* Structured Exercise Tracking Cards */}
      {trackerExercises.length === 0 ? (
        <SurfaceCard className="p-8">
          <EmptyState
            icon={<Dumbbell className="h-5 w-5" />}
            title="No exercises loaded in this session"
            description="Load any training day from your Workout Planner or add equipment-compatible exercises directly."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => navigateToModule('workout-planner')}
                  className="rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08]"
                >
                  Open Workout Planner
                </button>
                <button
                  type="button"
                  onClick={() => setAddExerciseOpen(true)}
                  className="rounded-xl border border-[rgba(182,242,58,0.2)] bg-[#171E18] px-4 py-2 text-xs font-semibold text-[#F5F7F2]"
                >
                  Add Exercise Manually
                </button>
              </div>
            }
          />
        </SurfaceCard>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {trackerExercises.map((ex) => {
            const exDone = ex.sets.filter((s) => s.completed).length;
            return (
              <SurfaceCard key={ex.id} className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-[rgba(182,242,58,0.1)]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Dumbbell className="h-4 w-4 text-[#B6F23A] shrink-0" />
                      <h3 className="text-sm font-bold text-[#F5F7F2] truncate">{ex.name}</h3>
                    </div>
                    <p className="text-xs text-[#A0A89D] mt-0.5">
                      {ex.muscleGroup} · Rest {ex.restSeconds}s
                    </p>
                    {ex.notes && <p className="text-[11px] text-[#6F796F] mt-1">{ex.notes}</p>}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-xs text-[#B6F23A] tabular-nums">
                      {exDone}/{ex.sets.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeExerciseFromTracker(ex.id)}
                      aria-label={`Remove ${ex.name}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.12)] bg-[#0C100D] text-[#A0A89D] hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="grid grid-cols-12 gap-2 px-2 text-[11px] text-[#6F796F]">
                    <span className="col-span-2">Set</span>
                    <span className="col-span-4">Weight (kg)</span>
                    <span className="col-span-4">Reps</span>
                    <span className="col-span-2 text-right">Done</span>
                  </div>

                  {ex.sets.map((s) => (
                    <div
                      key={s.setNumber}
                      className={`grid grid-cols-12 items-center gap-2 rounded-xl px-2 py-2 ${
                        s.completed
                          ? 'bg-[#B6F23A]/10 border border-[#B6F23A]/20'
                          : 'bg-[#0C100D] border border-transparent'
                      }`}
                    >
                      <span className="col-span-2 font-mono text-xs text-[#A0A89D] tabular-nums">
                        #{s.setNumber}
                      </span>
                      <div className="col-span-4">
                        <input
                          type="number"
                          step="2.5"
                          aria-label={`${ex.name} set ${s.setNumber} weight`}
                          value={s.weightKg}
                          onChange={(e) =>
                            updateSetField(
                              ex.id,
                              s.setNumber,
                              'weightKg',
                              Number(e.target.value) || 0
                            )
                          }
                          className="w-full rounded-lg border border-[rgba(182,242,58,0.14)] bg-[#121713] px-2.5 py-1.5 font-mono text-xs text-[#F5F7F2] tabular-nums"
                        />
                      </div>
                      <div className="col-span-4">
                        <input
                          type="number"
                          aria-label={`${ex.name} set ${s.setNumber} reps`}
                          value={s.reps}
                          onChange={(e) =>
                            updateSetField(ex.id, s.setNumber, 'reps', Number(e.target.value) || 0)
                          }
                          className="w-full rounded-lg border border-[rgba(182,242,58,0.14)] bg-[#121713] px-2.5 py-1.5 font-mono text-xs text-[#F5F7F2] tabular-nums"
                        />
                      </div>
                      <div className="col-span-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => toggleSet(ex.id, s.setNumber, ex.restSeconds)}
                          aria-label={`Complete set ${s.setNumber}`}
                          className={`flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                            s.completed
                              ? 'bg-[#B6F23A] border-[#B6F23A] text-[#080A08]'
                              : 'border-[rgba(182,242,58,0.22)] text-transparent hover:border-[#B6F23A]'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </button>
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => addSetToExercise(ex.id)}
                    className="w-full rounded-xl border border-dashed border-[rgba(182,242,58,0.18)] py-1.5 text-xs font-medium text-[#A0A89D] hover:text-[#B6F23A] hover:border-[#B6F23A]/40 transition-colors"
                  >
                    + Add Set
                  </button>
                </div>
              </SurfaceCard>
            );
          })}
        </div>
      )}

      {/* Workout History & Performance Comparison */}
      <SurfaceCard className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#F5F7F2]">Workout History</h2>
            <p className="text-xs text-[#A0A89D]">
              Inspect, edit, or delete completed sessions saved to your Cloud Firestore account
            </p>
          </div>
          <span className="font-mono text-xs text-[#6F796F]">
            {workoutHistory.length} sessions logged
          </span>
        </div>

        {workoutHistory.length === 0 ? (
          <EmptyState
            icon={<Trophy className="h-5 w-5" />}
            title="No completed workouts yet"
            description="Check off your working sets above and click Finish & Save to record your first session."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[rgba(182,242,58,0.1)] text-xs text-[#A0A89D]">
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 px-3">Session</th>
                  <th className="py-2.5 px-3 text-right">Duration</th>
                  <th className="py-2.5 px-3 text-right">Exercises</th>
                  <th className="py-2.5 px-3 text-right">Volume</th>
                  <th className="py-2.5 px-3 text-right">Comparison / PR</th>
                  <th className="py-2.5 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(182,242,58,0.08)] text-xs">
                {workoutHistory.map((w, idx) => {
                  const prev = workoutHistory[idx + 1];
                  const volDiff = prev ? w.totalVolumeKg - prev.totalVolumeKg : 0;
                  const hasDetailedExercises = Boolean(w.exercises && w.exercises.length > 0);
                  return (
                    <tr key={w.id} className="hover:bg-[#171E18]/50">
                      <td className="py-3 pr-4 font-mono text-[#A0A89D] whitespace-nowrap">
                        {w.date}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-[#F5F7F2]">{w.title}</p>
                          {hasDetailedExercises && (
                            <span className="rounded bg-[#B6F23A]/15 px-1.5 py-0.5 font-mono text-[9px] text-[#B6F23A]">
                              DETAILED
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#6F796F]">
                          {w.muscleGroups.join(' · ')}
                          {w.notes ? ` · "${w.notes.slice(0, 48)}${w.notes.length > 48 ? '…' : ''}"` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[#F5F7F2] tabular-nums whitespace-nowrap">
                        {w.durationMin} min
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[#A0A89D] tabular-nums whitespace-nowrap">
                        {w.totalExercises} ({w.completedSets} sets)
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[#B6F23A] tabular-nums whitespace-nowrap">
                        {w.totalVolumeKg.toLocaleString()} kg
                      </td>
                      <td className="py-3 px-3 text-right text-[11px] whitespace-nowrap">
                        {w.personalRecords.length > 0 ? (
                          <span className="inline-flex items-center gap-1 text-[#B6F23A] font-medium">
                            <Trophy className="h-3 w-3" />
                            {w.personalRecords[0]}
                          </span>
                        ) : prev ? (
                          <span
                            className={`font-mono ${
                              volDiff >= 0 ? 'text-[#8FBF31]' : 'text-[#6F796F]'
                            }`}
                          >
                            {volDiff >= 0 ? '+' : ''}
                            {volDiff.toLocaleString()} kg vs prior
                          </span>
                        ) : (
                          <span className="text-[#6F796F]">Baseline</span>
                        )}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingWorkout(w)}
                            aria-label={`View ${w.title}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.14)] bg-[#0C100D] text-[#A0A89D] hover:text-[#B6F23A]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditWorkout(w)}
                            aria-label={`Edit ${w.title}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.14)] bg-[#0C100D] text-[#A0A89D] hover:text-[#F5F7F2]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteWorkoutId(w.id)}
                            aria-label={`Delete ${w.title}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.14)] bg-[#0C100D] text-[#A0A89D] hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SurfaceCard>

      <DemoNotice text="Clicking 'Finish & Save' persists your exercises, sets, reps, weights, and notes to your private Cloud Firestore history and updates your Dashboard, AI Assistant, and Analytics immediately." />

      {/* Add Exercise Modal */}
      <Modal
        open={addExerciseOpen}
        onClose={() => setAddExerciseOpen(false)}
        title="Add Exercise to Active Session"
        subtitle={
          showAllExercises
            ? 'Showing complete exercise library'
            : `Filtered for ${profile.gymAccess} (${plannerConfig.equipment.join(', ')})`
        }
      >
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowAllExercises((p) => !p)}
              className="text-xs font-semibold text-[#B6F23A] hover:underline"
            >
              {showAllExercises ? 'Filter to My Equipment' : 'Show Full Library'}
            </button>
          </div>
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {modalExercises.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => {
                  addExerciseToTracker(ex);
                  setAddExerciseOpen(false);
                }}
                className="w-full text-left rounded-xl border border-[rgba(182,242,58,0.1)] bg-[#0C100D] p-3 hover:border-[#B6F23A]/45 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-semibold text-[#F5F7F2]">{ex.name}</p>
                  <p className="text-[11px] text-[#A0A89D]">
                    {ex.muscleGroup} · {ex.equipment} · {ex.sets} × {ex.reps}
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#B6F23A]">Add</span>
              </button>
            ))}
          </div>
        </div>
      </Modal>

      {/* View Completed Workout Details Modal */}
      <Modal
        open={Boolean(viewingWorkout)}
        onClose={() => setViewingWorkout(null)}
        title={viewingWorkout?.title || 'Workout Details'}
        subtitle={
          viewingWorkout
            ? `${viewingWorkout.date} · ${viewingWorkout.durationMin} min · ${viewingWorkout.totalVolumeKg.toLocaleString()} kg volume`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        {viewingWorkout && (
          <div className="space-y-4 max-h-[72vh] overflow-y-auto pr-1">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.14)] p-3">
                <p className="text-[11px] font-sans text-[#A0A89D]">Volume</p>
                <p className="text-base font-bold text-[#B6F23A] mt-0.5">
                  {viewingWorkout.totalVolumeKg.toLocaleString()} kg
                </p>
              </div>
              <div className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.14)] p-3">
                <p className="text-[11px] font-sans text-[#A0A89D]">Sets Completed</p>
                <p className="text-base font-bold text-[#F5F7F2] mt-0.5">
                  {viewingWorkout.completedSets}
                </p>
              </div>
              <div className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.14)] p-3">
                <p className="text-[11px] font-sans text-[#A0A89D]">Duration</p>
                <p className="text-base font-bold text-[#F5F7F2] mt-0.5">
                  {viewingWorkout.durationMin} min
                </p>
              </div>
              <div className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.14)] p-3">
                <p className="text-[11px] font-sans text-[#A0A89D]">Est. Burn</p>
                <p className="text-base font-bold text-[#F5F7F2] mt-0.5">
                  {viewingWorkout.calories} kcal
                </p>
              </div>
            </div>

            {viewingWorkout.notes && (
              <div className="rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] p-3 text-xs">
                <p className="text-[11px] font-semibold text-[#B6F23A] mb-1">Session Notes</p>
                <p className="text-[#F5F7F2] leading-relaxed">{viewingWorkout.notes}</p>
              </div>
            )}

            {viewingWorkout.exercises && viewingWorkout.exercises.length > 0 ? (
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-[#F5F7F2]">
                  Recorded Exercises ({viewingWorkout.exercises.length})
                </h3>
                {viewingWorkout.exercises.map((ex) => (
                  <div
                    key={ex.id}
                    className="rounded-xl border border-[rgba(182,242,58,0.12)] bg-[#0C100D] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#F5F7F2]">{ex.name}</p>
                        <p className="text-[11px] text-[#A0A89D]">
                          {ex.muscleGroup} · Rest {ex.restSeconds}s
                        </p>
                      </div>
                      <span className="font-mono text-[11px] text-[#B6F23A]">
                        {ex.sets.filter((s) => s.completed).length}/{ex.sets.length} sets done
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {ex.sets.map((s) => (
                        <div
                          key={s.setNumber}
                          className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px] font-mono ${
                            s.completed
                              ? 'bg-[#B6F23A]/10 text-[#F5F7F2]'
                              : 'bg-[#121713] text-[#6F796F]'
                          }`}
                        >
                          <span>Set #{s.setNumber}</span>
                          <span>
                            {s.weightKg} kg × {s.reps} reps {s.completed ? '✓' : '(skipped)'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[rgba(182,242,58,0.18)] bg-[#0C100D] p-4 text-xs text-[#A0A89D]">
                This is a legacy summary-only workout record ({viewingWorkout.totalExercises}{' '}
                exercises, {viewingWorkout.completedSets} completed sets across{' '}
                {viewingWorkout.muscleGroups.join(', ') || 'General'}). Newly saved workouts
                preserve full exercise, set, rep, and weight breakdowns.
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[rgba(182,242,58,0.1)]">
              <button
                type="button"
                onClick={() => {
                  const target = viewingWorkout;
                  setViewingWorkout(null);
                  openEditWorkout(target);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[rgba(182,242,58,0.2)] bg-[#171E18] px-3.5 py-2 text-xs font-semibold text-[#F5F7F2] hover:border-[#B6F23A]/50"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Workout
              </button>
              <button
                type="button"
                onClick={() => setViewingWorkout(null)}
                className="rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Completed Workout Modal */}
      <Modal
        open={Boolean(editingWorkout)}
        onClose={() => {
          setEditingWorkout(null);
          setEditExercises([]);
        }}
        title="Edit Completed Workout"
        subtitle="Changes recalculate volume and completed sets deterministically and sync to Firestore"
        maxWidthClass="max-w-2xl"
      >
        {editingWorkout && (
          <form
            onSubmit={(e) => void handleSaveWorkoutEdit(e)}
            className="space-y-4 max-h-[74vh] overflow-y-auto pr-1"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="sm:col-span-1 space-y-1">
                <span className="text-xs text-[#A0A89D]">Date</span>
                <input
                  type="date"
                  required
                  value={editingWorkout.date}
                  onChange={(e) =>
                    setEditingWorkout({ ...editingWorkout, date: e.target.value })
                  }
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 font-mono text-xs text-[#F5F7F2]"
                />
              </label>
              <label className="sm:col-span-1 space-y-1">
                <span className="text-xs text-[#A0A89D]">Session Title</span>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={editingWorkout.title}
                  onChange={(e) =>
                    setEditingWorkout({ ...editingWorkout, title: e.target.value })
                  }
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
                />
              </label>
              <label className="sm:col-span-1 space-y-1">
                <span className="text-xs text-[#A0A89D]">Duration (min)</span>
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={editingWorkout.durationMin}
                  onChange={(e) =>
                    setEditingWorkout({
                      ...editingWorkout,
                      durationMin: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 font-mono text-xs text-[#F5F7F2]"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs text-[#A0A89D]">Session Notes</span>
              <textarea
                rows={2}
                maxLength={500}
                value={editingWorkout.notes ?? ''}
                onChange={(e) =>
                  setEditingWorkout({ ...editingWorkout, notes: e.target.value })
                }
                placeholder="Add notes on form, energy, or progression..."
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2] resize-none"
              />
            </label>

            {editExercises.length > 0 && (
              <div className="space-y-3">
                <p className="text-xs font-bold text-[#F5F7F2]">
                  Exercise Sets ({editExercises.length} exercises)
                </p>
                {editExercises.map((ex) => (
                  <div
                    key={ex.id}
                    className="rounded-xl border border-[rgba(182,242,58,0.12)] bg-[#0C100D] p-3 space-y-2"
                  >
                    <p className="text-xs font-semibold text-[#F5F7F2]">
                      {ex.name} <span className="text-[#6F796F]">· {ex.muscleGroup}</span>
                    </p>
                    {ex.sets.map((s) => (
                      <div
                        key={s.setNumber}
                        className="grid grid-cols-12 items-center gap-2 text-xs"
                      >
                        <span className="col-span-2 font-mono text-[#A0A89D]">
                          #{s.setNumber}
                        </span>
                        <input
                          type="number"
                          step="2.5"
                          min={0}
                          aria-label={`${ex.name} set ${s.setNumber} weight`}
                          value={s.weightKg}
                          onChange={(e) =>
                            updateEditSet(
                              ex.id,
                              s.setNumber,
                              'weightKg',
                              Math.max(0, Number(e.target.value) || 0)
                            )
                          }
                          className="col-span-4 rounded-lg border border-[rgba(182,242,58,0.14)] bg-[#121713] px-2 py-1 font-mono text-xs text-[#F5F7F2]"
                        />
                        <input
                          type="number"
                          min={0}
                          aria-label={`${ex.name} set ${s.setNumber} reps`}
                          value={s.reps}
                          onChange={(e) =>
                            updateEditSet(
                              ex.id,
                              s.setNumber,
                              'reps',
                              Math.max(0, Number(e.target.value) || 0)
                            )
                          }
                          className="col-span-4 rounded-lg border border-[rgba(182,242,58,0.14)] bg-[#121713] px-2 py-1 font-mono text-xs text-[#F5F7F2]"
                        />
                        <div className="col-span-2 flex justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              updateEditSet(ex.id, s.setNumber, 'completed', !s.completed)
                            }
                            aria-label={`Toggle set ${s.setNumber} completed`}
                            className={`flex h-6 w-6 items-center justify-center rounded-md border ${
                              s.completed
                                ? 'bg-[#B6F23A] border-[#B6F23A] text-[#080A08]'
                                : 'border-[rgba(182,242,58,0.22)] text-transparent'
                            }`}
                          >
                            <Check className="h-3 w-3 stroke-[3]" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[rgba(182,242,58,0.1)]">
              <button
                type="button"
                onClick={() => {
                  setEditingWorkout(null);
                  setEditExercises([]);
                }}
                className="rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#171E18] px-4 py-2 text-xs font-semibold text-[#F5F7F2]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingEdit}
                className="rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08] disabled:opacity-50"
              >
                {isSavingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete Completed Workout Confirm */}
      <ConfirmDialog
        open={Boolean(deleteWorkoutId)}
        title="Delete Workout Record?"
        description="This permanently removes the selected workout session from your history and Cloud Firestore."
        confirmLabel="Delete Workout"
        onCancel={() => setDeleteWorkoutId(null)}
        onConfirm={() => {
          if (deleteWorkoutId) {
            void deleteWorkoutSession(deleteWorkoutId);
          }
          setDeleteWorkoutId(null);
        }}
      />

      {/* Workout Completion Summary Modal */}
      <Modal
        open={Boolean(finishedRecord)}
        onClose={() => setFinishedRecord(null)}
        title="Workout Complete"
        subtitle="Session saved to your Cloud Firestore history"
        maxWidthClass="max-w-md"
      >
        {finishedRecord && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 font-mono">
              <div className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.14)] p-3.5">
                <p className="text-[11px] font-sans text-[#A0A89D]">Total Volume</p>
                <p className="mt-1 text-xl font-bold text-[#B6F23A]">
                  {finishedRecord.totalVolumeKg.toLocaleString()} kg
                </p>
              </div>
              <div className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.14)] p-3.5">
                <p className="text-[11px] font-sans text-[#A0A89D]">Completed Sets</p>
                <p className="mt-1 text-xl font-bold text-[#F5F7F2]">
                  {finishedRecord.completedSets} sets
                </p>
              </div>
              <div className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.14)] p-3.5">
                <p className="text-[11px] font-sans text-[#A0A89D]">Duration</p>
                <p className="mt-1 text-xl font-bold text-[#F5F7F2]">
                  {finishedRecord.durationMin} min
                </p>
              </div>
              <div className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.14)] p-3.5">
                <p className="text-[11px] font-sans text-[#A0A89D]">Est. Calories</p>
                <p className="mt-1 text-xl font-bold text-[#F5F7F2]">
                  {finishedRecord.calories} kcal
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setFinishedRecord(null)}
              className="w-full rounded-xl bg-[#B6F23A] py-2.5 text-xs font-semibold text-[#080A08]"
            >
              Done
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
};
