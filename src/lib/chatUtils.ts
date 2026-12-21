import { cryptoRandomCode } from './security.ts';

export { MODERATORS, isModerator, displayName } from './types.ts';

export const JOIN_CODE_REGEX = /\b([A-Z0-9]{6,8})\b/g;

export function usernameToEmail(username: string): string {
  return `${username.trim().toLowerCase()}@chat.local`;
}

export function friendlyAuthError(msg: string): string {
  if (msg.includes('Owner password has not been set up'))
    return 'Owner password has not been set up yet. Set an initial owner password below.';
  if (msg.includes('Owner password is already configured'))
    return 'Owner password is already configured. Please sign in normally.';
  if (msg.includes('Owner account requires'))
    return 'Owner account requires signing in with username and password.';
  if (msg.includes('reserved'))
    return 'This username is reserved. Please choose another.';
  if (msg.includes('Invalid username format'))
    return 'Username must be 2–30 characters using letters, numbers, underscores, hyphens, or dots.';
  if (msg.includes('User already registered') || msg.includes('already been registered'))
    return 'That username is already taken. Try signing in instead.';
  if (msg.includes('Invalid login ID'))
    return 'That login ID was not found. Double-check and try again.';
  if (msg.includes('Invalid login') || msg.includes('invalid credentials'))
    return 'Wrong username or password. Double-check and try again.';
  if (msg.includes('Password must be between'))
    return 'Password must be between 6 and 128 characters.';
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
  if (msg.includes('rate limit') || msg.includes('too many') || msg.includes('Too many') || msg.includes('For security purposes'))
    return 'Too many attempts. Please wait a moment and try again.';
  if (msg.includes('duplicate key') || msg.includes('already exists'))
    return 'That username is already taken. Try a different one.';
  return 'Something went wrong. Please try again.';
}

export interface PasswordStrength {
  score: number;
  label: string;
  color: string;
}

export function getPasswordStrength(pwd: string): PasswordStrength {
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

export function extractJoinCodes(content: string): string[] {
  if (!content) return [];
  const matches: string[] = [];
  const regex = new RegExp(JOIN_CODE_REGEX.source, 'g');
  let m: RegExpExecArray | null;
  while ((m = regex.exec(content)) !== null) {
    matches.push(m[1]);
  }
  return matches;
}

export function generateCode(length: number): string {
  return cryptoRandomCode(length);
}

export function isRealSupabaseConfig(url?: string, anonKey?: string): boolean {
  if (!url || !anonKey) return false;
  const cleanUrl = url.trim();
  const cleanKey = anonKey.trim();
  if (!cleanUrl || !cleanKey) return false;
  if (cleanUrl.includes('your-project.supabase.co') || cleanKey.includes('your-supabase-anon-key')) {
    return false;
  }
  return /^https?:\/\/.+/.test(cleanUrl);
}
