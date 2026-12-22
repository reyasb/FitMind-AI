import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  Camera,
  HardDrive,
  Loader2,
  Plus,
  Ruler,
  Scale,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
} from 'lucide-react';
import {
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
import { compressLocalImageFile } from '../../lib/localImageHelper';
import {
  ConfirmDialog,
  DemoNotice,
  EmptyState,
  MetricCard,
  Modal,
  ModuleHeader,
  ProgressBar,
  SegmentedControl,
  SurfaceCard,
} from '../ui/Primitives';

type TrendMetric = 'weightKg' | 'waistCm' | 'chestCm' | 'armsCm' | 'bodyFatPct';

export const BodyTransformationModule: React.FC = () => {
  const {
    profile,
    targets,
    measurements,
    progressPhotos,
    addMeasurement,
    addProgressPhoto,
    deleteProgressPhoto,
    updateProfile,
    formatWeight,
    pushToast,
  } = useFitMind();

  const [trendMetric, setTrendMetric] = useState<TrendMetric>('weightKg');
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [deletePhotoId, setDeletePhotoId] = useState<string | null>(null);
  const [compareBeforeId, setCompareBeforeId] = useState<string>('');
  const [compareAfterId, setCompareAfterId] = useState<string>('');
  const [photoLabel, setPhotoLabel] = useState('Front Check-In');
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const latest = measurements[0];
  const earliest = measurements[measurements.length - 1];

  const [entryForm, setEntryForm] = useState({
    date: getLocalDateIso(),
    weightKg: profile.currentWeightKg || 70,
    bodyFatPct: latest?.bodyFatPct ?? 0,
    chestCm: latest?.chestCm ?? 0,
    waistCm: latest?.waistCm ?? 0,
    hipsCm: latest?.hipsCm ?? 0,
    armsCm: latest?.armsCm ?? 0,
    thighsCm: latest?.thighsCm ?? 0,
    calvesCm: latest?.calvesCm ?? 0,
    note: '',
  });

  const [goalForm, setGoalForm] = useState({
    targetWeightKg: profile.targetWeightKg,
    targetDate: profile.targetDate,
  });

  const openCheckInModal = () => {
    setEntryForm({
      date: getLocalDateIso(),
      weightKg: profile.currentWeightKg || 70,
      bodyFatPct: latest?.bodyFatPct ?? 0,
      chestCm: latest?.chestCm ?? 0,
      waistCm: latest?.waistCm ?? 0,
      hipsCm: latest?.hipsCm ?? 0,
      armsCm: latest?.armsCm ?? 0,
      thighsCm: latest?.thighsCm ?? 0,
      calvesCm: latest?.calvesCm ?? 0,
      note: '',
    });
    setCheckInOpen(true);
  };

  const isGainingGoal = profile.targetWeightKg > profile.startWeightKg;
  const totalWeightChange = profile.currentWeightKg - profile.startWeightKg;
  const totalGoalSpan = Math.abs(profile.targetWeightKg - profile.startWeightKg);

  const directionalProgressKg = isGainingGoal
    ? Math.max(0, profile.currentWeightKg - profile.startWeightKg)
    : Math.max(0, profile.startWeightKg - profile.currentWeightKg);

  const targetCompletionPct =
    totalGoalSpan < 0.2
      ? 100
      : Math.min(100, Math.max(0, Math.round((directionalProgressKg / totalGoalSpan) * 100)));

  // Dynamic waist & pace stats from actual user measurements
  const waistReadings = measurements.filter((m) => m.waistCm > 0);
  const latestWaist = waistReadings[0]?.waistCm ?? 0;
  const firstWaist = waistReadings[waistReadings.length - 1]?.waistCm ?? 0;
  const waistDelta = waistReadings.length >= 2 ? latestWaist - firstWaist : 0;

  const paceStats = useMemo(() => {
    if (measurements.length < 2 || !latest || !earliest) {
      return { value: '—', sublabel: 'Log 2+ check-ins to compute pace', delta: 'Baseline' };
    }
    const diffKg = latest.weightKg - earliest.weightKg;
    const msDiff = Math.max(
      1,
      new Date(latest.date).getTime() - new Date(earliest.date).getTime()
    );
    const daysDiff = Math.max(1, msDiff / (1000 * 60 * 60 * 24));
    const per30d = (diffKg / daysDiff) * 30;
    const formatted = `${per30d > 0 ? '+' : ''}${per30d.toFixed(1)}`;
    return {
      value: formatted,
      sublabel: `Across ${measurements.length} logged check-ins`,
      delta: Math.abs(per30d) <= 2.2 ? 'Steady pace' : 'Fast shift',
    };
  }, [measurements, latest, earliest]);

  const chartData = useMemo(() => {
    return [...measurements].reverse().map((m) => ({
      date: m.date.slice(5) || m.date,
      weightKg:
        profile.units === 'imperial'
          ? Number((m.weightKg * 2.20462).toFixed(1))
          : m.weightKg,
      waistCm: m.waistCm,
      chestCm: m.chestCm,
      armsCm: m.armsCm,
      bodyFatPct: m.bodyFatPct,
    }));
  }, [measurements, profile.units]);

  const handleSaveEntry = (e: React.FormEvent) => {
    e.preventDefault();
    addMeasurement({
      ...entryForm,
      note: entryForm.note.trim() || 'Body composition check-in',
    });
    setCheckInOpen(false);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    void updateProfile({
      ...profile,
      targetWeightKg: goalForm.targetWeightKg,
      targetDate: goalForm.targetDate,
    });
    setGoalModalOpen(false);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsProcessingPhoto(true);
    setPhotoError(null);
    try {
      const compressed = await compressLocalImageFile(file, {
        maxDimension: 960,
        quality: 0.78,
      });
      addProgressPhoto({
        date: getLocalDateIso(),
        label: photoLabel.trim() || 'Progress Check-In',
        weightKg: profile.currentWeightKg,
        dataUrl: compressed.dataUrl,
        imageUrl: compressed.dataUrl,
        contentType: compressed.contentType,
        sizeBytes: compressed.sizeBytes,
      });
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not save check-in photo on this device.';
      setPhotoError(msg);
      pushToast(msg, 'error');
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const beforePhoto =
    progressPhotos.find((p) => p.id === compareBeforeId) ??
    progressPhotos[progressPhotos.length - 1];
  const afterPhoto =
    progressPhotos.find((p) => p.id === compareAfterId) ?? progressPhotos[0];

  const midpointWeightKg = Number(
    ((profile.startWeightKg + profile.targetWeightKg) / 2).toFixed(1)
  );
  const reachedTarget = isGainingGoal
    ? profile.currentWeightKg >= profile.targetWeightKg
    : profile.currentWeightKg <= profile.targetWeightKg;
  const reachedMidpoint = isGainingGoal
    ? profile.currentWeightKg >= midpointWeightKg
    : profile.currentWeightKg <= midpointWeightKg;

  const milestones = [
    {
      date: earliest?.date ?? getLocalDateIso(),
      title: 'Starting Baseline Recorded',
      detail: `${formatWeight(profile.startWeightKg)} · Goal: ${profile.primaryGoal}`,
      reached: true,
    },
    {
      date: measurements.length >= 2 ? latest?.date ?? 'Logged' : 'Upcoming',
      title: 'First Progress Check-In',
      detail:
        measurements.length >= 2
          ? `${measurements.length} entries recorded in your Cloud Firestore timeline.`
          : 'Log a follow-up measurement to unlock trend tracking.',
      reached: measurements.length >= 2,
    },
    {
      date: reachedMidpoint ? latest?.date ?? 'Reached' : 'In Progress',
      title: `50% Goal Checkpoint (${formatWeight(midpointWeightKg)})`,
      detail: `Currently at ${formatWeight(profile.currentWeightKg)} (${targetCompletionPct}% of goal span).`,
      reached: totalGoalSpan >= 0.5 && reachedMidpoint,
    },
    {
      date: profile.targetDate || 'Flexible',
      title: `Target Weight Milestone (${formatWeight(profile.targetWeightKg)})`,
      detail: targets.isUnder18
        ? 'Focus on healthy strength, skill, and consistent habits rather than strict scale weight.'
        : `Aligned with your ${profile.primaryGoal} plan.`,
      reached: totalGoalSpan >= 0.2 ? reachedTarget : true,
    },
  ];

  const metricLabelMap: Record<TrendMetric, { label: string; unit: string }> = {
    weightKg: { label: 'Weight', unit: profile.units === 'imperial' ? 'lb' : 'kg' },
    waistCm: { label: 'Waist', unit: 'cm' },
    chestCm: { label: 'Chest', unit: 'cm' },
    armsCm: { label: 'Arms', unit: 'cm' },
    bodyFatPct: { label: 'Est. Body Fat', unit: '%' },
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        meta={`Module 06 · ${profile.primaryGoal} · Weight, 6-Site Measurements & Private Photo Timeline`}
        title="Body Transformation Tracker"
        subtitle="Track body composition trends, six-site circumference logs, milestones, and optional private on-device check-in photos."
        action={
          <>
            <button
              type="button"
              onClick={() => {
                setGoalForm({
                  targetWeightKg: profile.targetWeightKg,
                  targetDate: profile.targetDate,
                });
                setGoalModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[rgba(182,242,58,0.18)] bg-[#171E18] px-3.5 py-2 text-xs font-semibold text-[#F5F7F2] hover:border-[#B6F23A]/45 whitespace-nowrap"
            >
              <Target className="h-3.5 w-3.5" />
              Edit Goal
            </button>
            <button
              type="button"
              onClick={openCheckInModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] lime-glow-btn whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Check-In
            </button>
          </>
        }
      />

      {/* Weight & Goal KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Current Weight"
          value={formatWeight(profile.currentWeightKg).split(' ')[0]}
          unit={formatWeight(profile.currentWeightKg).split(' ')[1]}
          sublabel={`Started at ${formatWeight(profile.startWeightKg)}`}
          delta={`${totalWeightChange > 0 ? '+' : ''}${totalWeightChange.toFixed(1)} kg`}
          icon={<Scale className="h-4 w-4" />}
        />
        <MetricCard
          label="Target Weight"
          value={formatWeight(profile.targetWeightKg).split(' ')[0]}
          unit={formatWeight(profile.targetWeightKg).split(' ')[1]}
          sublabel={`Target date: ${profile.targetDate || 'Flexible'}`}
          delta={`${targetCompletionPct}% complete`}
          progressPct={targetCompletionPct}
          icon={<Target className="h-4 w-4" />}
        />
        <MetricCard
          label="Latest Waist"
          value={latestWaist > 0 ? latestWaist.toFixed(1) : '—'}
          unit={latestWaist > 0 ? 'cm' : ''}
          sublabel={
            waistReadings.length >= 2
              ? `${waistDelta > 0 ? '+' : ''}${waistDelta.toFixed(1)} cm since first waist log`
              : 'Optional circumference tracking'
          }
          delta={latest && latest.bodyFatPct > 0 ? `${latest.bodyFatPct.toFixed(1)}% BF` : 'Optional'}
          icon={<Ruler className="h-4 w-4" />}
        />
        <MetricCard
          label="30-Day Pace"
          value={paceStats.value}
          unit={paceStats.value !== '—' ? 'kg / 30d' : ''}
          sublabel={paceStats.sublabel}
          delta={paceStats.delta}
          icon={
            isGainingGoal ? (
              <TrendingUp className="h-4 w-4" />
            ) : (
              <TrendingDown className="h-4 w-4" />
            )
          }
        />
      </div>

      {/* Trend Chart + Transformation Timeline */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <SurfaceCard className="p-6 xl:col-span-8 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-[#F5F7F2]">
                {metricLabelMap[trendMetric].label} Progression
              </h2>
              <p className="text-xs text-[#A0A89D]">
                Multi-week check-in history synced with Cloud Firestore & Analytics
              </p>
            </div>
            <SegmentedControl
              ariaLabel="Select transformation chart metric"
              value={trendMetric}
              onChange={setTrendMetric}
              options={[
                { value: 'weightKg', label: 'Weight' },
                { value: 'waistCm', label: 'Waist' },
                { value: 'chestCm', label: 'Chest' },
                { value: 'armsCm', label: 'Arms' },
                { value: 'bodyFatPct', label: 'Body Fat' },
              ]}
            />
          </div>

          {chartData.length === 0 ? (
            <EmptyState
              icon={<Scale className="h-5 w-5" />}
              title="No check-ins recorded yet"
              description="Add your first check-in to visualize weight and measurement trends over time."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(182,242,58,0.07)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    stroke="#6F796F"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    domain={['dataMin - 1', 'dataMax + 1']}
                    stroke="#6F796F"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0C100D',
                      borderColor: 'rgba(182,242,58,0.28)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                    formatter={(v) => [
                      `${Number(v ?? 0)} ${metricLabelMap[trendMetric].unit}`,
                      metricLabelMap[trendMetric].label,
                    ]}
                  />
                  <Line
                    type="monotone"
                    dataKey={trendMetric}
                    stroke="#B6F23A"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#080A08', stroke: '#B6F23A', strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </SurfaceCard>

        {/* Transformation Milestones Timeline */}
        <SurfaceCard className="p-6 xl:col-span-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#F5F7F2]">Transformation Timeline</h2>
              <p className="text-xs text-[#A0A89D]">Personalized milestones & target progress</p>
            </div>
            <Award className="h-4 w-4 text-[#B6F23A]" />
          </div>

          <div className="space-y-4 pt-1">
            {milestones.map((m, idx) => (
              <div key={m.title} className="flex gap-3.5">
                <div className="flex flex-col items-center">
                  <span
                    className={`h-3 w-3 rounded-full mt-1 ${
                      m.reached
                        ? 'bg-[#B6F23A]'
                        : 'border border-[#6F796F] bg-transparent'
                    }`}
                  />
                  {idx < milestones.length - 1 && (
                    <span className="w-px flex-1 bg-[rgba(182,242,58,0.16)] my-1" />
                  )}
                </div>
                <div className="pb-2">
                  <p className="text-[11px] font-mono text-[#6F796F]">{m.date}</p>
                  <p className="text-xs font-semibold text-[#F5F7F2] mt-0.5">{m.title}</p>
                  <p className="text-xs text-[#A0A89D] leading-snug mt-0.5">{m.detail}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-[rgba(182,242,58,0.1)] space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-[#A0A89D]">Target Completion</span>
              <span className="font-mono text-[#B6F23A] tabular-nums">{targetCompletionPct}%</span>
            </div>
            <ProgressBar value={targetCompletionPct} label="Transformation goal completion" />
          </div>
        </SurfaceCard>
      </div>

      {/* Full 6-Site Body Measurements Table */}
      <SurfaceCard className="p-6 space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-[#F5F7F2]">Six-Site Body Measurements Log</h2>
            <p className="text-xs text-[#A0A89D]">
              Chest, Waist, Hips, Arms, Thighs, and Calves circumference history (cm)
            </p>
          </div>
          <span className="text-xs font-mono text-[#6F796F]">{measurements.length} entries</span>
        </div>

        {measurements.length === 0 ? (
          <EmptyState
            icon={<Ruler className="h-5 w-5" />}
            title="No measurements recorded yet"
            description="Click Add Check-In above to log your current weight and optional body measurements."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[rgba(182,242,58,0.1)] text-xs text-[#A0A89D]">
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 px-2.5 text-right">Weight</th>
                  <th className="py-2.5 px-2.5 text-right">BF %</th>
                  <th className="py-2.5 px-2.5 text-right">Chest</th>
                  <th className="py-2.5 px-2.5 text-right">Waist</th>
                  <th className="py-2.5 px-2.5 text-right">Hips</th>
                  <th className="py-2.5 px-2.5 text-right">Arms</th>
                  <th className="py-2.5 px-2.5 text-right">Thighs</th>
                  <th className="py-2.5 px-2.5 text-right">Calves</th>
                  <th className="py-2.5 pl-4">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(182,242,58,0.08)] text-xs">
                {measurements.map((row) => (
                  <tr key={row.id} className="hover:bg-[#171E18]/50">
                    <td className="py-3 pr-4 font-mono text-[#F5F7F2] whitespace-nowrap">
                      {row.date}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono text-[#B6F23A] tabular-nums whitespace-nowrap">
                      {formatWeight(row.weightKg)}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono text-[#F5F7F2] tabular-nums">
                      {row.bodyFatPct > 0 ? `${row.bodyFatPct.toFixed(1)}%` : '—'}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono text-[#A0A89D] tabular-nums">
                      {row.chestCm > 0 ? row.chestCm.toFixed(1) : '—'}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono text-[#F5F7F2] tabular-nums">
                      {row.waistCm > 0 ? row.waistCm.toFixed(1) : '—'}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono text-[#A0A89D] tabular-nums">
                      {row.hipsCm > 0 ? row.hipsCm.toFixed(1) : '—'}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono text-[#A0A89D] tabular-nums">
                      {row.armsCm > 0 ? row.armsCm.toFixed(1) : '—'}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono text-[#A0A89D] tabular-nums">
                      {row.thighsCm > 0 ? row.thighsCm.toFixed(1) : '—'}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono text-[#A0A89D] tabular-nums">
                      {row.calvesCm > 0 ? row.calvesCm.toFixed(1) : '—'}
                    </td>
                    <td className="py-3 pl-4 text-[#A0A89D] max-w-[220px] truncate">{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SurfaceCard>

      {/* Optional Local-Only Check-In Photos */}
      <SurfaceCard className="p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[rgba(182,242,58,0.1)] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[#F5F7F2]">Local Check-In Photos</h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8FBF31]">
                <HardDrive className="h-3 w-3" /> Stored Only on This Device
              </span>
            </div>
            <p className="text-xs text-[#A0A89D] mt-0.5">
              Optional JPEG, PNG, or WebP comparison photos stay privately in your browser on this
              device and are never uploaded to cloud servers. Weight &amp; body measurements sync
              through Cloud Firestore.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              type="text"
              value={photoLabel}
              onChange={(e) => setPhotoLabel(e.target.value)}
              placeholder="Photo label (e.g., Week 6 Front)"
              className="rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2] w-44"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handlePhotoUpload(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={isProcessingPhoto}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23A] px-3.5 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] disabled:opacity-55 whitespace-nowrap"
            >
              {isProcessingPhoto ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" />
                  Add Local Photo
                </>
              )}
            </button>
          </div>
        </div>

        {photoError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
            <p>{photoError}</p>
          </div>
        )}

        {progressPhotos.length === 0 ? (
          <EmptyState
            icon={<Camera className="h-5 w-5" />}
            title="No local check-in photos added yet"
            description="Add an optional photo from this device for a private date-stamped gallery, or add two photos to compare Before & After side-by-side."
            action={
              <button
                type="button"
                disabled={isProcessingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[rgba(182,242,58,0.22)] bg-[#171E18] px-4 py-2 text-xs font-semibold text-[#F5F7F2] hover:border-[#B6F23A]/50"
              >
                <Upload className="h-3.5 w-3.5" />
                Select Local Photo
              </button>
            }
          />
        ) : (
          <div className="space-y-6">
            {progressPhotos.length >= 2 && beforePhoto && afterPhoto && (
              <div className="rounded-2xl bg-[#0C100D] border border-[rgba(182,242,58,0.12)] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs font-semibold text-[#B6F23A]">
                    Before &amp; After Private Comparison
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                      aria-label="Select before photo"
                      value={beforePhoto.id}
                      onChange={(e) => setCompareBeforeId(e.target.value)}
                      className="rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#121713] px-2.5 py-1 text-xs text-[#F5F7F2]"
                    >
                      {progressPhotos.map((p) => (
                        <option key={p.id} value={p.id}>
                          Before: {p.date} ({p.label})
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Select after photo"
                      value={afterPhoto.id}
                      onChange={(e) => setCompareAfterId(e.target.value)}
                      className="rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#121713] px-2.5 py-1 text-xs text-[#F5F7F2]"
                    >
                      {progressPhotos.map((p) => (
                        <option key={p.id} value={p.id}>
                          After: {p.date} ({p.label})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {[
                    { tag: 'Before', photo: beforePhoto },
                    { tag: 'After', photo: afterPhoto },
                  ].map(({ tag, photo }) => (
                    <div
                      key={tag}
                      className="rounded-xl overflow-hidden border border-[rgba(182,242,58,0.12)] bg-[#121713]"
                    >
                      <img
                        src={photo.imageUrl || photo.dataUrl}
                        alt={`${tag}: ${photo.label}`}
                        className="w-full h-64 object-cover"
                      />
                      <div className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#F5F7F2]">
                          {tag} · {photo.label}
                        </span>
                        <span className="font-mono text-[#A0A89D]">
                          {photo.date} · {formatWeight(photo.weightKg)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {progressPhotos.map((photo) => (
                <div
                  key={photo.id}
                  className="rounded-xl overflow-hidden border border-[rgba(182,242,58,0.12)] bg-[#0C100D]"
                >
                  <img
                    src={photo.imageUrl || photo.dataUrl}
                    alt={photo.label}
                    className="w-full h-44 object-cover"
                  />
                  <div className="p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F5F7F2] truncate">
                        {photo.label}
                      </p>
                      <p className="text-[11px] font-mono text-[#6F796F]">
                        {photo.date} · {formatWeight(photo.weightKg)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeletePhotoId(photo.id)}
                      aria-label={`Delete ${photo.label}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[rgba(182,242,58,0.14)] text-[#A0A89D] hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </SurfaceCard>

      <DemoNotice text="Weight entries and body measurements sync privately to your Cloud Firestore account and update Dashboard and Analytics immediately." />

      {/* Add Check-In Modal */}
      <Modal
        open={checkInOpen}
        onClose={() => setCheckInOpen(false)}
        title="Add Weight & Six-Site Measurement Entry"
        subtitle="Updates your current weight across Dashboard, Profile, and Analytics"
      >
        <form onSubmit={handleSaveEntry} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="text-xs text-[#A0A89D]">Date</span>
              <input
                type="date"
                value={entryForm.date}
                onChange={(e) => setEntryForm({ ...entryForm, date: e.target.value })}
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-2 font-mono text-xs text-[#F5F7F2]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#A0A89D]">Weight (kg)</span>
              <input
                type="number"
                step="0.1"
                required
                value={entryForm.weightKg}
                onChange={(e) =>
                  setEntryForm({ ...entryForm, weightKg: Number(e.target.value) || 0 })
                }
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-2 font-mono text-xs text-[#F5F7F2]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[#A0A89D]">Body Fat (%)</span>
              <input
                type="number"
                step="0.1"
                min={0}
                value={entryForm.bodyFatPct}
                onChange={(e) =>
                  setEntryForm({ ...entryForm, bodyFatPct: Number(e.target.value) || 0 })
                }
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-2 font-mono text-xs text-[#F5F7F2]"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {(
              [
                ['chestCm', 'Chest (cm)'],
                ['waistCm', 'Waist (cm)'],
                ['hipsCm', 'Hips (cm)'],
                ['armsCm', 'Arms (cm)'],
                ['thighsCm', 'Thighs (cm)'],
                ['calvesCm', 'Calves (cm)'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="space-y-1">
                <span className="text-xs text-[#A0A89D]">{label}</span>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={entryForm[key]}
                  onChange={(e) =>
                    setEntryForm({ ...entryForm, [key]: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-2 font-mono text-xs text-[#F5F7F2]"
                />
              </label>
            ))}
          </div>

          <label className="block space-y-1">
            <span className="text-xs text-[#A0A89D]">Check-In Note</span>
            <input
              type="text"
              value={entryForm.note}
              onChange={(e) => setEntryForm({ ...entryForm, note: e.target.value })}
              placeholder="Morning fasted check-in..."
              className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
            />
          </label>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setCheckInOpen(false)}
              className="rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#171E18] px-4 py-2 text-xs font-semibold text-[#F5F7F2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08]"
            >
              Save Check-In
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Goal Modal */}
      <Modal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title="Edit Body Transformation Goal"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          <label className="block space-y-1">
            <span className="text-xs text-[#A0A89D]">Target Weight (kg)</span>
            <input
              type="number"
              step="0.1"
              required
              value={goalForm.targetWeightKg}
              onChange={(e) =>
                setGoalForm({ ...goalForm, targetWeightKg: Number(e.target.value) || 70 })
              }
              className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 font-mono text-sm text-[#F5F7F2]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-[#A0A89D]">Target Date</span>
            <input
              type="date"
              required
              value={goalForm.targetDate}
              onChange={(e) => setGoalForm({ ...goalForm, targetDate: e.target.value })}
              className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3 py-2 font-mono text-sm text-[#F5F7F2]"
            />
          </label>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setGoalModalOpen(false)}
              className="rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#171E18] px-4 py-2 text-xs font-semibold text-[#F5F7F2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08]"
            >
              Update Goal
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Photo Confirm */}
      <ConfirmDialog
        open={Boolean(deletePhotoId)}
        title="Delete Local Check-In Photo?"
        description="This removes the selected check-in photo from this device."
        confirmLabel="Delete Photo"
        onCancel={() => setDeletePhotoId(null)}
        onConfirm={() => {
          if (deletePhotoId) {
            deleteProgressPhoto(deletePhotoId);
          }
          setDeletePhotoId(null);
        }}
      />
    </div>
  );
};
