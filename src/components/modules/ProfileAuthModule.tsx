import React, { useEffect, useState } from 'react';
import {
  LogOut,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { useFitMind } from '../../context/FitMindContext';
import {
  ActivityLevel,
  DietaryPreference,
  ExperienceLevel,
  FitnessGoal,
  GymAccess,
  UnitSystem,
  UserProfile,
} from '../../types/fitness';
import {
  DemoNotice,
  ModuleHeader,
  RadialRing,
  SegmentedControl,
  SmartImage,
  SurfaceCard,
} from '../ui/Primitives';

const EQUIPMENT_CHOICES = [
  'Full gym equipment',
  'Dumbbells',
  'Barbell',
  'Resistance bands',
  'Pull-Up Bar',
  'Cables',
  'Bench',
  'Machine',
  'Bodyweight only',
];

const FITNESS_GOALS: FitnessGoal[] = [
  'Bulk / Muscle Gain',
  'Cut / Fat Loss',
  'Body Recomposition',
  'Strength',
  'Endurance',
  'General Fitness',
];

const ACTIVITY_LEVELS: ActivityLevel[] = [
  'Sedentary',
  'Lightly active',
  'Moderately active',
  'Very active',
  'Extremely active',
];

const DIETARY_PREFERENCES: DietaryPreference[] = [
  'Non-vegetarian',
  'Vegetarian',
  'Eggetarian',
  'Vegan',
  'Other',
];

const GYM_ACCESS_OPTIONS: GymAccess[] = ['Commercial gym', 'Home workout', 'Both'];

export const ProfileAuthModule: React.FC = () => {
  const {
    onboardingCompleted,
    profile,
    targets,
    updateProfile,
    profileCompletionPct,
    formatWeight,
    formatHeight,
    reopenOnboardingWizard,
    signOutUser,
  } = useFitMind();

  const [draft, setDraft] = useState<UserProfile>(profile);
  const [newAllergy, setNewAllergy] = useState('');
  const [saving, setSaving] = useState(false);

  // Keep form synced whenever Firestore profile reloads or onboarding completes
  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile(draft);
    } finally {
      setSaving(false);
    }
  };

  const handleAddAllergy = () => {
    const trimmed = newAllergy.trim();
    if (!trimmed) return;
    if (!draft.allergies.includes(trimmed)) {
      setDraft({ ...draft, allergies: [...draft.allergies, trimmed] });
    }
    setNewAllergy('');
  };

  const handleRemoveAllergy = (tag: string) => {
    setDraft({ ...draft, allergies: draft.allergies.filter((a) => a !== tag) });
  };

  const toggleEquipment = (item: string) => {
    const exists = draft.availableEquipment.includes(item);
    const next = exists
      ? draft.availableEquipment.filter((e) => e !== item)
      : [...draft.availableEquipment, item];
    setDraft({
      ...draft,
      availableEquipment: next.length > 0 ? next : ['Bodyweight only'],
    });
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        meta="Module 01 · Personalized Profile, Targets & Account"
        title="My Profile & Fitness Configuration"
        subtitle="Update your body stats, fitness goal, equipment, or dietary preferences anytime — FitMind AI recalculates your targets and workout split while preserving all historical logs."
        action={
          <>
            <button
              type="button"
              onClick={reopenOnboardingWizard}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23A] px-3.5 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] lime-glow-btn whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {onboardingCompleted ? 'Re-run Onboarding Wizard' : 'Complete Onboarding Wizard'}
            </button>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[rgba(182,242,58,0.18)] bg-[#171E18] px-3.5 py-2 text-xs font-semibold text-[#F5F7F2] hover:border-red-400/40 hover:text-red-300 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Athlete Summary & Calculated Targets */}
        <div className="xl:col-span-4 space-y-5">
          <SurfaceCard accent className="p-6 space-y-5">
            <div className="flex items-center gap-4">
              <SmartImage
                src={profile.avatarUrl}
                alt={profile.fullName}
                fallbackTitle={profile.firstName || 'A'}
                className="h-14 w-14 rounded-2xl object-cover border border-[rgba(182,242,58,0.2)] shrink-0"
              />
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-[#F5F7F2] truncate">{profile.fullName}</h2>
                <p className="text-xs font-medium text-[#B6F23A]">{profile.roleLabel}</p>
                <p className="text-xs text-[#A0A89D] truncate">{profile.email}</p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.1)] p-4">
              <RadialRing
                size={74}
                strokeWidth={6}
                valuePct={profileCompletionPct}
                centerLabel={`${profileCompletionPct}%`}
              />
              <div>
                <p className="text-xs font-bold text-[#F5F7F2]">
                  {onboardingCompleted ? 'Profile Active' : 'Setup Pending'}
                </p>
                <p className="text-xs text-[#A0A89D] mt-0.5 leading-snug">
                  {onboardingCompleted
                    ? 'All nine modules are unlocked and personalized to your stats.'
                    : 'Finish the onboarding wizard to unlock all 9 FitMind modules.'}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[rgba(182,242,58,0.1)] text-xs">
              <div className="flex justify-between">
                <span className="text-[#A0A89D]">Height / Age</span>
                <span className="font-mono text-[#F5F7F2] tabular-nums">
                  {formatHeight(profile.heightCm)} · {profile.age || '—'} yrs
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A0A89D]">Weight Trajectory</span>
                <span className="font-mono text-[#B6F23A] tabular-nums">
                  {formatWeight(profile.currentWeightKg)} → {formatWeight(profile.targetWeightKg)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A0A89D]">Goal & Split</span>
                <span className="text-[#F5F7F2] font-medium text-right">
                  {profile.primaryGoal} ({targets.recommendedSplit})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A0A89D]">Training Access</span>
                <span className="text-[#F5F7F2] font-medium">{profile.gymAccess}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A0A89D]">Diet & Units</span>
                <span className="text-[#F5F7F2] font-medium">
                  {profile.dietaryPreference} · {profile.units === 'metric' ? 'kg / cm' : 'lb / ft'}
                </span>
              </div>
            </div>
          </SurfaceCard>

          {/* Calculated Fitness Estimates Card */}
          <SurfaceCard className="p-5 space-y-3.5">
            <h3 className="text-sm font-bold text-[#F5F7F2]">Calculated Fitness Estimates</h3>

            {targets.isUnder18 ? (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3.5 space-y-1.5 text-xs text-amber-200">
                <p className="inline-flex items-center gap-1.5 font-semibold text-amber-100">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
                  Youth-Safe Mode (Under 18)
                </p>
                <p className="leading-relaxed text-amber-200/90">{targets.guidanceNote}</p>
              </div>
            ) : (
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#A0A89D]">BMI (Informational)</span>
                  <span className="font-mono text-[#F5F7F2] tabular-nums">
                    {targets.bmi ?? '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#A0A89D]">Estimated BMR / TDEE</span>
                  <span className="font-mono text-[#F5F7F2] tabular-nums">
                    {targets.bmrEstimate?.toLocaleString() ?? '—'} /{' '}
                    {targets.tdeeEstimate?.toLocaleString() ?? '—'} kcal
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#A0A89D]">Daily Calorie Range</span>
                  <span className="font-mono text-[#B6F23A] tabular-nums">
                    {targets.calorieRangeMin?.toLocaleString() ?? '—'}–
                    {targets.calorieRangeMax?.toLocaleString() ?? '—'} kcal
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#A0A89D]">Macro Estimates (P/C/F)</span>
                  <span className="font-mono text-[#F5F7F2] tabular-nums">
                    {targets.dailyProteinTargetG ?? '—'}g / {targets.dailyCarbTargetG ?? '—'}g /{' '}
                    {targets.dailyFatTargetG ?? '—'}g
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#A0A89D]">Hydration / Steps / Sleep</span>
                  <span className="font-mono text-[#F5F7F2] tabular-nums">
                    {(targets.recommendedWaterMl / 1000).toFixed(1)}L ·{' '}
                    {targets.recommendedSteps.toLocaleString()} · {targets.recommendedSleepHours}h
                  </span>
                </div>
              </div>
            )}

            <p className="text-[11px] text-[#6F796F] leading-relaxed pt-2 border-t border-[rgba(182,242,58,0.1)]">
              All calculations are general informational estimates, not medical diagnostics. Editing
              your profile recalculates targets while keeping your workout, weight, and food history
              intact.
            </p>
          </SurfaceCard>
        </div>

        {/* Comprehensive Editable Profile Form */}
        <SurfaceCard className="p-6 xl:col-span-8">
          <form onSubmit={handleSave} className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[rgba(182,242,58,0.1)]">
              <div>
                <h2 className="text-base font-bold text-[#F5F7F2]">
                  Personal, Training & Nutrition Profile
                </h2>
                <p className="text-xs text-[#A0A89D]">
                  Changes sync immediately to Cloud Firestore and update all unlocked modules
                </p>
              </div>
              <SegmentedControl
                ariaLabel="Units preference"
                value={draft.units}
                onChange={(u: UnitSystem) => setDraft({ ...draft, units: u })}
                options={[
                  { value: 'metric', label: 'Metric (kg / cm)' },
                  { value: 'imperial', label: 'Imperial (lb / ft)' },
                ]}
              />
            </div>

            {/* Personal Info */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">First Name</span>
                <input
                  type="text"
                  required
                  value={draft.firstName}
                  onChange={(e) => setDraft({ ...draft, firstName: e.target.value })}
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Last Name</span>
                <input
                  type="text"
                  value={draft.lastName}
                  onChange={(e) => setDraft({ ...draft, lastName: e.target.value })}
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Country</span>
                <input
                  type="text"
                  value={draft.country}
                  onChange={(e) => setDraft({ ...draft, country: e.target.value })}
                  placeholder="e.g., United States, India"
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Age</span>
                <input
                  type="number"
                  min={13}
                  max={100}
                  value={draft.age}
                  onChange={(e) => setDraft({ ...draft, age: Number(e.target.value) || 25 })}
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 font-mono text-xs text-[#F5F7F2]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Gender (Optional)</span>
                <input
                  type="text"
                  value={draft.gender ?? ''}
                  onChange={(e) => setDraft({ ...draft, gender: e.target.value })}
                  placeholder="Optional"
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Height (cm)</span>
                <input
                  type="number"
                  min={120}
                  max={240}
                  value={draft.heightCm}
                  onChange={(e) => setDraft({ ...draft, heightCm: Number(e.target.value) || 175 })}
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 font-mono text-xs text-[#F5F7F2]"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Current Weight (kg)</span>
                <input
                  type="number"
                  step="0.1"
                  value={draft.currentWeightKg}
                  onChange={(e) =>
                    setDraft({ ...draft, currentWeightKg: Number(e.target.value) || 70 })
                  }
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 font-mono text-xs text-[#F5F7F2]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Target Weight (kg)</span>
                <input
                  type="number"
                  step="0.1"
                  value={draft.targetWeightKg}
                  onChange={(e) =>
                    setDraft({ ...draft, targetWeightKg: Number(e.target.value) || 70 })
                  }
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 font-mono text-xs text-[#F5F7F2]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Workouts / Week & Duration</span>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Workouts per week"
                    value={draft.weeklySessionTarget}
                    onChange={(e) =>
                      setDraft({ ...draft, weeklySessionTarget: Number(e.target.value) })
                    }
                    className="rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-2.5 py-2 font-mono text-xs text-[#F5F7F2]"
                  >
                    {[2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} days
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Session duration"
                    value={draft.sessionDurationMin}
                    onChange={(e) =>
                      setDraft({ ...draft, sessionDurationMin: Number(e.target.value) })
                    }
                    className="rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-2.5 py-2 font-mono text-xs text-[#F5F7F2]"
                  >
                    {[30, 45, 60, 90].map((m) => (
                      <option key={m} value={m}>
                        {m} min
                      </option>
                    ))}
                  </select>
                </div>
              </label>
            </div>

            {/* Fitness & Dietary Preferences */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 pt-4 border-t border-[rgba(182,242,58,0.1)]">
              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Fitness Experience</span>
                <select
                  value={draft.experienceLevel}
                  onChange={(e) =>
                    setDraft({ ...draft, experienceLevel: e.target.value as ExperienceLevel })
                  }
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Activity Level</span>
                <select
                  value={draft.activityLevel}
                  onChange={(e) =>
                    setDraft({ ...draft, activityLevel: e.target.value as ActivityLevel })
                  }
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
                >
                  {ACTIVITY_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Primary Fitness Goal</span>
                <select
                  value={draft.primaryGoal}
                  onChange={(e) =>
                    setDraft({ ...draft, primaryGoal: e.target.value as FitnessGoal })
                  }
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
                >
                  {FITNESS_GOALS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Gym Access</span>
                <select
                  value={draft.gymAccess}
                  onChange={(e) =>
                    setDraft({ ...draft, gymAccess: e.target.value as GymAccess })
                  }
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
                >
                  {GYM_ACCESS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Available Equipment */}
            <div className="space-y-2 pt-3 border-t border-[rgba(182,242,58,0.1)]">
              <span className="text-xs text-[#A0A89D]">Available Training Equipment</span>
              <div className="flex flex-wrap gap-1.5">
                {EQUIPMENT_CHOICES.map((eq) => {
                  const active = draft.availableEquipment.includes(eq);
                  return (
                    <button
                      key={eq}
                      type="button"
                      onClick={() => toggleEquipment(eq)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-[#171E18] border-[#B6F23A]/45 text-[#B6F23A]'
                          : 'bg-[#0C100D] border-[rgba(182,242,58,0.1)] text-[#6F796F] hover:text-[#F5F7F2]'
                      }`}
                    >
                      {eq}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Nutrition Settings */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 pt-3 border-t border-[rgba(182,242,58,0.1)]">
              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Dietary Preference</span>
                <select
                  value={draft.dietaryPreference}
                  onChange={(e) =>
                    setDraft({ ...draft, dietaryPreference: e.target.value as DietaryPreference })
                  }
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
                >
                  {DIETARY_PREFERENCES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Meals Per Day</span>
                <select
                  value={draft.mealsPerDay}
                  onChange={(e) => setDraft({ ...draft, mealsPerDay: Number(e.target.value) })}
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 font-mono text-xs text-[#F5F7F2]"
                >
                  {[2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} meals / day
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Foods to Avoid (comma-separated)</span>
                <input
                  type="text"
                  value={draft.foodsToAvoid.join(', ')}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      foodsToAvoid: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="e.g., Mushrooms, Tofu"
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] px-3 py-2 text-xs text-[#F5F7F2]"
                />
              </label>
            </div>

            {/* Allergies & Food Restrictions */}
            <div className="space-y-2.5 pt-3 border-t border-[rgba(182,242,58,0.1)]">
              <span className="text-xs text-[#A0A89D]">Food Allergies & Restrictions</span>
              <div className="flex flex-wrap items-center gap-2">
                {draft.allergies.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#171E18] border border-[rgba(182,242,58,0.2)] px-2.5 py-1 text-xs text-[#F5F7F2]"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => handleRemoveAllergy(tag)}
                      aria-label={`Remove ${tag}`}
                      className="text-[#6F796F] hover:text-red-400"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}

                <div className="inline-flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newAllergy}
                    onChange={(e) => setNewAllergy(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddAllergy();
                      }
                    }}
                    placeholder="Add allergy (e.g., Dairy, Peanuts)"
                    className="rounded-lg border border-[rgba(182,242,58,0.16)] bg-[#0C100D] px-2.5 py-1 text-xs text-[#F5F7F2] w-48"
                  />
                  <button
                    type="button"
                    onClick={handleAddAllergy}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#171E18] border border-[rgba(182,242,58,0.2)] px-2.5 py-1 text-xs font-semibold text-[#B6F23A]"
                  >
                    <Plus className="h-3 w-3" /> Add
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-3 flex items-center justify-end gap-3 border-t border-[rgba(182,242,58,0.1)]">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-[#B6F23A] px-5 py-2.5 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] lime-glow-btn disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Saving & Recalculating...' : 'Save Profile & Recalculate'}
              </button>
            </div>
          </form>
        </SurfaceCard>
      </div>

      <DemoNotice text="Your profile is isolated to your Firebase account in Cloud Firestore. Saving updates recalculates personalized targets and workout splits without erasing your logged history." />
    </div>
  );
};
