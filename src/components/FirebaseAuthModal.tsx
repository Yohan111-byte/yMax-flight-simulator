import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Cloud,
  CloudCheck,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Plane,
  RefreshCw,
  ShieldCheck,
  TrainFront,
  Trophy,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import {
  signInWithEmail,
  signInWithGoogle,
  signOutFirebase,
  signUpWithEmail,
} from '../firebase';

interface FirebaseAuthModalProps {
  open: boolean;
  initialMenu?: 'login' | 'signup';
  onClose: () => void;
  user: User | null;
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  cloudError: string | null;
  level: number;
  xp: number;
  rank: string;
  money: number;
  ownedAircraftCount: number;
  maglevLevel?: number;
  maglevXp?: number;
  maglevTrainsCount?: number;
  requiredNotice?: string | null;
  onForceSync: () => Promise<void>;
}

function formatAuthError(err: unknown, mode: 'login' | 'signup'): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (
    raw.includes('auth/invalid-credential') ||
    raw.includes('auth/wrong-password') ||
    raw.includes('auth/user-not-found') ||
    raw.includes('auth/invalid-login-credentials')
  ) {
    return mode === 'login'
      ? 'Account not found or wrong password. Try Sign Up or Google Sign-In.'
      : 'Could not verify credentials. Please try again.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'That email is already registered. Switch to Log In instead.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Password must be at least 6 characters long.';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is disabled in Firebase Console — use Google Sign-In.';
  }
  return raw;
}

