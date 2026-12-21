import { useState, type FormEvent } from 'react';
import { Loader2, AlertCircle, Eye, EyeOff, Check, KeyRound, ShieldCheck } from 'lucide-react';
import { GlassButton } from '@/components/GlassButton';
import { DoomsdayTitleLogo } from '@/components/doomsday/DoomsdayTitleLogo';
import { friendlyAuthError, getPasswordStrength } from '@/lib/chatUtils';
import { normalizeLoginId } from '@/lib/security';
import { isFirebaseConfigured } from '@/lib/supabase';

interface AuthFormProps {
  onSignIn: (username: string, password: string) => Promise<unknown>;
  onSignUp: (username: string, password: string) => Promise<unknown>;
  onSignInById: (loginId: string) => Promise<unknown>;
  onSignInWithGoogle?: () => Promise<unknown>;
  onClaimOwner?: (password: string) => Promise<unknown>;
  ownerNeedsClaim?: boolean;
}

type Mode = 'signin' | 'signup' | 'id' | 'claim-owner';

export function AuthForm({
  onSignIn,
  onSignUp,
  onSignInById,
  onSignInWithGoogle,
  onClaimOwner,
  ownerNeedsClaim = false,
}: AuthFormProps) {
  const [mode, setMode] = useState<Mode>('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loginId, setLoginId] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setInfoNote(null);
    setPassword('');
    setConfirmPassword('');
    setLoginId('');
  };

  const isSignup = mode === 'signup';
  const isIdMode = mode === 'id';
  const isClaimOwner = mode === 'claim-owner';
  const needsConfirm = isSignup || isClaimOwner;
  const strength = getPasswordStrength(password);
  const passwordsMatch = !needsConfirm || confirmPassword === password;
  const canSubmit = isIdMode
    ? normalizeLoginId(loginId).length > 0
    : isClaimOwner
      ? password.length >= 6 && passwordsMatch
      : username.trim().length > 0 && password.length >= 6 && (!isSignup || passwordsMatch);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    setInfoNote(null);
    try {
      if (isIdMode) {
        await onSignInById(normalizeLoginId(loginId));
      } else if (isClaimOwner && onClaimOwner) {
        await onClaimOwner(password);
      } else if (isSignup) {
        await onSignUp(username, password);
      } else {
        await onSignIn(username, password);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : err && typeof err === 'object' && 'message' in err
            ? String((err as { message: unknown }).message)
            : String(err);
      if (msg.includes('Owner password has not been set up') && onClaimOwner) {
        setMode('claim-owner');
        setPassword('');
        setConfirmPassword('');
        setInfoNote('No owner password is set yet. Choose your initial owner password below.');
        setError(null);
      } else {
        setError(friendlyAuthError(msg));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!onSignInWithGoogle) return;
    setBusy(true);
    setError(null);
    setInfoNote(null);
    try {
      await onSignInWithGoogle();
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
      const raw = err instanceof Error ? err.message : String(err);
      if (code === 'auth/popup-closed-by-user' || raw.includes('popup-closed-by-user')) {
        setError('Sign-in popup was closed. Click Continue with Google to try again.');
      } else if (code === 'auth/popup-blocked' || raw.includes('popup-blocked')) {
        setError('Your browser blocked the sign-in popup. Allow popups for this site and try again.');
      } else {
        setError(friendlyAuthError(raw));
      }
    } finally {
      setBusy(false);
    }
  };

  if (isFirebaseConfigured && onSignInWithGoogle) {
    return (
      <div className="flex-1 flex items-center justify-center px-4 py-8 overflow-y-auto">
        <div className="w-full max-w-md relative z-10">
          <div className="flex flex-col items-center mb-6">
            <DoomsdayTitleLogo className="w-56" />
            <p className="text-[11px] font-black tracking-[0.42em] uppercase text-[#9CFC33] mt-0.5">
              DOOMSDAY
            </p>
            <h1 className="text-xl font-black text-[#eef5ec] tracking-wide mt-2">The Change</h1>
            <p className="text-[#a6c4a4] text-xs mt-1 text-center">
              Cloud-Synced Comms <span className="text-[#4ade80]">·</span> DMs, Chat &amp; Live Voice
            </p>
          </div>

          <div className="glass-card rounded-2xl p-6 sm:p-7 space-y-5">
            <div className="text-center space-y-1.5">
              <h2 className="text-base font-bold text-[#eef5ec]">Sign in to continue</h2>
              <p className="text-xs text-[#96b898] leading-relaxed">
                Your account, DMs, messages, and voice calls sync across every device and shared preview link.
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2 text-rose-300 text-xs bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2.5">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              data-testid="google-signin-btn"
              onClick={handleGoogleSignIn}
              disabled={busy}
              className="w-full py-3 px-4 rounded-xl bg-white hover:bg-[#f4f7f5] active:scale-[0.99] text-[#142018] font-bold text-sm shadow-lg shadow-black/30 transition-all flex items-center justify-center gap-3 disabled:opacity-65 disabled:cursor-not-allowed cursor-pointer"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#1b4d2e]" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
              )}
              <span>{busy ? 'Signing in...' : 'Continue with Google'}</span>
            </button>

            <p className="text-center text-[11px] text-[#78967a] leading-relaxed">
              Your session stays signed in on this device until you sign out.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-8 overflow-y-auto">
      <div className="w-full max-w-md relative z-10">
        <div className="flex flex-col items-center mb-6">
          <DoomsdayTitleLogo className="w-56" />
          <p className="text-[11px] font-black tracking-[0.42em] uppercase text-[#9CFC33] mt-0.5">
            DOOMSDAY
          </p>
          <h1 className="text-xl font-black text-[#eef5ec] tracking-wide mt-2">The Change</h1>
          <p className="text-[#a6c4a4] text-xs mt-1">
            Latverian Comms Network <span className="text-[#4ade80]">·</span> Real-Time Encrypted Channels
          </p>
        </div>

        <div className="glass-card rounded-2xl p-6 sm:p-7">
          <div className="flex gap-1.5 bg-[#08130c]/85 border border-[#309C48]/30 p-1 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className={`flex-1 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                mode === 'signin'
                  ? 'iphone-glass-btn iphone-glass-btn-active text-[#eef5ec]'
                  : 'text-[#8fb889] hover:text-[#eef5ec] hover:bg-white/5'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`flex-1 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                mode === 'signup'
                  ? 'iphone-glass-btn iphone-glass-btn-active text-[#eef5ec]'
                  : 'text-[#8fb889] hover:text-[#eef5ec] hover:bg-white/5'
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => switchMode('id')}
              className={`flex-1 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                mode === 'id'
                  ? 'iphone-glass-btn iphone-glass-btn-active text-[#fde047]'
                  : 'text-[#8fb889] hover:text-[#eef5ec] hover:bg-white/5'
              }`}
            >
              Login ID
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {isIdMode ? (
              <div>
                <label htmlFor="login-id" className="block text-xs font-medium text-[#b9c7b5] mb-1.5">
                  Login ID
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7BD84B]" />
                  <input
                    id="login-id"
                    type="text"
                    value={loginId}
                    onChange={(e) => setLoginId(e.target.value.toUpperCase())}
                    disabled={busy}
                    placeholder="Enter your 8-char ID"
                    autoComplete="off"
                    maxLength={24}
                    className="w-full pl-10 pr-4 py-2.5 bg-[#09150d]/90 border border-[#309C48]/45 rounded-xl text-[#eef5ec] placeholder-[#68846a] text-sm font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40 focus:border-[#9CFC33]/70 transition-all"
                    required
                  />
                </div>
                <p className="text-[11px] text-[#78967a] mt-1.5">
                  Sign in with your unique Login ID instead of a username and password.
                </p>
              </div>
            ) : (
              <>
                {isClaimOwner ? (
                  <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-[#102619]/90 border border-[#9CFC33]/35">
                    <ShieldCheck className="w-4 h-4 text-[#9CFC33] shrink-0" />
                    <div>
                      <p className="text-xs font-semibold text-[#eef5ec]">First-Time Owner Setup</p>
                      <p className="text-[11px] text-[#8fb889]">
                        Set the password for <span className="font-mono text-[#fde047]">owner</span> to claim control.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label htmlFor="username" className="block text-xs font-medium text-[#b9c7b5] mb-1.5">
                      Username
                    </label>
                    <input
                      id="username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      disabled={busy}
                      placeholder={isSignup ? 'Pick a username' : 'Enter your username'}
                      autoComplete="username"
                      className="w-full px-4 py-2.5 bg-[#09150d]/90 border border-[#309C48]/45 rounded-xl text-[#eef5ec] placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#7BD84B]/40 focus:border-[#7BD84B]/70 transition-all"
                      required
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="password" className="block text-xs font-medium text-[#b9c7b5] mb-1.5">
                    {isClaimOwner ? 'New Owner Password' : 'Password'}
                  </label>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={busy}
                      placeholder="At least 6 characters"
                      autoComplete={needsConfirm ? 'new-password' : 'current-password'}
                      className="w-full px-4 py-2.5 pr-11 bg-[#09150d]/90 border border-[#309C48]/45 rounded-xl text-[#eef5ec] placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#7BD84B]/40 focus:border-[#7BD84B]/70 transition-all"
                      required
                      minLength={6}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8fb889] hover:text-[#eef5ec] transition-colors"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {needsConfirm && password.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <div className="flex gap-1">
                        {[0, 1, 2, 3, 4].map((i) => (
                          <div
                            key={i}
                            className={`h-1 flex-1 rounded-full transition-colors ${
                              i < strength.score ? strength.color : 'bg-[#1a3322]'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-[11px] text-[#8fb889]">
                        Password strength: <span className="font-medium text-[#eef5ec]">{strength.label}</span>
                      </p>
                    </div>
                  )}
                </div>

                {needsConfirm && (
                  <div>
                    <label htmlFor="confirm-password" className="block text-xs font-medium text-[#b9c7b5] mb-1.5">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <input
                        id="confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        disabled={busy}
                        placeholder="Re-enter your password"
                        autoComplete="new-password"
                        className={`w-full px-4 py-2.5 pr-11 bg-[#09150d]/90 border rounded-xl text-[#eef5ec] placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#7BD84B]/40 transition-all ${
                          confirmPassword.length > 0 && !passwordsMatch
                            ? 'border-rose-500/60 focus:ring-rose-500/40'
                            : 'border-[#309C48]/45 focus:border-[#7BD84B]/70'
                        }`}
                        required
                        minLength={6}
                      />
                      <div className="absolute right-3 top-1/2 -translate-y-1/2">
                        {confirmPassword.length > 0 && passwordsMatch ? (
                          <Check className="w-4 h-4 text-[#9CFC33]" />
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            className="text-[#8fb889] hover:text-[#eef5ec] transition-colors"
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        )}
                      </div>
                    </div>
                    {confirmPassword.length > 0 && !passwordsMatch && (
                      <p className="mt-1.5 text-[11px] text-rose-400">Passwords don't match</p>
                    )}
                  </div>
                )}
              </>
            )}

            {infoNote && (
              <div className="flex items-start gap-2 text-[#fde047] text-xs bg-[#c79442]/15 border border-[#c79442]/35 rounded-lg px-3 py-2.5">
                <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{infoNote}</span>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 text-rose-300 text-sm bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2.5">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <GlassButton
              type="submit"
              variant="primary"
              disabled={busy || !canSubmit}
              className="w-full py-2.5 rounded-xl font-bold text-[#eef5ec] text-sm disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {isIdMode
                ? 'Sign In with ID'
                : isClaimOwner
                  ? 'Set Owner Password'
                  : isSignup
                    ? 'Create Account'
                    : 'Sign In'}
            </GlassButton>
          </form>

          {ownerNeedsClaim && onClaimOwner && !isClaimOwner && (
            <div className="mt-4 pt-3 border-t border-[#309C48]/25 text-center">
              <button
                type="button"
                data-testid="claim-owner-btn"
                onClick={() => switchMode('claim-owner')}
                className="text-xs text-[#fde047] hover:text-[#fef08a] font-medium inline-flex items-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                First-time setup? Claim owner password
              </button>
            </div>
          )}

          <p className="text-center text-xs text-[#78967a] mt-5">
            {isSignup || isClaimOwner
              ? 'Already have an account? '
              : isIdMode
                ? 'Prefer username and password? '
                : "Don't have an account? "}
            <button
              type="button"
              onClick={() => switchMode(isSignup || isClaimOwner || isIdMode ? 'signin' : 'signup')}
              className="text-[#7BD84B] hover:text-[#9CFC33] font-medium"
            >
              {isSignup || isClaimOwner || isIdMode ? 'Sign in' : 'Create one'}
            </button>
            {!isIdMode && (
              <>
                {' or '}
                <button
                  type="button"
                  onClick={() => switchMode('id')}
                  className="text-[#c79442] hover:text-[#fde047] font-medium"
                >
                  use Login ID
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
