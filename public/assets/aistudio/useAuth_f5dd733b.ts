import { useEffect, useState, useCallback, useRef } from 'react';
import { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { Profile, PresenceStatus } from '@/lib/types';

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const mounted = useRef(true);

  const loadProfile = useCallback(async (uid: string) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, created_at, avatar_url, status, display_name, bio, banner_design, custom_status, login_id, quote, profile_image_url, pronouns, location, bg_design, fireworks_on_send')
      .eq('id', uid)
      .maybeSingle();

    if (error) {
      console.error('Failed to load profile:', error.message);
      return null;
    }
    return data as Profile | null;
  }, []);

  useEffect(() => {
    mounted.current = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted.current) return;
      setSession(data.session);
      if (data.session) {
        loadProfile(data.session.user.id).then((p) => {
          if (mounted.current) {
            setProfile(p);
            setLoading(false);
          }
        });
      } else {
        setLoading(false);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      (async () => {
        if (!mounted.current) return;
        setSession(newSession);
        if (newSession) {
          const p = await loadProfile(newSession.user.id);
          if (mounted.current) setProfile(p);
        } else {
          setProfile(null);
        }
        setLoading(false);
      })();
    });

    return () => {
      mounted.current = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signUp = useCallback(
    async (username: string, password: string) => {
      const cleanUsername = username.trim();
      const email = `${cleanUsername.toLowerCase()}@chat.local`;
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { username: cleanUsername } },
      });
      if (error) throw error;
      // If signUp didn't return a session (email confirmation required),
      // try signing in immediately — the trigger auto-confirms the email.
      if (data && !data.session) {
        const { data: signInData, error: signInError } =
          await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        return signInData;
      }
      return data;
    },
    [],
  );

  const signIn = useCallback(async (username: string, password: string) => {
    // Look up the real auth email by username — the auth email may differ
    // from the current username if the user changed their username after signup.
    const { data: emailResult } = await supabase.rpc('get_auth_email_by_username', {
      p_username: username.trim(),
    });
    const email = (emailResult as string) || `${username.trim().toLowerCase()}@chat.local`;
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
    return data;
  }, []);

  const signInById = useCallback(async (loginId: string) => {
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/login-by-id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ loginId }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || 'Invalid login ID');
    }
    const { accessToken, refreshToken } = await res.json();
    const { data, error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (error) throw error;
    return data;
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setProfile(null);
  }, []);

  const uploadAvatar = useCallback(
    async (file: File): Promise<string | null> => {
      if (!profile) return null;
      const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
      const filePath = `${profile.id}/${Date.now()}.${ext}`;

      const { error: upErr } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, { upsert: true, contentType: file.type });
      if (upErr) {
        console.error('Avatar upload failed:', upErr.message);
        return null;
      }

      const { data: pub } = supabase.storage.from('avatars').getPublicUrl(filePath);
      const publicUrl = pub.publicUrl;

      const { error: dbErr } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', profile.id);
      if (dbErr) {
        console.error('Profile update failed:', dbErr.message);
        return null;
      }

      setProfile({ ...profile, avatar_url: publicUrl });
      return publicUrl;
    },
    [profile],
  );

  const changeUsername = useCallback(
    async (newUsername: string): Promise<boolean> => {
      if (!profile) return false;
      const { data, error } = await supabase.rpc('change_username', {
        p_new_username: newUsername.trim(),
      });
      if (error) {
        console.error('change_username failed:', error.message);
        return false;
      }
      const updated = data as string;
      if (updated) {
        setProfile({ ...profile, username: updated });
        return true;
      }
      return false;
    },
    [profile],
  );

  const changePassword = useCallback(
    async (newPassword: string): Promise<boolean> => {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        console.error('change_password failed:', error.message);
        return false;
      }
      return true;
    },
    [],
  );

  const changeDisplayName = useCallback(
    async (newDisplayName: string): Promise<boolean> => {
      if (!profile) return false;
      const { data, error } = await supabase.rpc('change_display_name', {
        p_display_name: newDisplayName.trim(),
      });
      if (error) {
        console.error('change_display_name failed:', error.message);
        return false;
      }
      const updated = data as string | null;
      setProfile({ ...profile, display_name: updated });
      return true;
    },
    [profile],
  );

  const updateStatus = useCallback(
    async (status: PresenceStatus): Promise<void> => {
      if (!profile) return;
      const { error } = await supabase
        .from('profiles')
        .update({ status })
        .eq('id', profile.id);
      if (error) {
        console.error('Failed to update status:', error.message);
        return;
      }
      setProfile({ ...profile, status });
    },
    [profile],
  );

  const updateProfile = useCallback(
    async (updates: Partial<Pick<Profile, 'bio' | 'banner_design' | 'custom_status' | 'display_name' | 'quote' | 'profile_image_url' | 'pronouns' | 'location' | 'bg_design' | 'fireworks_on_send'>>): Promise<boolean> => {
      if (!profile) return false;
      const { error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', profile.id);
      if (error) {
        console.error('Profile update failed:', error.message);
        return false;
      }
      setProfile({ ...profile, ...updates });
      return true;
    },
    [profile],
  );

  const updateBannerDesign = useCallback(
    async (designId: string): Promise<boolean> => {
      if (!profile) return false;
      const { error } = await supabase
        .from('profiles')
        .update({ banner_design: designId })
        .eq('id', profile.id);
      if (error) {
        console.error('Banner design update failed:', error.message);
        return false;
      }
      setProfile({ ...profile, banner_design: designId });
      return true;
    },
    [profile],
  );

  const updateBgDesign = useCallback(
    async (designId: string): Promise<boolean> => {
      if (!profile) return false;
      const { error } = await supabase
        .from('profiles')
        .update({ bg_design: designId })
        .eq('id', profile.id);
      if (error) {
        console.error('Background design update failed:', error.message);
        return false;
      }
      setProfile({ ...profile, bg_design: designId });
      return true;
    },
    [profile],
  );

  return {
    session,
    profile,
    loading,
    signUp,
    signIn,
    signInById,
    signOut,
    uploadAvatar,
    changeUsername,
    changePassword,
    changeDisplayName,
    updateStatus,
    updateProfile,
    updateBannerDesign,
    updateBgDesign,
  };
}
