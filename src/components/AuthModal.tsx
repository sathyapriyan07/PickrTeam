import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authSchema } from '../lib/validation';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  subtitle?: string;
}

export function AuthModal({ open, onClose, onSuccess, subtitle }: AuthModalProps) {
  const { signInWithEmail, signUpWithEmail, signInWithGoogle } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const parsed = authSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Invalid credentials');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const res = await signInWithEmail(parsed.data.email, parsed.data.password);
        if (res.error) {
          setErrorMsg(res.error);
        } else {
          onSuccess?.();
          onClose();
        }
      } else {
        const res = await signUpWithEmail(parsed.data.email, parsed.data.password);
        if (res.error) {
          setErrorMsg(res.error);
        } else if (res.needsConfirmation) {
          setInfoMsg('Check your email to confirm your account, then sign in.');
        } else {
          onSuccess?.();
          onClose();
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    const res = await signInWithGoogle(window.location.href);
    if (res.error) {
      setErrorMsg(res.error);
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="apple-sheet w-full max-w-md p-6">
        <div className="flex items-start justify-between gap-4 border-b border-black/[0.08] pb-4">
          <div>
            <h2 id="auth-modal-title" className="font-display text-xl text-[#1D1D1F]">
              {mode === 'signin' ? 'Sign In' : 'Create Account'}
            </h2>
            {subtitle && (
              <p className="mt-1 text-xs text-[#6E6E73]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#6E6E73] hover:text-[#1D1D1F] flex items-center justify-center transition-colors shrink-0"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 apple-segmented grid grid-cols-2 gap-1">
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

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[#6E6E73] mb-1.5">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="captain@t20draft.com"
              className="apple-input w-full px-3.5 py-2.5 text-sm"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6E6E73] mb-1.5">Password</label>
            <input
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
              ? 'Please wait'
              : mode === 'signin'
              ? 'Sign In with Email'
              : 'Create Account'}
          </button>
        </form>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-black/[0.08]" />
          <span className="text-[11px] font-medium text-[#86868B]">or</span>
          <div className="h-px flex-1 bg-black/[0.08]" />
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={submitting}
          className="apple-btn-white w-full py-2.5 text-xs flex items-center justify-center gap-2"
        >
          <span>Continue with Google</span>
        </button>
      </div>
    </div>
  );
}
