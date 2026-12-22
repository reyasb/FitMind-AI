import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, LogOut, MailCheck, RefreshCw } from 'lucide-react';
import {
  FitMindProvider,
  LOCKED_ROUTES_BEFORE_ONBOARDING,
  ROUTE_TO_MODULE,
  useFitMind,
} from './context/FitMindContext';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { BrandLogo } from './components/ui/BrandLogo';
import { SurfaceCard } from './components/ui/Primitives';
import { LandingPage } from './components/landing/LandingPage';
import { AuthPages } from './components/auth/AuthPages';
import { AppShell } from './components/layout/AppShell';
import { OnboardingWizard } from './components/onboarding/OnboardingWizard';
import { DashboardModule } from './components/modules/DashboardModule';
import { WorkoutPlannerModule } from './components/modules/WorkoutPlannerModule';
import { NutritionPlannerModule } from './components/modules/NutritionPlannerModule';
import { AiAssistantModule } from './components/modules/AiAssistantModule';
import { BodyTransformationModule } from './components/modules/BodyTransformationModule';
import { WorkoutTrackerModule } from './components/modules/WorkoutTrackerModule';
import { HealthHabitsModule } from './components/modules/HealthHabitsModule';
import { AiAnalyticsModule } from './components/modules/AiAnalyticsModule';
import { ProfileAuthModule } from './components/modules/ProfileAuthModule';

