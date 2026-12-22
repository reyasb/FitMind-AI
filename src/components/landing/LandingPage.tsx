import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Bot,
  Dumbbell,
  HeartPulse,
  LayoutDashboard,
  Menu,
  Salad,
  Scale,
  Timer,
  X,
} from 'lucide-react';
import { useFitMind } from '../../context/FitMindContext';
import { ModuleId } from '../../types/fitness';
import { BrandLogo } from '../ui/BrandLogo';
import { SurfaceCard } from '../ui/Primitives';
import { HeroAthleteVisual } from './HeroAthleteVisual';

const FEATURES: Array<{
  title: string;
  description: string;
  detail: string;
  moduleId: ModuleId;
  icon: React.ReactNode;
}> = [
  {
    title: 'AI Fitness Dashboard',
    description:
      'See your current workout schedule, daily calorie and protein progress, body weight check-ins, and habit status in one summary view.',
    detail: 'Daily targets · Cross-module overview',
    moduleId: 'dashboard',
    icon: <LayoutDashboard className="h-5 w-5" />,
  },
  {
    title: 'Personalized Workout Planner',
    description:
      'Generate and customize weekly training splits based on your goal, experience level, training days, and available gym or home equipment.',
    detail: 'Editable weekly split · Direct tracker launch',
    moduleId: 'workout-planner',
    icon: <Dumbbell className="h-5 w-5" />,
  },
  {
    title: 'Nutrition & Calorie Tracking',
    description:
      'Log meals with natural-language Indian and general food search, calculate daily calories and macros, and save your own custom recipes.',
    detail: 'Meal logging · Personal recipe library',
    moduleId: 'nutrition-planner',
    icon: <Salad className="h-5 w-5" />,
  },
  {
    title: 'AI Fitness Assistant',
    description:
      'Ask workout, nutrition, and progress questions grounded in a curated fitness knowledge base and your saved profile and activity logs.',
    detail: 'Source-backed answers · Conversation history',
    moduleId: 'ai-assistant',
    icon: <Bot className="h-5 w-5" />,
  },
  {
    title: 'Body Transformation Tracker',
    description:
      'Record body weight entries, six-site body measurements, and private locally stored progress photos to review changes over time.',
    detail: 'Weight & measurements · Local photo check-ins',
    moduleId: 'body-transformation',
    icon: <Scale className="h-5 w-5" />,
  },
  {
    title: 'Workout Tracking',
    description:
      'Track sets, reps, weight, and rest timers during each session. Completed workouts are saved to your history and reflected across the app.',
    detail: 'Set & load logging · Session history',
    moduleId: 'workout-tracker',
    icon: <Timer className="h-5 w-5" />,
  },
  {
    title: 'Health & Habit Tracking',
    description:
      'Log daily water intake, sleep duration, step counts, and personal habits alongside your training and meal records.',
    detail: 'Hydration, sleep & steps · Daily habits',
    moduleId: 'health-habits',
    icon: <HeartPulse className="h-5 w-5" />,
  },
  {
    title: 'Fitness Analytics',
    description:
      'Review charts and summaries of your logged workouts, calorie intake, weight entries, and habit completion across 7, 30, and 90-day ranges.',
    detail: 'Trend charts · Time-range filters',
    moduleId: 'ai-analytics',
    icon: <BarChart3 className="h-5 w-5" />,
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Set Up Your Profile',
    description:
      'Enter your body metrics, training experience, available equipment, dietary preferences, and fitness goal during onboarding.',
    outcome: 'Used to personalize workout plans, daily nutrition targets, and assistant context.',
  },
  {
    step: '02',
    title: 'Log Workouts, Meals & Daily Habits',
    description:
      'Follow or edit your weekly workout plan, track sets during sessions, log daily foods or custom recipes, and record water, sleep, and steps.',
    outcome: 'All records stay organized inside your personal account.',
  },
  {
    step: '03',
    title: 'Track Progress & Ask Questions',
    description:
      'Check your dashboard, body measurements, and analytics views over time, or use the AI Fitness Assistant for guidance based on your saved data.',
    outcome: 'Review your own recorded history in one place.',
  },
];

const WORKSPACE_HIGHLIGHTS = [
  {
    label: 'Account Sync',
    title: 'Per-User Data Storage',
    description: 'Profiles, plans, nutrition logs, workouts, measurements, and habits are stored per account.',
  },
  {
    label: 'Nutrition Tools',
    title: 'Food & Recipe Tracking',
    description: 'Search everyday Indian and general foods, log natural-language meals, and save custom recipes.',
  },
  {
    label: 'Training Flow',
    title: 'Plan to Live Tracking',
    description: 'Start any planned workout directly in the Workout Tracker with sets, reps, weight, and rest timers.',
  },
  {
    label: 'AI Guidance',
    title: 'Profile-Aware Assistant',
    description: 'Combines curated fitness references with your logged workouts, meals, and goals.',
  },
];

