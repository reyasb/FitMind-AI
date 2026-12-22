import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useFitMind } from '../../context/FitMindContext';
import { BrandLogo } from '../ui/BrandLogo';
import { SurfaceCard } from '../ui/Primitives';

interface AuthPagesProps {
  mode: 'login' | 'signup' | 'forgot-password';
}

export const AuthPages: React.FC<AuthPagesProps> = ({ mode }) => {
  const {
    authUser,
    navigate,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
  } = useFitMind();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const validateEmail = (val: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());

  const mapFirebaseAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return 'Sign-in popup was closed before finishing.';
    }
    if (code === 'auth/popup-blocked') {
      return 'Popup blocked by browser. Please allow popups for this site and try again.';
    }
    if (code === 'auth/unauthorized-domain') {
      return 'This domain is not yet authorized in Firebase Console (Authentication → Settings → Authorized domains). Add this domain and try again.';
    }
    if (code === 'auth/account-exists-with-different-credential') {
      return 'An account already exists with the same email using a different sign-in method. Try signing in with your original provider.';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'This sign-in provider is not yet enabled in Firebase Console (Authentication → Sign-in method). Enable Email/Password or Google sign-in and try again.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Invalid email or password. Please check your credentials or reset your password.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Please sign in instead.';
    }
    if (code === 'auth/invalid-email') {
      return 'That email address format looks invalid. Please double-check and try again.';
    }
    if (code === 'auth/weak-password') {
      return 'Password should be at least 8 characters long.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Too many attempts. Please wait a moment before trying again.';
    }
    if (code === 'auth/network-request-failed') {
      return 'Network error while contacting Firebase Authentication. Check your connection and retry.';
    }
    return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  };

  const handleGoogleAuth = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!validateEmail(email)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'forgot-password') {
        await sendPasswordReset(email);
        setSuccessMsg(`Password reset link sent to ${email.trim()}. Check your inbox.`);
        return;
      }

      if (password.length < 8) {
        setErrorMsg('Password must be at least 8 characters long.');
        return;
      }

      if (mode === 'signup') {
        if (!fullName.trim()) {
          setErrorMsg('Please enter your full name.');
          return;
        }
        if (password !== confirmPassword) {
          setErrorMsg('Passwords do not match.');
          return;
        }
        await signUpWithEmail(fullName, email, password);
        return;
      }

      await signInWithEmail(email, password);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#080A08] text-[#F5F7F2] flex flex-col justify-between px-6 py-8">
      <div className="mx-auto w-full max-w-5xl flex items-center justify-between">
        <BrandLogo onClick={() => navigate('/')} />
        <div className="flex items-center gap-4">
          {authUser && (
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="text-xs font-semibold text-[#B6F23A] hover:underline"
            >
              Go to Dashboard →
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A0A89D] hover:text-[#F5F7F2] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </button>
        </div>
      </div>

      <div className="mx-auto w-full max-w-md my-10 space-y-5">
        <SurfaceCard accent className="p-7 space-y-6">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#B6F23A]">
              {mode === 'login'
                ? 'Personal Athlete Access'
                : mode === 'signup'
                ? 'Step 1 · Create Your Account'
                : 'Account Recovery'}
            </p>
            <h1 className="text-2xl font-bold text-[#F5F7F2]">
              {mode === 'login'
                ? 'Sign in to FitMind AI'
                : mode === 'signup'
                ? 'Start your personalized plan'
                : 'Reset your password'}
            </h1>
            <p className="text-xs text-[#A0A89D] leading-relaxed">
              {mode === 'login'
                ? 'Sign in to access your private training plan, nutrition logs, body history, and personalized targets.'
                : mode === 'signup'
                ? 'Create your personal FitMind AI account. Next, complete your 5-step fitness profile to unlock all 9 modules.'
                : 'Enter the email address linked to your account to request a password reset email.'}
            </p>
          </div>

          {/* Primary Configured Firebase Auth Flow: Google Sign-In */}
          {mode !== 'forgot-password' && (
            <div className="space-y-4">
              <button
                type="button"
                disabled={submitting}
                onClick={handleGoogleAuth}
                className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#B6F23A] px-5 py-3 text-sm font-semibold text-[#080A08] hover:bg-[#c5f85a] transition-colors lime-glow-btn disabled:opacity-60"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1H12v2.92h5.35c-.24 1.48-1.66 4.35-5.35 4.35-3.22 0-5.85-2.66-5.85-5.95s2.63-5.95 5.85-5.95c1.84 0 3.07.78 3.77 1.45l2.57-2.48C16.7 3.92 14.56 3 12 3 7.03 3 3 7.03 3 12s4.03 9 9 9c5.19 0 8.63-3.65 8.63-8.79 0-.59-.07-1.04-.28-1.11z"
                  />
                </svg>
                {submitting
                  ? 'Connecting...'
                  : mode === 'signup'
                  ? 'Sign Up with Google'
                  : 'Continue with Google'}
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[rgba(182,242,58,0.12)]" />
                <span className="mx-3 shrink-0 text-[11px] text-[#6F796F]">or with email</span>
                <div className="flex-grow border-t border-[rgba(182,242,58,0.12)]" />
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {mode === 'signup' && (
              <label className="block space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Full Name</span>
                <div className="relative">
                  <User className="h-4 w-4 text-[#6F796F] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] pl-10 pr-4 py-2.5 text-sm text-[#F5F7F2] focus:border-[#B6F23A]/55 focus:outline-none"
                  />
                </div>
              </label>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs text-[#A0A89D]">Email Address</span>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#6F796F] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] pl-10 pr-4 py-2.5 text-sm text-[#F5F7F2] focus:border-[#B6F23A]/55 focus:outline-none"
                />
              </div>
            </label>

            {mode !== 'forgot-password' && (
              <label className="block space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#A0A89D]">Password</span>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setSuccessMsg(null);
                        navigate('/forgot-password');
                      }}
                      className="text-xs font-medium text-[#B6F23A] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="h-4 w-4 text-[#6F796F] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] pl-10 pr-10 py-2.5 text-sm text-[#F5F7F2] focus:border-[#B6F23A]/55 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6F796F] hover:text-[#F5F7F2]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>
            )}

            {mode === 'signup' && (
              <label className="block space-y-1.5">
                <span className="text-xs text-[#A0A89D]">Confirm Password</span>
                <div className="relative">
                  <Lock className="h-4 w-4 text-[#6F796F] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#0C100D] pl-10 pr-4 py-2.5 text-sm text-[#F5F7F2] focus:border-[#B6F23A]/55 focus:outline-none"
                  />
                </div>
              </label>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300 leading-relaxed">
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-[#B6F23A]/35 bg-[#B6F23A]/10 px-3.5 py-2.5 text-xs text-[#B6F23A]">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[rgba(182,242,58,0.22)] bg-[#171E18] px-5 py-2.5 text-xs font-semibold text-[#F5F7F2] hover:border-[#B6F23A]/50 transition-colors disabled:opacity-60"
            >
              {mode === 'login'
                ? 'Sign In with Email'
                : mode === 'signup'
                ? 'Create Account with Email'
                : 'Send Password Reset Email'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>

          <div className="pt-4 border-t border-[rgba(182,242,58,0.1)] text-center text-xs text-[#A0A89D]">
            {mode === 'login' ? (
              <>
                New to FitMind AI?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setSuccessMsg(null);
                    navigate('/signup');
                  }}
                  className="font-semibold text-[#B6F23A] hover:underline"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setSuccessMsg(null);
                    navigate('/login');
                  }}
                  className="font-semibold text-[#B6F23A] hover:underline"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </SurfaceCard>

        <div className="flex items-start gap-2.5 rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.12)] px-4 py-3 text-xs text-[#A0A89D]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#B6F23A] mt-0.5" />
          <p className="leading-relaxed">
            Secured by Firebase Authentication & per-user Firestore isolation. Your fitness profile,
            workouts, nutrition logs, and body history belong strictly to your signed-in account.
          </p>
        </div>
      </div>

      <p className="text-center text-xs text-[#6F796F]">
        © {new Date().getFullYear()} FITMIND AI · Train Smarter. Eat Better. Evolve Stronger.
      </p>
    </div>
  );
};