const EmailVerificationGate: React.FC = () => {
  const { authUser, resendVerification, refreshEmailVerification, signOutUser } = useFitMind();
  const [busy, setBusy] = useState<'refresh' | 'resend' | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRefresh = async () => {
    setBusy('refresh');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const ok = await refreshEmailVerification();
      if (!ok) {
        setStatusMsg('Still awaiting verification. Click the link in your inbox, then refresh again.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not refresh verification status.');
    } finally {
      setBusy(null);
    }
  };

  const handleResend = async () => {
    setBusy('resend');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await resendVerification();
      setStatusMsg(`Verification link re-sent to ${authUser?.email ?? 'your email'}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to resend verification email right now.'
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#080A08] text-[#F5F7F2] flex flex-col items-center justify-center px-6 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <BrandLogo />
        </div>
        <SurfaceCard accent className="p-7 space-y-5">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#B6F23A]/12 border border-[#B6F23A]/30 text-[#B6F23A]">
            <MailCheck className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-[#F5F7F2]">Verify your email address</h1>
            <p className="text-xs text-[#A0A89D] leading-relaxed">
              We sent a verification link to{' '}
              <span className="font-semibold text-[#F5F7F2]">{authUser?.email}</span>. To protect
              your private fitness records in Cloud Firestore, please verify your email before
              entering your workspace.
            </p>
          </div>

          {statusMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-[#B6F23A]/30 bg-[#B6F23A]/10 px-3.5 py-2.5 text-xs text-[#B6F23A]">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{statusMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              {errorMsg}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={busy !== null}
              onClick={handleRefresh}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#B6F23A] px-4 py-2.5 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] transition-colors lime-glow-btn disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy === 'refresh' ? 'animate-spin' : ''}`} />
              {busy === 'refresh' ? 'Checking status...' : "I've Verified — Continue to Dashboard"}
            </button>

            <button
              type="button"
              disabled={busy !== null}
              onClick={handleResend}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[rgba(182,242,58,0.2)] bg-[#171E18] px-4 py-2.5 text-xs font-medium text-[#F5F7F2] hover:border-[#B6F23A]/45 transition-colors disabled:opacity-60"
            >
              {busy === 'resend' ? 'Sending...' : 'Resend Verification Email'}
            </button>

            <button
              type="button"
              onClick={() => void signOutUser()}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-[#A0A89D] hover:text-[#F5F7F2] transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out and use another account
            </button>
          </div>
        </SurfaceCard>
      </div>
    </div>
  );
};

const CloudSyncErrorView: React.FC = () => {
  const { cloudError, retryCloudSync, signOutUser } = useFitMind();
  const [retrying, setRetrying] = useState(false);

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await retryCloudSync();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#080A08] text-[#F5F7F2] flex flex-col items-center justify-center px-6 py-10">
      <SurfaceCard accent className="w-full max-w-md p-7 space-y-5">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-500/15 border border-red-500/30 text-red-400">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold text-[#F5F7F2]">Could not load your cloud workspace</h1>
          <p className="text-xs text-[#A0A89D] leading-relaxed">{cloudError}</p>
        </div>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            disabled={retrying}
            onClick={handleRetry}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#B6F23A] px-4 py-2.5 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
            {retrying ? 'Retrying...' : 'Retry Connection'}
          </button>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#171E18] px-4 py-2.5 text-xs font-medium text-[#A0A89D] hover:text-[#F5F7F2]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </SurfaceCard>
    </div>
  );
};

const AppRouterView: React.FC = () => {
  const {
    route,
    authReady,
    authUser,
    emailVerified,
    cloudLoading,
    cloudError,
    onboardingCompleted,
  } = useFitMind();

  if (route === '/') {
    return <LandingPage />;
  }

  if (route === '/login') {
    return <AuthPages mode="login" />;
  }

  if (route === '/signup') {
    return <AuthPages mode="signup" />;
  }

  if (route === '/forgot-password') {
    return <AuthPages mode="forgot-password" />;
  }

  // Wait for Firebase Auth & user cloud workspace hydration
  if (!authReady || (authUser && emailVerified && cloudLoading)) {
    return (
      <div className="min-h-screen bg-[#080A08] text-[#F5F7F2] flex flex-col items-center justify-center gap-4 p-6">
        <div className="h-10 w-10 rounded-full border-2 border-[#B6F23A]/25 border-t-[#B6F23A] animate-spin" />
        <p className="text-xs font-medium text-[#A0A89D]">
          Syncing your personal FitMind AI workspace...
        </p>
      </div>
    );
  }

  // Unauthenticated access to app routes falls back to Login screen
  if (!authUser) {
    return <AuthPages mode="login" />;
  }

  // Require verified email before Firestore reads/writes (Google Sign-In is verified automatically)
  if (!emailVerified) {
    return <EmailVerificationGate />;
  }

  // Surface failed Firestore requests with a clean retry state
  if (cloudError) {
    return <CloudSyncErrorView />;
  }

  // Onboarding wizard route (always accessible to authenticated verified users)
  if (route === '/onboarding') {
    return (
      <AppShell activeModule="profile" isOnboardingView>
        <OnboardingWizard />
      </AppShell>
    );
  }

  // Strict route guard: block locked modules before onboarding completion
  if (!onboardingCompleted && LOCKED_ROUTES_BEFORE_ONBOARDING.includes(route)) {
    return (
      <AppShell activeModule="dashboard">
        <DashboardModule />
      </AppShell>
    );
  }

  const activeModule = ROUTE_TO_MODULE[route] ?? 'dashboard';

  return (
    <AppShell activeModule={activeModule}>
      {activeModule === 'dashboard' && <DashboardModule />}
      {activeModule === 'workout-planner' && <WorkoutPlannerModule />}
      {activeModule === 'nutrition-planner' && <NutritionPlannerModule />}
      {activeModule === 'ai-assistant' && <AiAssistantModule />}
      {activeModule === 'body-transformation' && <BodyTransformationModule />}
      {activeModule === 'workout-tracker' && <WorkoutTrackerModule />}
      {activeModule === 'health-habits' && <HealthHabitsModule />}
      {activeModule === 'ai-analytics' && <AiAnalyticsModule />}
      {activeModule === 'profile' && <ProfileAuthModule />}
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <FitMindProvider>
        <AppRouterView />
      </FitMindProvider>
    </ErrorBoundary>
  );
}
