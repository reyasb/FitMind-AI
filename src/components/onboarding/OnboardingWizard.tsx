import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Dumbbell,
  Edit3,
  Flame,
  HeartPulse,
  Plus,
  RefreshCw,
  Salad,
  Save,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
  User,
  X,
  Zap,
} from 'lucide-react';
import { useFitMind } from '../../context/FitMindContext';
import {
  calculatePersonalizedTargets,
  cmToFtIn,
  ftInToCm,
  kgToLb,
  lbToKg,
} from '../../lib/fitnessEngine';
import {
  ActivityLevel,
  DietaryPreference,
  ExperienceLevel,
  FitnessGoal,
  GymAccess,
  NutritionBudget,
  OnboardingDraft,
  TargetPace,
  UnitSystem,
} from '../../types/fitness';
import { SegmentedControl, SurfaceCard } from '../ui/Primitives';

const STEPS = [
  { id: 0, code: 'A', title: 'Basic Info', subtitle: 'Body baseline & units' },
  { id: 1, code: 'B', title: 'Fitness Background', subtitle: 'Experience & equipment' },
  { id: 2, code: 'C', title: 'Fitness Goal', subtitle: 'Primary training focus' },
  { id: 3, code: 'D', title: 'Nutrition', subtitle: 'Diet & food preferences' },
  { id: 4, code: 'E', title: 'Review & Launch', subtitle: 'Confirm personalized plan' },
];

const EXPERIENCE_OPTIONS: Array<{ value: ExperienceLevel; desc: string }> = [
  { value: 'Beginner', desc: 'New to structured training or under 6 months consistent' },
  { value: 'Intermediate', desc: '6–24 months consistent lifting with solid technique' },
  { value: 'Advanced', desc: '2+ years structured progression and higher volume tolerance' },
];

const ACTIVITY_OPTIONS: Array<{ value: ActivityLevel; desc: string }> = [
  { value: 'Sedentary', desc: 'Desk-based routine, under 5,000 steps/day' },
  { value: 'Lightly active', desc: 'Light movement or 1–2 casual activities/week' },
  { value: 'Moderately active', desc: 'Regular movement or 3–4 moderate sessions/week' },
  { value: 'Very active', desc: 'Physically demanding routine or 5+ active days/week' },
  { value: 'Extremely active', desc: 'High-volume athletic training or physical labor daily' },
];

const GYM_ACCESS_OPTIONS: Array<{ value: GymAccess; desc: string }> = [
  { value: 'Commercial gym', desc: 'Barbells, racks, cables, dumbbells & machines' },
  { value: 'Home workout', desc: 'Train at home with your selected equipment' },
  { value: 'Both', desc: 'Flexible mix of gym days and home sessions' },
];

const EQUIPMENT_PRESETS = [
  'Full gym equipment',
  'Dumbbells',
  'Resistance bands',
  'Bodyweight only',
  'Barbell',
  'Pull-Up Bar',
  'Bench',
];

const GOAL_CARDS: Array<{
  goal: FitnessGoal;
  title: string;
  description: string;
  emphasis: string;
  icon: React.ReactNode;
}> = [
  {
    goal: 'Bulk / Muscle Gain',
    title: 'Bulk / Muscle Gain',
    description: 'Build lean muscle mass through progressive hypertrophy training and a conservative calorie surplus.',
    emphasis: 'Hypertrophy · Progressive overload · Surplus fueling',
    icon: <TrendingUp className="h-5 w-5" />,
  },
  {
    goal: 'Cut / Fat Loss',
    title: 'Cut / Fat Loss',
    description: 'Reduce body fat steadily while preserving strength and muscle with elevated protein and daily steps.',
    emphasis: 'Moderate deficit · High protein · Strength retention',
    icon: <Flame className="h-5 w-5" />,
  },
  {
    goal: 'Body Recomposition',
    title: 'Body Recomposition',
    description: 'Improve body composition near maintenance calories by combining consistent lifting with high protein.',
    emphasis: 'Near-maintenance · High protein · Steady progression',
    icon: <RefreshCw className="h-5 w-5" />,
  },
  {
    goal: 'Strength',
    title: 'Strength',
    description: 'Increase maximal compound lift strength with lower rep ranges, longer rests, and performance fueling.',
    emphasis: 'Compound focus · Longer rest · Force output',
    icon: <Dumbbell className="h-5 w-5" />,
  },
  {
    goal: 'Endurance',
    title: 'Endurance',
    description: 'Enhance work capacity, stamina, and conditioning with higher-rep circuits and carbohydrate support.',
    emphasis: 'Work capacity · Stamina · Carbohydrate fueling',
    icon: <Zap className="h-5 w-5" />,
  },
  {
    goal: 'General Fitness',
    title: 'General Fitness',
    description: 'Build sustainable strength, mobility, energy, and daily wellness habits that fit your routine.',
    emphasis: 'Balanced volume · Mobility · Sustainable habits',
    icon: <HeartPulse className="h-5 w-5" />,
  },
];

const DIETARY_OPTIONS: DietaryPreference[] = [
  'Vegetarian',
  'Vegan',
  'Eggetarian',
  'Non-vegetarian',
  'Other',
];

const COMMON_ALLERGIES = ['Peanuts', 'Tree Nuts', 'Dairy', 'Eggs', 'Gluten', 'Soy', 'Fish', 'Shellfish'];

