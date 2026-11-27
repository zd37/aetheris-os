import React, { useState, useEffect } from 'react';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  updateProfile,
  sendEmailVerification,
} from 'firebase/auth';
import { auth, googleProvider, mapAuthError } from '../../lib/firebase';
import {
  detectExistingLocalData,
  setPendingRegistrationName,
} from '../../services/firestoreSyncService';
import { CyberLogo } from '../common/CyberLogo';
import { motion, AnimatePresence } from 'motion/react';
import { triggerHaptic } from '../../utils/haptics';

type AuthMode = 'login' | 'register' | 'forgot';

export const AuthScreen: React.FC = () => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [localRecordCount, setLocalRecordCount] = useState<number>(0);

  useEffect(() => {
    detectExistingLocalData()
      .then(res => {
        if (res.hasMeaningfulData) {
          setLocalRecordCount(res.recordCount || 1);
        }
      })
      .catch(() => {});
  }, []);

  const clearFeedback = () => {
    setErrorMsg('');
    setSuccessMsg('');
  };

  const switchMode = (nextMode: AuthMode) => {
    triggerHaptic('light');
    clearFeedback();
    setMode(nextMode);
  };

  const validateEmail = (val: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    if (!validateEmail(email)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setIsLoading(true);
    triggerHaptic('medium');
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
      triggerHaptic('error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setErrorMsg('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!validateEmail(email)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please verify both fields.');
      return;
    }

    setIsLoading(true);
    triggerHaptic('medium');
    setPendingRegistrationName(trimmedName);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: trimmedName });
      await cred.user.reload().catch(() => {});
      // Send verification email asynchronously without blocking immediate migration
      sendEmailVerification(cred.user).catch(() => {});
    } catch (err) {
      setPendingRegistrationName(null);
      setErrorMsg(mapAuthError(err));
      triggerHaptic('error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    if (!validateEmail(email)) {
      setErrorMsg('Please enter the email address associated with your account.');
      return;
    }

    setIsLoading(true);
    triggerHaptic('light');
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setSuccessMsg(
        'Password reset link dispatched. Check your inbox (and spam folder) to reset your password.'
      );
      triggerHaptic('success');
    } catch (err) {
      setErrorMsg(mapAuthError(err));
      triggerHaptic('error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    clearFeedback();
    setIsLoading(true);
    triggerHaptic('medium');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
      triggerHaptic('error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070b12] text-[#edf5ff] flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Subtle Ambient Cyber Glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 -left-24 w-80 h-80 rounded-full bg-[#35d9ff]/10 blur-[110px]" />
        <div className="absolute -bottom-32 -right-24 w-80 h-80 rounded-full bg-[#cdbdff]/10 blur-[110px]" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        className="relative z-10 w-full max-w-md space-y-4"
      >
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-2.5 pb-1">
          <div className="w-16 h-16 rounded-2xl bg-[#0c1320] border border-[#35d9ff]/40 flex items-center justify-center shadow-[0_0_28px_rgba(53,217,255,0.2)]">
            <CyberLogo size="md" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#edf5ff]">Aetheris OS</h1>
            <p className="font-mono text-[11px] uppercase tracking-widest text-[#35d9ff]">
              Cloud-Synced Personal Life OS
            </p>
          </div>
        </div>

        {/* Local Data Migration Reassurance Banner */}
        {localRecordCount > 0 && (
          <div className="bg-[#0c1320] border border-[#5cffb7]/35 rounded-2xl px-4 py-3 flex items-start space-x-3 shadow-lg">
            <span className="material-symbols-outlined text-[#5cffb7] text-[20px] shrink-0 mt-0.5">
              cloud_upload
            </span>
            <div className="text-xs text-[#edf5ff]/90 leading-relaxed">
              <span className="font-semibold text-[#5cffb7] block">
                Local records detected ({localRecordCount} item{localRecordCount > 1 ? 's' : ''})
              </span>
              Sign in or create an account to automatically back up and sync all existing records to your private cloud vault.
            </div>
          </div>
        )}

        {/* Main Auth Card */}
        <div className="bg-[#0c1320] border border-[#202c3d]/70 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
          {/* Mode Tabs (Login / Register) */}
          {mode !== 'forgot' ? (
            <div className="grid grid-cols-2 gap-1.5 bg-[#090f19] p-1 rounded-xl border border-[#202c3d]/50">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`py-2 rounded-lg font-mono text-xs font-semibold transition-all ${
                  mode === 'login'
                    ? 'bg-[#162338] text-[#35d9ff] border border-[#35d9ff]/30 shadow-sm'
                    : 'text-[#91a2b8] hover:text-[#edf5ff]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`py-2 rounded-lg font-mono text-xs font-semibold transition-all ${
                  mode === 'register'
                    ? 'bg-[#162338] text-[#35d9ff] border border-[#35d9ff]/30 shadow-sm'
                    : 'text-[#91a2b8] hover:text-[#edf5ff]'
                }`}
              >
                Create Account
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between pb-1 border-b border-[#202c3d]/40">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center space-x-1 text-xs font-mono text-[#35d9ff] hover:text-[#b5edff]"
              >
                <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                <span>Back to Sign In</span>
              </button>
              <span className="font-mono text-[11px] uppercase text-[#91a2b8]">Password Reset</span>
            </div>
          )}

          {/* Error & Success Feedback */}
          <AnimatePresence>
            {errorMsg && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="bg-[#ff5c78]/10 border border-[#ff5c78]/40 rounded-xl p-3 flex items-start space-x-2 text-xs text-[#ffb4c1]"
              >
                <span className="material-symbols-outlined text-[#ff5c78] text-[17px] shrink-0 mt-0.5">
                  error
                </span>
                <span className="leading-relaxed">{errorMsg}</span>
              </motion.div>
            )}

            {successMsg && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="bg-[#5cffb7]/10 border border-[#5cffb7]/40 rounded-xl p-3 flex items-start space-x-2 text-xs text-[#5cffb7]"
              >
                <span className="material-symbols-outlined text-[17px] shrink-0 mt-0.5">
                  check_circle
                </span>
                <span className="leading-relaxed">{successMsg}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Forms */}
          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-3.5">
              <div className="space-y-1">
                <label className="font-mono text-[10px] uppercase text-[#91a2b8] block">
                  Email Address
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full bg-[#090f19] border border-[#202c3d] rounded-xl px-3.5 py-2.5 text-sm text-[#edf5ff] placeholder-[#91a2b8]/40 focus:outline-none focus:border-[#35d9ff]"
                  required
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="font-mono text-[10px] uppercase text-[#91a2b8]">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="font-mono text-[10px] text-[#35d9ff] hover:text-[#b5edff]"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-[#090f19] border border-[#202c3d] rounded-xl pl-3.5 pr-10 py-2.5 text-sm text-[#edf5ff] placeholder-[#91a2b8]/40 focus:outline-none focus:border-[#35d9ff]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(p => !p)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#91a2b8] hover:text-[#edf5ff]"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 rounded-xl bg-[#35d9ff] hover:bg-[#b5edff] disabled:opacity-50 text-[#003641] font-mono text-xs font-bold shadow-[0_0_16px_rgba(53,217,255,0.28)] transition-all active:scale-[0.99]"
              >
                {isLoading ? 'Authenticating...' : 'Sign In to Cloud Vault'}
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3">
              <div className="space-y-1">
                <label className="font-mono text-[10px] uppercase text-[#91a2b8] block">
                  Full Name
                </label>
                <input
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full bg-[#090f19] border border-[#202c3d] rounded-xl px-3.5 py-2.5 text-sm text-[#edf5ff] placeholder-[#91a2b8]/40 focus:outline-none focus:border-[#35d9ff]"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="font-mono text-[10px] uppercase text-[#91a2b8] block">
                  Email Address
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full bg-[#090f19] border border-[#202c3d] rounded-xl px-3.5 py-2.5 text-sm text-[#edf5ff] placeholder-[#91a2b8]/40 focus:outline-none focus:border-[#35d9ff]"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="font-mono text-[10px] uppercase text-[#91a2b8] block">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full bg-[#090f19] border border-[#202c3d] rounded-xl pl-3.5 pr-10 py-2.5 text-sm text-[#edf5ff] placeholder-[#91a2b8]/40 focus:outline-none focus:border-[#35d9ff]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(p => !p)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#91a2b8] hover:text-[#edf5ff]"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-mono text-[10px] uppercase text-[#91a2b8] block">
                  Confirm Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full bg-[#090f19] border border-[#202c3d] rounded-xl px-3.5 py-2.5 text-sm text-[#edf5ff] placeholder-[#91a2b8]/40 focus:outline-none focus:border-[#35d9ff]"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 rounded-xl bg-[#35d9ff] hover:bg-[#b5edff] disabled:opacity-50 text-[#003641] font-mono text-xs font-bold shadow-[0_0_16px_rgba(53,217,255,0.28)] transition-all active:scale-[0.99]"
              >
                {isLoading ? 'Creating Account...' : 'Create Account & Sync'}
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleForgotPassword} className="space-y-3.5">
              <p className="text-xs text-[#91a2b8] leading-relaxed">
                Enter your registered email address and we will send you a secure Firebase password reset link.
              </p>

              <div className="space-y-1">
                <label className="font-mono text-[10px] uppercase text-[#91a2b8] block">
                  Email Address
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full bg-[#090f19] border border-[#202c3d] rounded-xl px-3.5 py-2.5 text-sm text-[#edf5ff] placeholder-[#91a2b8]/40 focus:outline-none focus:border-[#35d9ff]"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 rounded-xl bg-[#35d9ff] hover:bg-[#b5edff] disabled:opacity-50 text-[#003641] font-mono text-xs font-bold shadow-[0_0_16px_rgba(53,217,255,0.28)] transition-all active:scale-[0.99]"
              >
                {isLoading ? 'Sending Link...' : 'Send Reset Email'}
              </button>
            </form>
          )}

          {/* Google Sign-In Divider & Button */}
          {mode !== 'forgot' && (
            <>
              <div className="flex items-center space-x-3 pt-1">
                <div className="flex-1 h-px bg-[#202c3d]/70" />
                <span className="font-mono text-[10px] uppercase text-[#91a2b8]">or</span>
                <div className="flex-1 h-px bg-[#202c3d]/70" />
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isLoading}
                className="w-full py-2.5 rounded-xl bg-[#090f19] hover:bg-[#162338] border border-[#202c3d] text-[#edf5ff] font-mono text-xs font-semibold flex items-center justify-center space-x-2.5 transition-all active:scale-[0.99] disabled:opacity-50"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>
            </>
          )}
        </div>

        <p className="text-center font-mono text-[10px] text-[#91a2b8]/70 px-4 leading-relaxed">
          All personal data is encrypted in transit and isolated strictly to your authenticated Firebase UID.
        </p>
      </motion.div>
    </div>
  );
};