export const LandingPage: React.FC = () => {
  const { authUser, navigate, navigateToModule } = useFitMind();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const primaryEntryRoute = authUser ? '/dashboard' : '/signup';

  return (
    <div className="min-h-screen bg-[#080A08] text-[#F5F7F2] overflow-x-clip">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[rgba(182,242,58,0.12)] bg-[#080A08]/88 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <BrandLogo onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} />

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A0A89D]"
          >
            <a href="#features" className="hover:text-[#F5F7F2] transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[#F5F7F2] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="hover:text-[#F5F7F2] transition-colors whitespace-nowrap shrink-0"
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="hover:text-[#F5F7F2] transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate(primaryEntryRoute)}
              className="hidden sm:inline-flex items-center gap-2 rounded-xl bg-[#B6F23A] px-5 py-2.5 text-sm font-semibold text-[#080A08] transition-all duration-200 hover:bg-[#c5f85a] lime-glow-btn whitespace-nowrap shrink-0"
            >
              {authUser ? 'Open Dashboard' : 'Get Started'}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#121713] text-[#F5F7F2]"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[rgba(182,242,58,0.12)] bg-[#0C100D] px-6 py-4 space-y-2.5">
            <a href="#features" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm text-[#A0A89D] hover:text-[#F5F7F2]">
              Features
            </a>
            <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm text-[#A0A89D] hover:text-[#F5F7F2]">
              How It Works
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                navigate('/login');
              }}
              className="block w-full text-left py-2 text-sm text-[#A0A89D] hover:text-[#F5F7F2]"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                navigate(primaryEntryRoute);
              }}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[#B6F23A] px-5 py-3 text-sm font-semibold text-[#080A08]"
            >
              {authUser ? 'Open Dashboard' : 'Get Started'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden hero-radial-glow">
        <div className="mx-auto max-w-7xl px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6 space-y-7 relative z-10">
              <p className="text-sm font-medium text-[#B6F23A] tracking-wide">
                Personal Fitness & Nutrition Platform
              </p>

              <h1
                className="font-bold tracking-tight text-[#F5F7F2] leading-[1.06]"
                style={{ fontSize: 'clamp(2.4rem, 4.2vw, 3.9rem)' }}
              >
                Workouts, Nutrition &amp; Habits.{' '}
                <span className="text-[#B6F23A] italic block mt-1">All in One Workspace.</span>
              </h1>

              <p className="text-base text-[#A0A89D] leading-relaxed max-w-xl">
                FitMind AI brings workout planning, meal and calorie logging, body measurement
                tracking, daily habits, and personalized AI guidance together in a single account.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => navigate(primaryEntryRoute)}
                  className="inline-flex items-center gap-2.5 rounded-xl bg-[#B6F23A] px-6 py-3.5 text-sm font-semibold text-[#080A08] transition-all duration-200 hover:bg-[#c5f85a] lime-glow-btn whitespace-nowrap shrink-0"
                >
                  {authUser ? 'Open Dashboard' : 'Get Started'}
                  <ArrowRight className="h-4 w-4" />
                </button>

                <a
                  href="#features"
                  className="inline-flex items-center gap-2 rounded-xl border border-[rgba(182,242,58,0.2)] bg-[#121713] px-6 py-3.5 text-sm font-semibold text-[#F5F7F2] transition-colors duration-200 hover:border-[#B6F23A]/45 hover:bg-[#171E18] whitespace-nowrap shrink-0"
                >
                  Explore Features
                </a>
              </div>

              <div className="pt-5 space-y-1.5 border-t border-[rgba(182,242,58,0.12)] max-w-xl">
                <h2 className="text-base font-semibold text-[#F5F7F2]">
                  Your Fitness Journey, Organized in One Place
                </h2>
                <p className="text-sm text-[#A0A89D] leading-relaxed">
                  Plan workouts, track nutrition, monitor body transformation, build healthy habits
                  and get personalized fitness guidance with FitMind AI.
                </p>
              </div>
            </div>

            {/* Hero Fitness Visual */}
            <HeroAthleteVisual />
          </div>
        </div>
      </section>

      {/* Feature Showcase */}
      <section id="features" className="mx-auto max-w-7xl px-6 py-20 lg:py-24">
        <div className="max-w-2xl space-y-3 mb-12">
          <p className="text-sm font-medium text-[#B6F23A]">Platform Capabilities</p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#F5F7F2]">
            Everything built into{' '}
            <span className="italic text-[#B6F23A]">FitMind AI</span>.
          </h2>
          <p className="text-base text-[#A0A89D]">
            Your workouts, meals, body measurements, and daily habits share one connected profile.
            Select any capability below to open that section of the app.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => (
            <SurfaceCard
              key={feature.title}
              onClick={() => navigateToModule(feature.moduleId)}
              className="group p-6 flex flex-col justify-between gap-6 hover:bg-[#171E18]"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#171E18] text-[#B6F23A] border border-[rgba(182,242,58,0.18)]">
                    {feature.icon}
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#6F796F] transition-transform duration-200 group-hover:translate-x-1 group-hover:text-[#B6F23A]" />
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-[#F5F7F2]">{feature.title}</h3>
                  <p className="mt-2 text-sm text-[#A0A89D] leading-relaxed">
                    {feature.description}
                  </p>
                </div>
              </div>

              <p className="pt-4 border-t border-[rgba(182,242,58,0.1)] text-xs font-medium text-[#8FBF31]">
                {feature.detail}
              </p>
            </SurfaceCard>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section
        id="how-it-works"
        className="border-y border-[rgba(182,242,58,0.12)] bg-[#0C100D] py-20 lg:py-24"
      >
        <div className="mx-auto max-w-7xl px-6">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 items-center">
            <div className="lg:col-span-7 space-y-8">
              <div className="space-y-2.5">
                <p className="text-sm font-medium text-[#B6F23A]">How It Works</p>
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#F5F7F2]">
                  Simple setup, connected daily tracking.
                </h2>
              </div>

              <div className="divide-y divide-[rgba(182,242,58,0.1)]">
                {HOW_IT_WORKS.map((item) => (
                  <div key={item.step} className="py-6 first:pt-0 last:pb-0 flex gap-5">
                    <span className="font-mono text-sm font-semibold text-[#B6F23A] tabular-nums pt-0.5">
                      {item.step}.
                    </span>
                    <div className="space-y-1.5">
                      <h3 className="text-lg font-semibold text-[#F5F7F2]">{item.title}</h3>
                      <p className="text-sm text-[#A0A89D] leading-relaxed">{item.description}</p>
                      <p className="text-xs font-medium text-[#F5F7F2]/80 pt-1">{item.outcome}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5">
              <SurfaceCard accent className="p-6 space-y-5">
                <div className="border-b border-[rgba(182,242,58,0.12)] pb-4">
                  <p className="text-xs font-medium text-[#B6F23A]">Workspace Overview</p>
                  <p className="text-base font-bold text-[#F5F7F2] mt-0.5">
                    What You Can Do After Signing In
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {WORKSPACE_HIGHLIGHTS.map((item) => (
                    <div
                      key={item.title}
                      className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.1)] p-3.5 space-y-1"
                    >
                      <p className="text-[11px] font-medium text-[#B6F23A]">{item.label}</p>
                      <p className="text-sm font-semibold text-[#F5F7F2]">{item.title}</p>
                      <p className="text-xs text-[#A0A89D] leading-relaxed">{item.description}</p>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => navigate(primaryEntryRoute)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#B6F23A] px-5 py-3 text-sm font-semibold text-[#080A08] hover:bg-[#c5f85a] transition-colors lime-glow-btn"
                >
                  {authUser ? 'Open Your Dashboard' : 'Create Your Account'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </SurfaceCard>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[rgba(182,242,58,0.12)] bg-[#080A08]">
        <div className="mx-auto max-w-7xl px-6 py-12">
          <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
            <div className="space-y-2">
              <BrandLogo />
              <p className="text-sm text-[#A0A89D]">
                Personal workout, nutrition, and habit tracking platform.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-sm text-[#A0A89D]">
              <a href="#features" className="hover:text-[#F5F7F2] transition-colors">
                Features
              </a>
              <a href="#how-it-works" className="hover:text-[#F5F7F2] transition-colors">
                How It Works
              </a>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="hover:text-[#F5F7F2] transition-colors"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => navigate(primaryEntryRoute)}
                className="text-[#B6F23A] hover:text-[#c5f85a] font-medium transition-colors"
              >
                {authUser ? 'Open Workspace' : 'Create Account'}
              </button>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-[rgba(182,242,58,0.08)] flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-[#6F796F]">
            <p>© {new Date().getFullYear()} FITMIND AI. All rights reserved.</p>
            <p>
              Secured with Firebase Authentication and per-user Cloud Firestore storage.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};