export const FirebaseAuthModal: React.FC<FirebaseAuthModalProps> = ({
  open,
  initialMenu = 'login',
  onClose,
  user,
  cloudSyncStatus,
  cloudError,
  level,
  xp,
  rank,
  money,
  ownedAircraftCount,
  maglevLevel = 1,
  maglevXp = 0,
  maglevTrainsCount = 1,
  requiredNotice = null,
  onForceSync,
}) => {
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [successNote, setSuccessNote] = useState<string | null>(null);
  const [menu, setMenu] = useState<'login' | 'signup'>(initialMenu);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [callsign, setCallsign] = useState('');

  useEffect(() => {
    if (open) {
      setMenu(initialMenu);
      setLocalError(null);
      setSuccessNote(null);
    }
  }, [open, initialMenu]);

  if (!open) return null;

  const handleGoogleAuth = async () => {
    setBusy(true);
    setLocalError(null);
    setSuccessNote(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in cancelled or failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setLocalError(formatAuthError(err, menu));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessNote(null);

    if (!email.trim() || !password) {
      setLocalError('Please enter both your email and password.');
      return;
    }
    if (menu === 'signup') {
      if (password.length < 6) {
        setLocalError('Password must be at least 6 characters.');
        return;
      }
      if (confirmPassword && password !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }
    }

    setBusy(true);
    try {
      if (menu === 'signup') {
        await signUpWithEmail(email, password, callsign || undefined);
        setSuccessNote('Account created! Your MAGLEV & yMax flight saves are now synced.');
        setPassword('');
        setConfirmPassword('');
      } else {
        await signInWithEmail(email, password);
        setSuccessNote('Signed in! Cloud saves synced.');
        setPassword('');
      }
    } catch (err) {
      setLocalError(formatAuthError(err, menu));
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    setLocalError(null);
    try {
      await signOutFirebase();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Failed to sign out.');
    } finally {
      setBusy(false);
    }
  };

  const errorToShow = localError || cloudError;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-lg border border-[var(--ymx-border)] bg-[var(--ymx-surface)] shadow-2xl text-[var(--ymx-ink)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Architectural Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--ymx-border)] bg-[var(--ymx-surface-muted)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md border border-[var(--ymx-accent)]/30 bg-[var(--ymx-accent-soft)] text-[var(--ymx-accent-strong)] flex items-center justify-center">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold tracking-tight">
                YMAX Cloud Account
              </h2>
              <p className="text-[11px] text-[var(--ymx-ink-muted)]">
                Sign in with Email or Google · Syncs MAGLEV &amp; yMax flight
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ymx-btn-ghost p-2"
            aria-label="Close account dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {user ? (
            <>
              <div className="flex items-center gap-3.5 rounded-lg border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/30 p-4">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'User'}
                    className="w-12 h-12 rounded-md border border-emerald-500 object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-md bg-emerald-700 text-white flex items-center justify-center font-bold text-lg">
                    {(user.displayName || user.email || 'P').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-[var(--ymx-ink)] truncate">
                      {user.displayName || user.email?.split('@')[0] || 'Pilot'}
                    </span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  </div>
                  <div className="text-xs text-[var(--ymx-ink-muted)] truncate">
                    {user.email}
                  </div>
                  <div className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <CloudCheck className="w-3.5 h-3.5" />
                    <span>
                      {cloudSyncStatus === 'syncing'
                        ? 'Syncing cloud save...'
                        : cloudSyncStatus === 'synced'
                        ? 'Synced across MAGLEV & yMax flight'
                        : 'Cloud ready'}
                    </span>
                  </div>
                </div>
              </div>

              {/* 2 Synced Portals */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="ymx-well p-4">
                  <div className="flex items-center gap-1.5 font-mono-num text-[11px] font-semibold text-[var(--ymx-accent-strong)] uppercase tracking-wider mb-2">
                    <Plane className="w-4 h-4" />
                    <span>yMax flight</span>
                  </div>
                  <div className="space-y-1.5 text-xs tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-[var(--ymx-ink-muted)]">Rank</span>
                      <span className="font-bold">
                        LVL {level} · {rank}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--ymx-ink-muted)] flex items-center gap-1">
                        <Wallet className="w-3 h-3" /> Balance
                      </span>
                      <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                        ${money.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--ymx-ink-muted)] flex items-center gap-1">
                        <Trophy className="w-3 h-3" /> XP / Fleet
                      </span>
                      <span className="font-mono-num font-bold">
                        {xp.toLocaleString()} · {ownedAircraftCount} planes
                      </span>
                    </div>
                  </div>
                </div>

                <div className="ymx-well p-4">
                  <div className="flex items-center gap-1.5 font-mono-num text-[11px] font-semibold text-[var(--ymx-accent-strong)] uppercase tracking-wider mb-2">
                    <TrainFront className="w-4 h-4" />
                    <span>MAGLEV</span>
                  </div>
                  <div className="space-y-1.5 text-xs tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-[var(--ymx-ink-muted)]">Operator Level</span>
                      <span className="font-mono-num font-bold">LVL {maglevLevel}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--ymx-ink-muted)]">Rail XP</span>
                      <span className="font-mono-num font-bold">{maglevXp.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--ymx-ink-muted)]">Trains Unlocked</span>
                      <span className="font-mono-num font-bold">{maglevTrainsCount}</span>
                    </div>
                  </div>
                </div>
              </div>

              {errorToShow && (
                <div className="rounded-md border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:text-rose-200">
                  {errorToShow}
                </div>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void onForceSync()}
                  disabled={busy || cloudSyncStatus === 'syncing'}
                  className="ymx-btn-accent flex-1 flex items-center justify-center gap-2 disabled:opacity-60 px-4 py-2.5 text-xs"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Sync Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  disabled={busy}
                  className="ymx-btn-secondary flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </>
          ) : (
            <>
              {requiredNotice && (
                <div className="rounded-md border border-[var(--ymx-accent)]/45 bg-[var(--ymx-accent-soft)] px-4 py-3 text-xs sm:text-sm font-semibold text-[var(--ymx-ink)] leading-relaxed">
                  {requiredNotice}
                </div>
              )}

              {/* Segmented Tab Switcher */}
              <div className="grid grid-cols-2 gap-1 rounded-md border border-[var(--ymx-border)] bg-[var(--ymx-surface-muted)] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMenu('signup');
                    setLocalError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-sm py-2 text-xs font-bold cursor-pointer transition-colors ${
                    menu === 'signup'
                      ? 'bg-[var(--ymx-primary)] text-white'
                      : 'text-[var(--ymx-ink-muted)] hover:text-[var(--ymx-ink)]'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Sign Up</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenu('login');
                    setLocalError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-sm py-2 text-xs font-bold cursor-pointer transition-colors ${
                    menu === 'login'
                      ? 'bg-[var(--ymx-primary)] text-white'
                      : 'text-[var(--ymx-ink-muted)] hover:text-[var(--ymx-ink)]'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Log In</span>
                </button>
              </div>

              {/* Google Sign-In Button */}
              <button
                type="button"
                onClick={() => void handleGoogleAuth()}
                disabled={busy}
                className="ymx-btn-secondary w-full flex items-center justify-center gap-2.5 py-2.5 px-4 text-sm disabled:opacity-60"
              >
                <ShieldCheck className="w-4 h-4 text-[var(--ymx-accent)]" />
                <span>{busy ? 'Connecting...' : 'Continue with Google'}</span>
              </button>

              <div className="flex items-center gap-3 font-mono-num text-[10px] font-semibold uppercase tracking-widest text-[var(--ymx-ink-muted)]">
                <div className="h-px flex-1 bg-[var(--ymx-border)]" />
                <span>or with email</span>
                <div className="h-px flex-1 bg-[var(--ymx-border)]" />
              </div>

              <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3">
                {menu === 'signup' && (
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ymx-ink-muted)] mb-1">
                      Pilot / Operator Name
                    </label>
                    <input
                      type="text"
                      value={callsign}
                      onChange={(e) => setCallsign(e.target.value)}
                      placeholder="e.g. Captain Alex"
                      className="ymx-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[var(--ymx-ink-muted)] mb-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[var(--ymx-ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="ymx-input w-full pl-10 pr-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--ymx-ink-muted)] mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--ymx-ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min. 6 characters"
                      className="ymx-input w-full pl-10 pr-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                {menu === 'signup' && (
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ymx-ink-muted)] mb-1">
                      Confirm Password
                    </label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="ymx-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </div>
                )}

                {errorToShow && (
                  <div className="rounded-md border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:text-rose-200">
                    {errorToShow}
                  </div>
                )}

                {successNote && (
                  <div className="rounded-md border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                    {successNote}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="ymx-btn-accent w-full disabled:opacity-60 py-2.5 text-sm"
                >
                  {busy
                    ? 'Please wait...'
                    : menu === 'signup'
                    ? 'Create Account'
                    : 'Sign In with Email'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
