import { useState, FormEvent } from 'react';
import { Loader2, AlertCircle, Eye, EyeOff, Check, KeyRound } from 'lucide-react';
import { GlassButton } from '@/components/GlassButton';

interface AuthFormProps {
  onSignIn: (username: string, password: string) => Promise<unknown>;
  onSignUp: (username: string, password: string) => Promise<unknown>;
  onSignInById: (loginId: string) => Promise<unknown>;
}

type Mode = 'signin' | 'signup' | 'id';

const friendlyError = (msg: string): string => {
  if (msg.includes('User already registered') || msg.includes('already been registered'))
    return 'That username is already taken. Try signing in instead.';
  if (msg.includes('Invalid login') || msg.includes('invalid credentials'))
    return 'Wrong username or password. Double-check and try again.';
  if (msg.includes('Password should be at least')) {
    const length = msg.match(/at least (\d+)/)?.[1];
    return `Password must be at least ${length ?? '6'} characters.`;
  }
  if (msg.includes('Password should contain'))
    return 'Password must include uppercase and lowercase letters, a number, and a symbol.';
  if (msg.includes('known to be weak') || msg.includes('weak_password'))
    return 'That password is too common. Please choose a stronger one.';
  if (msg.includes('Email address') && msg.includes('invalid'))
    return 'That username has characters that cannot be used. Try letters, numbers, and underscores only.';
  if (msg.includes('rate limit') || msg.includes('too many') || msg.includes('For security purposes'))
    return 'Too many attempts. Please wait a moment and try again.';
  if (msg.includes('Invalid login ID'))
    return 'That login ID was not found. Double-check and try again.';
  if (msg.includes('duplicate key') || msg.includes('already exists'))
    return 'That username is already taken. Try a different one.';
  return 'Something went wrong. Please try again.';
};

function getPasswordStrength(pwd: string): { score: number; label: string; color: string } {
  let score = 0;
  if (pwd.length >= 6) score++;
  if (pwd.length >= 10) score++;
  if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd)) score++;
  if (/[^A-Za-z0-9]/.test(pwd)) score++;
  const levels = [
    { label: 'Too short', color: 'bg-slate-600' },
    { label: 'Weak', color: 'bg-rose-500' },
    { label: 'Fair', color: 'bg-amber-500' },
    { label: 'Good', color: 'bg-sky-500' },
    { label: 'Strong', color: 'bg-emerald-500' },
    { label: 'Very strong', color: 'bg-emerald-400' },
  ];
  return { score, ...levels[score] };
}