export const OnboardingWizard: React.FC = () => {
  const {
    onboardingDraft,
    onboardingCompleted,
    saveOnboardingDraft,
    completeOnboarding,
    navigate,
    pushToast,
  } = useFitMind();

  const [draft, setDraft] = useState<OnboardingDraft>(onboardingDraft);
  const [step, setStep] = useState<number>(Math.min(4, Math.max(0, onboardingDraft.step || 0)));
  const [errors, setErrors] = useState<string[]>([]);
  const [customAllergy, setCustomAllergy] = useState('');
  const [saving, setSaving] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [completedBanner, setCompletedBanner] = useState(false);

  // Convert displayed numbers cleanly when toggling Metric <-> Imperial
  const handleUnitChange = (nextUnit: UnitSystem) => {
    if (nextUnit === draft.units) return;
    if (nextUnit === 'imperial') {
      const cm = Number(draft.heightCm);
      const ftIn = cm > 0 ? cmToFtIn(cm) : { feet: 5, inches: 9 };
      const cw = Number(draft.currentWeight);
      const tw = Number(draft.targetWeight);
      setDraft({
        ...draft,
        units: 'imperial',
        heightFt: String(ftIn.feet),
        heightIn: String(ftIn.inches),
        currentWeight: cw > 0 ? String(kgToLb(cw)) : '',
        targetWeight: tw > 0 ? String(kgToLb(tw)) : '',
      });
    } else {
      const ft = Number(draft.heightFt) || 5;
      const inc = Number(draft.heightIn) || 9;
      const cw = Number(draft.currentWeight);
      const tw = Number(draft.targetWeight);
      setDraft({
        ...draft,
        units: 'metric',
        heightCm: String(ftInToCm(ft, inc)),
        currentWeight: cw > 0 ? String(lbToKg(cw)) : '',
        targetWeight: tw > 0 ? String(lbToKg(tw)) : '',
      });
    }
  };

  const toggleEquipment = (item: string) => {
    const exists = draft.availableEquipment.includes(item);
    let next: string[];
    if (item === 'Bodyweight only' && !exists) {
      next = ['Bodyweight only'];
    } else if (exists) {
      next = draft.availableEquipment.filter((e) => e !== item);
    } else {
      next = [...draft.availableEquipment.filter((e) => e !== 'Bodyweight only'), item];
    }
    setDraft({ ...draft, availableEquipment: next.length ? next : ['Bodyweight only'] });
  };

  const toggleAllergy = (tag: string) => {
    const exists = draft.allergies.includes(tag);
    setDraft({
      ...draft,
      allergies: exists ? draft.allergies.filter((a) => a !== tag) : [...draft.allergies, tag],
    });
  };

  const addCustomAllergy = () => {
    const clean = customAllergy.trim();
    if (!clean) return;
    if (!draft.allergies.includes(clean)) {
      setDraft({ ...draft, allergies: [...draft.allergies, clean] });
    }
    setCustomAllergy('');
  };

  const validateStep = (targetStep: number): string[] => {
    const errs: string[] = [];
    if (targetStep === 0) {
      if (!draft.fullName.trim()) errs.push('Full name is required.');
      const ageNum = Number(draft.age);
      if (!draft.age || Number.isNaN(ageNum) || ageNum < 13 || ageNum > 100) {
        errs.push('Enter a valid age between 13 and 100.');
      }
      if (draft.units === 'metric') {
        const h = Number(draft.heightCm);
        if (!h || h < 100 || h > 250) errs.push('Enter a valid height between 100 and 250 cm.');
      } else {
        const ft = Number(draft.heightFt);
        const inc = Number(draft.heightIn);
        if (!ft || ft < 3 || ft > 8 || inc < 0 || inc > 11) {
          errs.push('Enter a valid height in feet (3–8) and inches (0–11).');
        }
      }
      const cw = Number(draft.currentWeight);
      const tw = Number(draft.targetWeight);
      const minW = draft.units === 'imperial' ? 55 : 25;
      const maxW = draft.units === 'imperial' ? 750 : 350;
      if (!cw || cw < minW || cw > maxW) {
        errs.push(`Enter a valid current body weight (${minW}–${maxW} ${draft.units === 'imperial' ? 'lb' : 'kg'}).`);
      }
      if (!tw || tw < minW || tw > maxW) {
        errs.push(`Enter a valid target body weight (${minW}–${maxW} ${draft.units === 'imperial' ? 'lb' : 'kg'}).`);
      }
      if (!draft.country.trim()) errs.push('Country is required.');
    }

    if (targetStep === 1) {
      if (draft.availableEquipment.length === 0 && !draft.customEquipment.trim()) {
        errs.push('Select at least one equipment option (or Bodyweight only).');
      }
      if (draft.weeklySessionTarget < 2 || draft.weeklySessionTarget > 6) {
        errs.push('Select between 2 and 6 workout days per week.');
      }
    }

    if (targetStep === 2) {
      if (!draft.primaryGoal) {
        errs.push('Please select your primary fitness goal to continue.');
      }
    }

    if (targetStep === 3) {
      if (!draft.dietaryPreference) {
        errs.push('Please select a dietary preference.');
      }
      if (draft.mealsPerDay < 2 || draft.mealsPerDay > 6) {
        errs.push('Select between 2 and 6 meals per day.');
      }
    }

    return errs;
  };

  // Live preview of calculated personalized targets for Step E
  const previewTargets = useMemo(() => {
    const heightCm =
      draft.units === 'imperial'
        ? ftInToCm(Number(draft.heightFt) || 0, Number(draft.heightIn) || 0)
        : Number(draft.heightCm) || 0;
    const currentWeightKg =
      draft.units === 'imperial'
        ? lbToKg(Number(draft.currentWeight) || 0)
        : Number(draft.currentWeight) || 0;
    const targetWeightKg =
      draft.units === 'imperial'
        ? lbToKg(Number(draft.targetWeight) || 0)
        : Number(draft.targetWeight) || 0;

    return calculatePersonalizedTargets({
      age: Number(draft.age) || 0,
      gender: draft.gender,
      heightCm,
      currentWeightKg,
      targetWeightKg,
      activityLevel: draft.activityLevel,
      experienceLevel: draft.experienceLevel,
      primaryGoal: (draft.primaryGoal || 'General Fitness') as FitnessGoal,
      targetPace: draft.targetPace,
      weeklySessionTarget: draft.weeklySessionTarget,
    });
  }, [draft]);

  const handleNext = async () => {
    const stepErrors = validateStep(step);
    if (stepErrors.length > 0) {
      setErrors(stepErrors);
      return;
    }
    setErrors([]);
    const nextStep = Math.min(4, step + 1);
    const updated = { ...draft, step: nextStep };
    setDraft(updated);
    setStep(nextStep);
    try {
      await saveOnboardingDraft(updated);
    } catch {
      // keep user moving smoothly even if transient network hiccup occurs
    }
  };

  const handleBack = () => {
    setErrors([]);
    setStep((prev) => Math.max(0, prev - 1));
  };

  const handleSaveAndResumeLater = async () => {
    setSaving(true);
    try {
      await saveOnboardingDraft({ ...draft, step });
      pushToast('Onboarding progress saved! You can resume anytime from your Dashboard.', 'info');
      navigate('/dashboard');
    } finally {
      setSaving(false);
    }
  };

  const handleCompletePlan = async () => {
    const allErrors = [
      ...validateStep(0),
      ...validateStep(1),
      ...validateStep(2),
      ...validateStep(3),
    ];
    if (allErrors.length > 0) {
      setErrors(allErrors);
      return;
    }
    setCompleting(true);
    setErrors([]);
    try {
      await completeOnboarding(draft);
      setCompletedBanner(true);
      window.setTimeout(() => {
        navigate('/dashboard');
      }, 1500);
    } catch {
      setErrors(['Failed to save your personalized plan to cloud storage. Please try again.']);
    } finally {
      setCompleting(false);
    }
  };

  const progressPct = Math.round(((step + 1) / STEPS.length) * 100);

  if (completedBanner) {
    return (
      <div className="max-w-2xl mx-auto py-16">
        <SurfaceCard accent className="p-10 text-center space-y-5">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#B6F23A]/15 border border-[#B6F23A]/40 text-[#B6F23A]">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#B6F23A] uppercase tracking-wider">
              All 9 Modules Unlocked
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#F5F7F2]">
              Your Personalized Plan Is Ready,{' '}
              <span className="italic text-[#B6F23A]">{draft.fullName.split(' ')[0]}</span>!
            </h1>
            <p className="text-sm text-[#A0A89D] max-w-md mx-auto leading-relaxed">
              Your {draft.primaryGoal} schedule, {draft.dietaryPreference.toLowerCase()} nutrition
              guidelines, and recovery targets are now synced across FitMind AI.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#B6F23A] px-6 py-3 text-sm font-semibold text-[#080A08] hover:bg-[#c5f85a] lime-glow-btn"
          >
            Enter My Personalized Dashboard
            <ArrowRight className="h-4 w-4" />
          </button>
        </SurfaceCard>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-10">
      {/* Header & Progress */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between pb-4 border-b border-[rgba(182,242,58,0.12)]">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#B6F23A]">
            Personalized Fitness Onboarding · Step {STEPS[step].code} of E
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F5F7F2]">
            {STEPS[step].title}
          </h1>
          <p className="text-sm text-[#A0A89D]">
            {onboardingCompleted
              ? 'Update your onboarding profile to recalculate your targets and weekly plan.'
              : 'Tell us about your body, equipment, goal, and nutrition so every module is built around you.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleSaveAndResumeLater}
          disabled={saving}
          className="inline-flex items-center gap-2 self-start sm:self-auto rounded-xl border border-[rgba(182,242,58,0.18)] bg-[#121713] px-4 py-2 text-xs font-semibold text-[#A0A89D] hover:text-[#F5F7F2] hover:border-[#B6F23A]/40 transition-colors whitespace-nowrap"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? 'Saving...' : 'Save & Resume Later'}
        </button>
      </div>

      {/* Stepper Indicator */}
      <SurfaceCard className="p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[#A0A89D]">
            Step {step + 1} of {STEPS.length} · <span className="text-[#F5F7F2] font-semibold">{STEPS[step].subtitle}</span>
          </span>
          <span className="font-mono font-semibold text-[#B6F23A] tabular-nums">{progressPct}%</span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-[#1B231D] overflow-hidden">
          <div
            className="h-full bg-[#B6F23A] rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="grid grid-cols-5 gap-2 pt-1">
          {STEPS.map((s) => {
            const active = s.id === step;
            const done = s.id < step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (s.id <= step) {
                    setErrors([]);
                    setStep(s.id);
                  }
                }}
                className={`rounded-xl px-2.5 py-2 text-left border transition-colors ${
                  active
                    ? 'bg-[#171E18] border-[#B6F23A]/45 text-[#F5F7F2]'
                    : done
                    ? 'bg-[#0C100D] border-[#B6F23A]/20 text-[#B6F23A]'
                    : 'bg-[#0C100D] border-transparent text-[#6F796F] cursor-default'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-mono">
                  {done ? <Check className="h-3 w-3 text-[#B6F23A]" /> : <span>{s.code}.</span>}
                  <span className="font-sans font-semibold truncate">{s.title}</span>
                </div>
              </button>
            );
          })}
        </div>
      </SurfaceCard>

      {/* Validation Errors */}
      {errors.length > 0 && (
        <div className="rounded-2xl border border-red-500/35 bg-red-500/10 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            Please fix the following before continuing:
          </div>
          <ul className="list-disc pl-6 text-xs text-red-200/90 space-y-0.5">
            {errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* STEP A — BASIC INFORMATION */}
      {step === 0 && (
        <SurfaceCard className="p-6 sm:p-7 space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[rgba(182,242,58,0.1)] pb-4">
            <div className="flex items-center gap-2.5">
              <User className="h-4 w-4 text-[#B6F23A]" />
              <div>
                <h2 className="text-base font-bold text-[#F5F7F2]">Step A — Basic Information</h2>
                <p className="text-xs text-[#A0A89D]">
                  Used to calculate realistic energy estimates and unit-matched tracking
                </p>
              </div>
            </div>
            <SegmentedControl
              ariaLabel="Preferred measurement units"
              value={draft.units}
              onChange={handleUnitChange}
              options={[
                { value: 'metric', label: 'Metric (kg / cm)' },
                { value: 'imperial', label: 'Imperial (lb / ft)' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className="text-xs text-[#A0A89D]">Full Name *</span>
              <input
                type="text"
                value={draft.fullName}
                onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
                placeholder="Enter your full name"
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3.5 py-2.5 text-sm text-[#F5F7F2] focus:border-[#B6F23A]/55 focus:outline-none"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-xs text-[#A0A89D]">Country *</span>
              <input
                type="text"
                value={draft.country}
                onChange={(e) => setDraft({ ...draft, country: e.target.value })}
                placeholder="e.g., United States, India, United Kingdom"
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3.5 py-2.5 text-sm text-[#F5F7F2] focus:border-[#B6F23A]/55 focus:outline-none"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-xs text-[#A0A89D]">Age *</span>
              <input
                type="number"
                min={13}
                max={100}
                value={draft.age}
                onChange={(e) => setDraft({ ...draft, age: e.target.value })}
                placeholder="e.g., 26"
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3.5 py-2.5 font-mono text-sm text-[#F5F7F2] focus:border-[#B6F23A]/55 focus:outline-none"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-xs text-[#A0A89D]">Gender (Optional)</span>
              <select
                value={draft.gender}
                onChange={(e) => setDraft({ ...draft, gender: e.target.value })}
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3.5 py-2.5 text-sm text-[#F5F7F2] focus:border-[#B6F23A]/55 focus:outline-none"
              >
                <option value="">Prefer not to specify</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Non-binary">Non-binary</option>
              </select>
            </label>

            {draft.units === 'metric' ? (
              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Height (cm) *</span>
                <input
                  type="number"
                  min={100}
                  max={250}
                  value={draft.heightCm}
                  onChange={(e) => setDraft({ ...draft, heightCm: e.target.value })}
                  placeholder="e.g., 176"
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3.5 py-2.5 font-mono text-sm text-[#F5F7F2] focus:border-[#B6F23A]/55 focus:outline-none"
                />
              </label>
            ) : (
              <div className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Height (ft / in) *</span>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    min={3}
                    max={8}
                    value={draft.heightFt}
                    onChange={(e) => setDraft({ ...draft, heightFt: e.target.value })}
                    placeholder="ft"
                    className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3.5 py-2.5 font-mono text-sm text-[#F5F7F2]"
                  />
                  <input
                    type="number"
                    min={0}
                    max={11}
                    value={draft.heightIn}
                    onChange={(e) => setDraft({ ...draft, heightIn: e.target.value })}
                    placeholder="in"
                    className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3.5 py-2.5 font-mono text-sm text-[#F5F7F2]"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">
                  Current Weight ({draft.units === 'imperial' ? 'lb' : 'kg'}) *
                </span>
                <input
                  type="number"
                  step="0.1"
                  value={draft.currentWeight}
                  onChange={(e) => setDraft({ ...draft, currentWeight: e.target.value })}
                  placeholder={draft.units === 'imperial' ? '165' : '75'}
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3.5 py-2.5 font-mono text-sm text-[#F5F7F2] focus:border-[#B6F23A]/55 focus:outline-none"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">
                  Target Weight ({draft.units === 'imperial' ? 'lb' : 'kg'}) *
                </span>
                <input
                  type="number"
                  step="0.1"
                  value={draft.targetWeight}
                  onChange={(e) => setDraft({ ...draft, targetWeight: e.target.value })}
                  placeholder={draft.units === 'imperial' ? '155' : '70'}
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3.5 py-2.5 font-mono text-sm text-[#F5F7F2] focus:border-[#B6F23A]/55 focus:outline-none"
                />
              </label>
            </div>
          </div>

          {Number(draft.age) > 0 && Number(draft.age) < 18 && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
              <p className="leading-relaxed">
                <span className="font-semibold">Youth Safety Mode Active:</span> For users under 18,
                FitMind AI will focus on safe movement habits, sleep, and balanced nutrition without
                restrictive calorie targets or weight-loss prescriptions.
              </p>
            </div>
          )}
        </SurfaceCard>
      )}

      {/* STEP B — FITNESS BACKGROUND */}
      {step === 1 && (
        <SurfaceCard className="p-6 sm:p-7 space-y-6">
          <div className="flex items-center gap-2.5 border-b border-[rgba(182,242,58,0.1)] pb-4">
            <Activity className="h-4 w-4 text-[#B6F23A]" />
            <div>
              <h2 className="text-base font-bold text-[#F5F7F2]">Step B — Fitness Background & Equipment</h2>
              <p className="text-xs text-[#A0A89D]">
                Your workout plan will strictly use only the equipment you select
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <span className="text-xs font-semibold text-[#F5F7F2]">Fitness Experience</span>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {EXPERIENCE_OPTIONS.map((opt) => {
                const selected = draft.experienceLevel === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDraft({ ...draft, experienceLevel: opt.value })}
                    className={`rounded-2xl border p-4 text-left transition-all ${
                      selected
                        ? 'bg-[#171E18] border-[#B6F23A]/55'
                        : 'bg-[#0C100D] border-[rgba(182,242,58,0.12)] hover:border-[rgba(182,242,58,0.28)]'
                    }`}
                  >
                    <p className={`text-sm font-bold ${selected ? 'text-[#B6F23A]' : 'text-[#F5F7F2]'}`}>
                      {opt.value}
                    </p>
                    <p className="mt-1 text-xs text-[#A0A89D] leading-snug">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <span className="text-xs font-semibold text-[#F5F7F2]">Current Daily Activity Level</span>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {ACTIVITY_OPTIONS.map((opt) => {
                const selected = draft.activityLevel === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDraft({ ...draft, activityLevel: opt.value })}
                    className={`rounded-xl border p-3.5 text-left transition-all ${
                      selected
                        ? 'bg-[#171E18] border-[#B6F23A]/55'
                        : 'bg-[#0C100D] border-[rgba(182,242,58,0.12)] hover:border-[rgba(182,242,58,0.25)]'
                    }`}
                  >
                    <p className={`text-xs font-bold ${selected ? 'text-[#B6F23A]' : 'text-[#F5F7F2]'}`}>
                      {opt.value}
                    </p>
                    <p className="mt-1 text-[11px] text-[#A0A89D]">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <span className="text-xs font-semibold text-[#F5F7F2]">Gym & Training Access</span>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {GYM_ACCESS_OPTIONS.map((opt) => {
                const selected = draft.gymAccess === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      const autoEquip =
                        opt.value === 'Home workout'
                          ? ['Bodyweight only', 'Dumbbells']
                          : ['Full gym equipment'];
                      setDraft({
                        ...draft,
                        gymAccess: opt.value,
                        availableEquipment: autoEquip,
                      });
                    }}
                    className={`rounded-2xl border p-4 text-left transition-all ${
                      selected
                        ? 'bg-[#171E18] border-[#B6F23A]/55'
                        : 'bg-[#0C100D] border-[rgba(182,242,58,0.12)] hover:border-[rgba(182,242,58,0.28)]'
                    }`}
                  >
                    <p className={`text-sm font-bold ${selected ? 'text-[#B6F23A]' : 'text-[#F5F7F2]'}`}>
                      {opt.value}
                    </p>
                    <p className="mt-1 text-xs text-[#A0A89D]">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <span className="text-xs font-semibold text-[#F5F7F2]">Available Equipment</span>
            <div className="flex flex-wrap gap-2">
              {EQUIPMENT_PRESETS.map((eq) => {
                const active = draft.availableEquipment.includes(eq);
                return (
                  <button
                    key={eq}
                    type="button"
                    onClick={() => toggleEquipment(eq)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-[#B6F23A] border-[#B6F23A] text-[#080A08]'
                        : 'bg-[#0C100D] border-[rgba(182,242,58,0.14)] text-[#A0A89D] hover:text-[#F5F7F2]'
                    }`}
                  >
                    {eq}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={draft.customEquipment}
              onChange={(e) => setDraft({ ...draft, customEquipment: e.target.value })}
              placeholder="Optional custom equipment (comma-separated, e.g., Kettlebells, Dip Station)"
              className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3.5 py-2 text-xs text-[#F5F7F2] placeholder:text-[#6F796F]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-2 border-t border-[rgba(182,242,58,0.1)]">
            <div className="space-y-2">
              <span className="text-xs font-semibold text-[#F5F7F2]">Workout Days per Week</span>
              <div className="grid grid-cols-5 gap-2">
                {[2, 3, 4, 5, 6].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDraft({ ...draft, weeklySessionTarget: d })}
                    className={`rounded-xl py-2.5 font-mono text-xs font-bold border transition-colors ${
                      draft.weeklySessionTarget === d
                        ? 'bg-[#B6F23A] border-[#B6F23A] text-[#080A08]'
                        : 'bg-[#0C100D] border-[rgba(182,242,58,0.14)] text-[#A0A89D] hover:text-[#F5F7F2]'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-semibold text-[#F5F7F2]">Session Duration</span>
              <div className="grid grid-cols-4 gap-2">
                {[30, 45, 60, 90].map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => setDraft({ ...draft, sessionDurationMin: min })}
                    className={`rounded-xl py-2.5 font-mono text-xs font-bold border transition-colors ${
                      draft.sessionDurationMin === min
                        ? 'bg-[#B6F23A] border-[#B6F23A] text-[#080A08]'
                        : 'bg-[#0C100D] border-[rgba(182,242,58,0.14)] text-[#A0A89D] hover:text-[#F5F7F2]'
                    }`}
                  >
                    {min}m
                  </button>
                ))}
              </div>
            </div>
          </div>
        </SurfaceCard>
      )}

      {/* STEP C — FITNESS GOAL SELECTION */}
      {step === 2 && (
        <SurfaceCard className="p-6 sm:p-7 space-y-6">
          <div className="flex items-center gap-2.5 border-b border-[rgba(182,242,58,0.1)] pb-4">
            <Target className="h-4 w-4 text-[#B6F23A]" />
            <div>
              <h2 className="text-base font-bold text-[#F5F7F2]">Step C — Select Your Fitness Goal</h2>
              <p className="text-xs text-[#A0A89D]">
                Every module — dashboard, training split, nutrition targets, and habits — adapts to this goal
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {GOAL_CARDS.map((card) => {
              const selected = draft.primaryGoal === card.goal;
              return (
                <button
                  key={card.goal}
                  type="button"
                  onClick={() => setDraft({ ...draft, primaryGoal: card.goal })}
                  className={`rounded-2xl border p-5 text-left flex flex-col justify-between gap-4 transition-all ${
                    selected
                      ? 'bg-[#171E18] border-[#B6F23A] lime-glow-surface'
                      : 'bg-[#0C100D] border-[rgba(182,242,58,0.12)] hover:border-[rgba(182,242,58,0.3)]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                          selected
                            ? 'bg-[#B6F23A] border-[#B6F23A] text-[#080A08]'
                            : 'bg-[#121713] border-[rgba(182,242,58,0.16)] text-[#B6F23A]'
                        }`}
                      >
                        {card.icon}
                      </span>
                      {selected && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B6F23A]">
                          <Check className="h-3.5 w-3.5" /> Selected
                        </span>
                      )}
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-[#F5F7F2]">{card.title}</h3>
                      <p className="mt-1.5 text-xs text-[#A0A89D] leading-relaxed">
                        {card.description}
                      </p>
                    </div>
                  </div>
                  <p className="pt-3 border-t border-[rgba(182,242,58,0.1)] text-[11px] font-medium text-[#8FBF31]">
                    {card.emphasis}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-4 border-t border-[rgba(182,242,58,0.1)]">
            <div className="space-y-2">
              <span className="text-xs font-semibold text-[#F5F7F2]">
                Target Pace Preference (Optional)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['Conservative', 'Steady', 'Ambitious', 'Flexible'] as TargetPace[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setDraft({ ...draft, targetPace: p })}
                    className={`rounded-xl py-2 text-xs font-semibold border transition-colors ${
                      draft.targetPace === p
                        ? 'bg-[#171E18] border-[#B6F23A]/50 text-[#B6F23A]'
                        : 'bg-[#0C100D] border-[rgba(182,242,58,0.12)] text-[#A0A89D]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-[#6F796F]">
                Individual progress varies naturally based on consistency, sleep, and biology; no outcome is guaranteed.
              </p>
            </div>

            <label className="space-y-2">
              <span className="text-xs font-semibold text-[#F5F7F2]">
                Optional Target Check-In Date
              </span>
              <input
                type="date"
                value={draft.targetDate}
                onChange={(e) => setDraft({ ...draft, targetDate: e.target.value })}
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3.5 py-2.5 font-mono text-xs text-[#F5F7F2]"
              />
            </label>
          </div>
        </SurfaceCard>
      )}

      {/* STEP D — NUTRITION PREFERENCES */}
      {step === 3 && (
        <SurfaceCard className="p-6 sm:p-7 space-y-6">
          <div className="flex items-center gap-2.5 border-b border-[rgba(182,242,58,0.1)] pb-4">
            <Salad className="h-4 w-4 text-[#B6F23A]" />
            <div>
              <h2 className="text-base font-bold text-[#F5F7F2]">Step D — Nutrition Preferences</h2>
              <p className="text-xs text-[#A0A89D]">
                Meal suggestions and searchable catalog recommendations automatically respect your diet & allergies
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <span className="text-xs font-semibold text-[#F5F7F2]">Dietary Preference *</span>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {DIETARY_OPTIONS.map((diet) => {
                const active = draft.dietaryPreference === diet;
                return (
                  <button
                    key={diet}
                    type="button"
                    onClick={() => setDraft({ ...draft, dietaryPreference: diet })}
                    className={`rounded-xl py-2.5 px-3 text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-[#B6F23A] border-[#B6F23A] text-[#080A08]'
                        : 'bg-[#0C100D] border-[rgba(182,242,58,0.14)] text-[#A0A89D] hover:text-[#F5F7F2]'
                    }`}
                  >
                    {diet}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <span className="text-xs font-semibold text-[#F5F7F2]">Food Allergies</span>
            <div className="flex flex-wrap gap-2">
              {COMMON_ALLERGIES.map((allergy) => {
                const active = draft.allergies.includes(allergy);
                return (
                  <button
                    key={allergy}
                    type="button"
                    onClick={() => toggleAllergy(allergy)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-red-500/15 border-red-400/50 text-red-200'
                        : 'bg-[#0C100D] border-[rgba(182,242,58,0.12)] text-[#A0A89D] hover:text-[#F5F7F2]'
                    }`}
                  >
                    {allergy}
                  </button>
                );
              })}
            </div>

            {draft.allergies.filter((a) => !COMMON_ALLERGIES.includes(a)).length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {draft.allergies
                  .filter((a) => !COMMON_ALLERGIES.includes(a))
                  .map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-500/15 border border-red-400/40 px-2.5 py-1 text-xs text-red-200"
                    >
                      {tag}
                      <button
                        type="button"
                        onClick={() => toggleAllergy(tag)}
                        aria-label={`Remove ${tag}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
              </div>
            )}

            <div className="flex items-center gap-2 max-w-sm">
              <input
                type="text"
                value={customAllergy}
                onChange={(e) => setCustomAllergy(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomAllergy();
                  }
                }}
                placeholder="Add another allergy..."
                className="flex-1 rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
              />
              <button
                type="button"
                onClick={addCustomAllergy}
                className="inline-flex items-center gap-1 rounded-xl border border-[rgba(182,242,58,0.2)] bg-[#171E18] px-3 py-2 text-xs font-semibold text-[#B6F23A]"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <span className="text-xs font-semibold text-[#F5F7F2]">Meals per Day</span>
              <div className="grid grid-cols-5 gap-2">
                {[2, 3, 4, 5, 6].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDraft({ ...draft, mealsPerDay: m })}
                    className={`rounded-xl py-2 font-mono text-xs font-bold border ${
                      draft.mealsPerDay === m
                        ? 'bg-[#B6F23A] border-[#B6F23A] text-[#080A08]'
                        : 'bg-[#0C100D] border-[rgba(182,242,58,0.14)] text-[#A0A89D]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <label className="space-y-2">
              <span className="text-xs font-semibold text-[#F5F7F2]">
                Nutrition Budget Preference (Optional)
              </span>
              <select
                value={draft.nutritionBudget}
                onChange={(e) =>
                  setDraft({ ...draft, nutritionBudget: e.target.value as NutritionBudget })
                }
                className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-3.5 py-2.5 text-xs text-[#F5F7F2]"
              >
                <option value="">No preference</option>
                <option value="Budget-friendly">Budget-friendly</option>
                <option value="Balanced">Balanced</option>
                <option value="Premium">Premium</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs text-[#A0A89D]">Food Restrictions (Optional)</span>
              <input
                type="text"
                value={draft.foodRestrictions}
                onChange={(e) => setDraft({ ...draft, foodRestrictions: e.target.value })}
                placeholder="e.g., Lactose-free, Halal, Low-sodium"
                className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3.5 py-2 text-xs text-[#F5F7F2]"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-xs text-[#A0A89D]">Preferred Foods (Optional)</span>
              <input
                type="text"
                value={draft.preferredFoods}
                onChange={(e) => setDraft({ ...draft, preferredFoods: e.target.value })}
                placeholder="e.g., Oats, Greek yogurt, paneer, chicken, berries"
                className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3.5 py-2 text-xs text-[#F5F7F2]"
              />
            </label>

            <label className="space-y-1.5 sm:col-span-2">
              <span className="text-xs text-[#A0A89D]">Foods to Avoid (Optional)</span>
              <input
                type="text"
                value={draft.foodsToAvoid}
                onChange={(e) => setDraft({ ...draft, foodsToAvoid: e.target.value })}
                placeholder="e.g., Mushrooms, tofu, artificial sweeteners"
                className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3.5 py-2 text-xs text-[#F5F7F2]"
              />
            </label>
          </div>
        </SurfaceCard>
      )}

      {/* STEP E — FINAL REVIEW & PERSONALIZED TARGET SUMMARY */}
      {step === 4 && (
        <div className="space-y-5">
          {/* Personalized Targets Preview */}
          <SurfaceCard accent className="p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#B6F23A]">
                  Personalized Configuration Summary (Estimated)
                </p>
                <h2 className="text-xl font-bold text-[#F5F7F2] mt-0.5">
                  {draft.primaryGoal || 'General Fitness'} Blueprint for {draft.fullName}
                </h2>
              </div>
              <Sparkles className="h-5 w-5 text-[#B6F23A] shrink-0" />
            </div>

            {previewTargets.isUnder18 ? (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2 text-xs text-amber-100">
                <p className="font-bold text-amber-300 flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4" />
                  Age-Appropriate Guidance (Under 18)
                </p>
                <p className="leading-relaxed">{previewTargets.guidanceNote}</p>
                <div className="grid grid-cols-3 gap-3 pt-2 font-mono">
                  <div className="rounded-lg bg-[#0C100D] p-2.5">
                    <p className="text-[10px] font-sans text-[#A0A89D]">Suggested Split</p>
                    <p className="text-xs font-bold text-[#B6F23A] mt-0.5">
                      {previewTargets.recommendedSplit}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#0C100D] p-2.5">
                    <p className="text-[10px] font-sans text-[#A0A89D]">Hydration Goal</p>
                    <p className="text-xs font-bold text-[#F5F7F2] mt-0.5">
                      {(previewTargets.recommendedWaterMl / 1000).toFixed(1)} L / day
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#0C100D] p-2.5">
                    <p className="text-[10px] font-sans text-[#A0A89D]">Sleep Target</p>
                    <p className="text-xs font-bold text-[#F5F7F2] mt-0.5">
                      {previewTargets.recommendedSleepHours} hrs
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono">
                  <div className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.12)] p-3.5">
                    <p className="text-[11px] font-sans text-[#A0A89D]">Est. Daily Calories</p>
                    <p className="mt-1 text-lg font-bold text-[#B6F23A] tabular-nums">
                      {previewTargets.dailyCalorieTarget?.toLocaleString() ?? '—'} kcal
                    </p>
                    <p className="text-[10px] font-sans text-[#6F796F]">
                      Range {previewTargets.calorieRangeMin}–{previewTargets.calorieRangeMax}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.12)] p-3.5">
                    <p className="text-[11px] font-sans text-[#A0A89D]">Est. Daily Protein</p>
                    <p className="mt-1 text-lg font-bold text-[#F5F7F2] tabular-nums">
                      {previewTargets.dailyProteinTargetG ?? '—'} g
                    </p>
                    <p className="text-[10px] font-sans text-[#6F796F]">
                      C {previewTargets.dailyCarbTargetG}g · F {previewTargets.dailyFatTargetG}g
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.12)] p-3.5">
                    <p className="text-[11px] font-sans text-[#A0A89D]">Est. BMR / TDEE</p>
                    <p className="mt-1 text-lg font-bold text-[#F5F7F2] tabular-nums">
                      {previewTargets.bmrEstimate} / {previewTargets.tdeeEstimate}
                    </p>
                    <p className="text-[10px] font-sans text-[#6F796F]">Mifflin-St Jeor est.</p>
                  </div>
                  <div className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.12)] p-3.5">
                    <p className="text-[11px] font-sans text-[#A0A89D]">BMI (Informational)</p>
                    <p className="mt-1 text-lg font-bold text-[#F5F7F2] tabular-nums">
                      {previewTargets.bmi ?? '—'}
                    </p>
                    <p className="text-[10px] font-sans text-[#6F796F] truncate">
                      {previewTargets.recommendedSplit} · {draft.weeklySessionTarget}d/wk
                    </p>
                  </div>
                </div>

                <p className="text-xs text-[#A0A89D] leading-relaxed">
                  {previewTargets.guidanceNote}{' '}
                  <span className="text-[#6F796F]">
                    All BMR, TDEE, BMI, and calorie values are general informational estimates — not
                    medical measurements or standalone health assessments.
                  </span>
                </p>
              </>
            )}
          </SurfaceCard>

          {/* Editable Section Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <SurfaceCard className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#F5F7F2]">A. Basic Profile</h3>
                <button
                  type="button"
                  onClick={() => setStep(0)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#B6F23A] hover:underline"
                >
                  <Edit3 className="h-3 w-3" /> Edit
                </button>
              </div>
              <div className="space-y-1.5 text-xs text-[#A0A89D]">
                <p>Name: <span className="text-[#F5F7F2]">{draft.fullName}</span></p>
                <p>Age & Country: <span className="text-[#F5F7F2]">{draft.age} yrs · {draft.country}</span></p>
                <p>
                  Height:{' '}
                  <span className="font-mono text-[#F5F7F2]">
                    {draft.units === 'imperial'
                      ? `${draft.heightFt}'${draft.heightIn}"`
                      : `${draft.heightCm} cm`}
                  </span>
                </p>
                <p>
                  Weight:{' '}
                  <span className="font-mono text-[#B6F23A]">
                    {draft.currentWeight} → {draft.targetWeight}{' '}
                    {draft.units === 'imperial' ? 'lb' : 'kg'}
                  </span>
                </p>
              </div>
            </SurfaceCard>

            <SurfaceCard className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#F5F7F2]">B. Fitness Background</h3>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#B6F23A] hover:underline"
                >
                  <Edit3 className="h-3 w-3" /> Edit
                </button>
              </div>
              <div className="space-y-1.5 text-xs text-[#A0A89D]">
                <p>Experience: <span className="text-[#F5F7F2]">{draft.experienceLevel}</span></p>
                <p>Activity: <span className="text-[#F5F7F2]">{draft.activityLevel}</span></p>
                <p>
                  Schedule:{' '}
                  <span className="font-mono text-[#F5F7F2]">
                    {draft.weeklySessionTarget} days/wk · {draft.sessionDurationMin} min
                  </span>
                </p>
                <p>
                  Access & Gear:{' '}
                  <span className="text-[#F5F7F2]">
                    {draft.gymAccess} ({draft.availableEquipment.join(', ')})
                  </span>
                </p>
              </div>
            </SurfaceCard>

            <SurfaceCard className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#F5F7F2]">C. Fitness Goal</h3>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#B6F23A] hover:underline"
                >
                  <Edit3 className="h-3 w-3" /> Edit
                </button>
              </div>
              <div className="space-y-1.5 text-xs text-[#A0A89D]">
                <p>Primary Goal: <span className="text-[#B6F23A] font-semibold">{draft.primaryGoal}</span></p>
                <p>Preferred Pace: <span className="text-[#F5F7F2]">{draft.targetPace}</span></p>
                <p>Target Check-In Date: <span className="font-mono text-[#F5F7F2]">{draft.targetDate}</span></p>
              </div>
            </SurfaceCard>

            <SurfaceCard className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#F5F7F2]">D. Nutrition Preferences</h3>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#B6F23A] hover:underline"
                >
                  <Edit3 className="h-3 w-3" /> Edit
                </button>
              </div>
              <div className="space-y-1.5 text-xs text-[#A0A89D]">
                <p>Diet: <span className="text-[#F5F7F2]">{draft.dietaryPreference} · {draft.mealsPerDay} meals/day</span></p>
                <p>Allergies: <span className="text-[#F5F7F2]">{draft.allergies.join(', ') || 'None'}</span></p>
                <p>Foods to Avoid: <span className="text-[#F5F7F2]">{draft.foodsToAvoid || 'None specified'}</span></p>
              </div>
            </SurfaceCard>
          </div>
        </div>
      )}

      {/* Footer Navigation Buttons */}
      <div className="flex items-center justify-between gap-4 pt-2">
        <button
          type="button"
          onClick={step === 0 ? () => navigate('/dashboard') : handleBack}
          className="inline-flex items-center gap-2 rounded-xl border border-[rgba(182,242,58,0.18)] bg-[#121713] px-5 py-3 text-xs font-semibold text-[#F5F7F2] hover:bg-[#171E18]"
        >
          <ArrowLeft className="h-4 w-4" />
          {step === 0 ? 'Back to Dashboard' : 'Back'}
        </button>

        {step < 4 ? (
          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center gap-2 rounded-xl bg-[#B6F23A] px-6 py-3 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] lime-glow-btn"
          >
            Continue
            <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleCompletePlan}
            disabled={completing}
            className="inline-flex items-center gap-2 rounded-xl bg-[#B6F23A] px-6 py-3 text-sm font-semibold text-[#080A08] hover:bg-[#c5f85a] lime-glow-btn disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            {completing ? 'Generating Plan...' : 'Create My Personalized Fitness Plan'}
          </button>
        )}
      </div>
    </div>
  );
};
