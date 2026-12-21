import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import firebaseConfig from '../../firebase-applet-config.json';
import { isRealSupabaseConfig, usernameToEmail } from './chatUtils';
import { createLocalSupabase, type LocalSupabaseBundle } from './localSupabase';
import { createRemoteLiveSupabase } from './remoteSupabase';
import { createFirebaseLiveSupabase } from './firebaseSupabase';

export const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_URL) as string | undefined;
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) as string | undefined;

export const isSupabaseConfigured = isRealSupabaseConfig(supabaseUrl, supabaseAnonKey);
export const isFirebaseConfigured = Boolean(
  !isSupabaseConfigured &&
    typeof window !== 'undefined' &&
    firebaseConfig &&
    typeof firebaseConfig.firestoreDatabaseId === 'string' &&
    firebaseConfig.firestoreDatabaseId.trim().length > 0,
);

let localBundle: LocalSupabaseBundle | null = null;
let firebaseBundle: ReturnType<typeof createFirebaseLiveSupabase> | null = null;

export const supabase: SupabaseClient = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : (() => {
      if (isFirebaseConfigured) {
        firebaseBundle = createFirebaseLiveSupabase();
        localBundle = firebaseBundle;
        return firebaseBundle.client;
      }
      localBundle =
        typeof window !== 'undefined' ? createRemoteLiveSupabase() : createLocalSupabase();
      return localBundle.client;
    })();

export const firebaseSignInWithGoogle = async () => {
  if (!firebaseBundle) {
    throw new Error('Google sign-in is not configured.');
  }
  return firebaseBundle.signInWithGoogle();
};

export const localSignInById = async (loginId: string) => {
  if (!localBundle) throw new Error('Local auth unavailable');
  return localBundle.signInById(loginId);
};

export const localSignInVerifiedOwner = async (ownerToken?: string) => {
  if (!localBundle) throw new Error('Local auth unavailable');
  return localBundle.signInVerifiedOwner(ownerToken);
};

export const localClaimOwnerPassword = async (password: string) => {
  if (!localBundle) throw new Error('Local auth unavailable');
  return localBundle.claimOwnerPassword(password);
};

export { usernameToEmail };
