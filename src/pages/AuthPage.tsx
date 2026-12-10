import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { SetupBanner } from '../components/SetupBanner';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';
import { authSchema } from '../lib/validation';

export function AuthPage() {
  const { user, signInWithEmail, signUpWithEmail, signInWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectPath = searchParams.get('redirect') || '/';

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      navigate(redirectPath, { replace: true });
    }
  }, [user, navigate, redirectPath]);

  if (!isSupabaseConfigured) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <SetupBanner />
      </main>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const parsed = authSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Invalid email or password');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const res = await signInWithEmail(parsed.data.email, parsed.data.password);
        if (res.error) {
          setErrorMsg(res.error);
        } else {
          navigate(redirectPath, { replace: true });
        }
      } else {
        const res = await signUpWithEmail(parsed.data.email, parsed.data.password);
        if (res.error) {
          setErrorMsg(res.error);
        } else if (res.needsConfirmation) {
          setInfoMsg('Account created. Check your email to confirm before signing in.');
        } else {
          navigate(redirectPath, { replace: true });
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    const target = `${window.location.origin}${redirectPath}`;
    const res = await signInWithGoogle(target);
    if (res.error) {
      setErrorMsg(res.error);
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-md mx-auto px-4 sm:px-6 py-12">
      <div className="apple-card rounded-3xl bg-white p-6 sm:p-8 space-y-6">
        <div className="border-b border-black/[0.06] pb-4">
          <h1 className="font-display text-2xl sm:text-3xl tracking-tight text-[#1D1D1F]">
            {mode === 'signin' ? 'Sign In' : 'Create Account'}
          </h1>
          <p className="text-xs text-[#6E6E73] mt-1">
            Save, edit, and share your T20 fantasy squads.
          </p>
        </div>

        <div className="apple-segmented grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`py-2 text-xs font-semibold transition-colors ${
              mode === 'signin'
                ? 'apple-segment-active'
                : 'text-[#6E6E73] hover:text-[#1D1D1F]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`py-2 text-xs font-semibold transition-colors ${
              mode === 'signup'
                ? 'apple-segment-active'
                : 'text-[#6E6E73] hover:text-[#1D1D1F]'
            }`}
          >
            Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-[#6E6E73] mb-1.5">
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="apple-input w-full px-3.5 py-2.5 text-sm"
              required
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-[#6E6E73] mb-1.5">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="apple-input w-full px-3.5 py-2.5 text-sm"
              required
            />
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-[#FEECEE] border border-[#FF3B30]/20 p-3 text-xs font-medium text-[#B42318]">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="rounded-xl bg-[#E8F8EE] border border-[#28A745]/20 p-3 text-xs font-medium text-[#157347]">
              {infoMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="apple-btn-primary w-full py-3 text-sm"
          >
            {submitting
              ? 'Processing'
              : mode === 'signin'
              ? 'Sign In with Email'
              : 'Create Account'}
          </button>
        </form>

        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-black/[0.08]" />
          <span className="text-[11px] font-medium text-[#86868B]">or</span>
          <div className="h-px flex-1 bg-black/[0.08]" />
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={submitting}
          className="apple-btn-white w-full py-3 text-xs"
        >
          Continue with Google
        </button>
      </div>
    </main>
  );
}