export function AuthForm({ onSignIn, onSignUp, onSignInById }: AuthFormProps) {
  const [mode, setMode] = useState<Mode>('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loginId, setLoginId] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setPassword('');
    setConfirmPassword('');
    setLoginId('');
  };

  const isSignup = mode === 'signup';
  const isIdMode = mode === 'id';
  const strength = getPasswordStrength(password);
  const passwordsMatch = !isSignup || confirmPassword === password;
  const canSubmit =
    isIdMode
      ? loginId.trim().length > 0
      : username.trim().length > 0 && password.length >= 6 && (!isSignup || passwordsMatch);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      if (isIdMode) {
        await onSignInById(loginId.trim());
      } else if (isSignup) {
        await onSignUp(username, password);
      } else {
        await onSignIn(username, password);
      }
    } catch (err) {
      setError(friendlyError(err instanceof Error ? err.message : String(err)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="w-24 h-24 rounded-full overflow-hidden shadow-2xl shadow-sky-500/30 mb-4 ring-4 ring-sky-400/30">
            <img
              src="/Screenshot_2026-08-02_12.09.42_PM.png"
              alt="The Change logo"
              className="w-full h-full object-cover"
            />
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight">The Change</h1>
          <p className="text-slate-400 text-sm mt-1">Chat with your friends in real time</p>
        </div>

        <div className="glass-card rounded-2xl p-7">
          <div className="flex gap-1 bg-slate-900/60 p-1 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${
                mode === 'signin'
                  ? 'bg-sky-500/90 text-white shadow-md shadow-sky-500/30 backdrop-blur-md'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${
                mode === 'signup'
                  ? 'bg-emerald-500/90 text-white shadow-md shadow-emerald-500/30 backdrop-blur-md'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => switchMode('id')}
              className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${
                mode === 'id'
                  ? 'bg-amber-500/90 text-white shadow-md shadow-amber-500/30 backdrop-blur-md'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
            >
              Login ID
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {isIdMode ? (
              <div>
                <label htmlFor="login-id" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Login ID
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    id="login-id"
                    type="text"
                    value={loginId}
                    onChange={(e) => setLoginId(e.target.value.toUpperCase())}
                    disabled={busy}
                    placeholder="Enter your 8-char ID"
                    autoComplete="off"
                    maxLength={20}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-900/70 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-sm font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/50 transition-all"
                    required
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Sign in with your unique Login ID instead of a username and password.
                </p>
              </div>
            ) : (
              <>
                <div>
                  <label htmlFor="username" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Username
                  </label>
                  <input
                    id="username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={busy}
                    placeholder="Pick a username"
                    autoComplete="username"
                    className="w-full px-4 py-2.5 bg-slate-900/70 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50 focus:border-sky-500/50 transition-all"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="password" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={busy}
                      placeholder="At least 6 characters"
                      autoComplete={isSignup ? 'new-password' : 'current-password'}
                      className="w-full px-4 py-2.5 pr-11 bg-slate-900/70 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50 focus:border-sky-500/50 transition-all"
                      required
                      minLength={6}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition-colors"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {isSignup && password.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <div className="flex gap-1">
                        {[0, 1, 2, 3, 4].map((i) => (
                          <div
                            key={i}
                            className={`h-1 flex-1 rounded-full transition-colors ${
                              i < strength.score ? strength.color : 'bg-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Password strength: <span className="font-medium text-slate-300">{strength.label}</span>
                      </p>
                    </div>
                  )}
                </div>

                {isSignup && (
                  <div>
                    <label htmlFor="confirm-password" className="block text-xs font-medium text-slate-300 mb-1.5">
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
                        className={`w-full px-4 py-2.5 pr-11 bg-slate-900/70 border rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50 transition-all ${
                          confirmPassword.length > 0 && !passwordsMatch
                            ? 'border-rose-500/60 focus:ring-rose-500/40'
                            : 'border-slate-700 focus:border-sky-500/50'
                        }`}
                        required
                        minLength={6}
                      />
                      <div className="absolute right-3 top-1/2 -translate-y-1/2">
                        {confirmPassword.length > 0 && passwordsMatch ? (
                          <Check className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            className="text-slate-400 hover:text-slate-200 transition-colors"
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

            {error && (
              <div className="flex items-start gap-2 text-rose-300 text-sm bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2.5">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <GlassButton
              type="submit"
              variant="primary"
              disabled={busy || !canSubmit}
              className="w-full py-2.5 rounded-xl font-medium text-white text-sm disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {isIdMode ? 'Sign In with ID' : isSignup ? 'Create Account' : 'Sign In'}
            </GlassButton>
          </form>

          <p className="text-center text-xs text-slate-500 mt-5">
            {isSignup ? 'Already have an account? ' : isIdMode ? 'Prefer username and password? ' : "Don't have an account? "}
            <button
              type="button"
              onClick={() => switchMode(isSignup ? 'signin' : isIdMode ? 'signin' : 'signup')}
              className="text-sky-400 hover:text-sky-300 font-medium"
            >
              {isSignup ? 'Sign in' : isIdMode ? 'Sign in' : 'Create one'}
            </button>
            {!isIdMode && (
              <>
                {' or '}
                <button
                  type="button"
                  onClick={() => switchMode('id')}
                  className="text-amber-400 hover:text-amber-300 font-medium"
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
