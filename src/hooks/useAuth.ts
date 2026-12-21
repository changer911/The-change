import { useEffect, useState, useCallback, useRef } from 'react';
import { Session } from '@supabase/supabase-js';
import {
  supabase,
  isSupabaseConfigured,
  isFirebaseConfigured,
  firebaseSignInWithGoogle,
  localSignInById,
  localSignInVerifiedOwner,
  supabaseUrl,
} from '@/lib/supabase';
import { isModerator, type Profile, type PresenceStatus } from '@/lib/types';
import { hasUnlimitedDopes } from '@/lib/roles';
import {
  applyDesignAction,
  recordSentMessageReward,
} from '@/lib/dopesStore';
import { saveStoredChatBgId } from '@/lib/chatBackground';
import {
  isSafeImageUrl,
  isValidUsername,
  validateImageUpload,
} from '@/lib/security';

let memoryOwnerToken: string | null = null;

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [ownerNeedsClaim, setOwnerNeedsClaim] = useState(false);
  const mounted = useRef(true);
  const profileRef = useRef<Profile | null>(null);
  profileRef.current = profile;

  const loadProfile = useCallback(async (uid: string) => {
    const readFallbackPrefs = () => {
      let storedIslandId: string | null = null;
      let storedNameplateId: string | null = null;
      let storedDisableDoomsday = false;
      try {
        storedIslandId = localStorage.getItem(`the-change-equipped-island-${uid}`);
        storedNameplateId = localStorage.getItem(`the-change-equipped-nameplate-${uid}`);
        storedDisableDoomsday =
          localStorage.getItem(`the-change-disable-doomsday-${uid}`) === '1';
      } catch {
        // Ignore storage error
      }
      return { storedIslandId, storedNameplateId, storedDisableDoomsday };
    };

    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, created_at, avatar_url, status, display_name, bio, banner_design, custom_status, login_id, quote, profile_image_url, pronouns, location, bg_design, dopes, sent_messages_count, owned_designs, equipped_design_id, equipped_island_id, equipped_nameplate_id, is_permanent_owner, mod_expires_at, dopes_gifted_today, dopes_gift_date, disable_doomsday_animations')
      .eq('id', uid)
      .maybeSingle();

    if (error) {
      // Fallback if remote Supabase instance hasn't applied newer column migrations yet
      const { data: fallbackData, error: fallbackErr } = await supabase
        .from('profiles')
        .select('id, username, created_at, avatar_url, status, display_name, bio, banner_design, custom_status, login_id, quote, profile_image_url, pronouns, location, bg_design, dopes, sent_messages_count, owned_designs, equipped_design_id')
        .eq('id', uid)
        .maybeSingle();
      if (fallbackErr) {
        console.error('Failed to load profile:', fallbackErr.message);
        return null;
      }
      if (!fallbackData) return null;
      const { storedIslandId, storedNameplateId, storedDisableDoomsday } = readFallbackPrefs();
      return {
        ...(fallbackData as Profile),
        equipped_island_id: (fallbackData as Profile).equipped_island_id ?? storedIslandId,
        equipped_nameplate_id: (fallbackData as Profile).equipped_nameplate_id ?? storedNameplateId,
        disable_doomsday_animations:
          (fallbackData as Profile).disable_doomsday_animations ?? storedDisableDoomsday,
      };
    }
    if (!data) return null;
    const { storedDisableDoomsday } = readFallbackPrefs();
    const prof = data as Profile;
    return {
      ...prof,
      disable_doomsday_animations:
        prof.disable_doomsday_animations === true || storedDisableDoomsday,
    };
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

    if (!isSupabaseConfigured && !isFirebaseConfigured) {
      fetch('/api/auth/owner-status')
        .then((res) => (res.ok ? res.json() : null))
        .then((status: { claimed?: boolean } | null) => {
          if (mounted.current && status && typeof status.claimed === 'boolean') {
            setOwnerNeedsClaim(!status.claimed);
          }
        })
        .catch(() => {
          // Ignore status fetch error if server is unreachable
        });
    }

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

  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid) return;
    const ch = supabase
      .channel(`profile-self-${uid}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${uid}` },
        (payload) => {
          const updated = payload.new as Profile;
          setProfile((prev) => (prev ? { ...prev, ...updated } : updated));
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [session?.user?.id]);

  const signUp = useCallback(
    async (username: string, password: string) => {
      const cleanUsername = username.trim();
      if (!isValidUsername(cleanUsername)) {
        throw new Error('Invalid username format.');
      }
      if (isModerator(cleanUsername)) {
        throw new Error('This username is reserved. Please sign in or choose another username.');
      }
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
    const cleanUser = username.trim();
    const lowerUser = cleanUser.toLowerCase();
    // Look up the real auth email by username — also resolves owner display name / email aliases.
    const { data: emailResult } = await supabase.rpc('get_auth_email_by_username', {
      p_username: cleanUser,
    });
    const email = (
      (typeof emailResult === 'string' && emailResult.trim()) ||
      (lowerUser.includes('@') ? lowerUser : `${lowerUser}@chat.local`)
    ).toLowerCase();

    if (!isSupabaseConfigured && (lowerUser === 'owner' || email === 'owner@chat.local')) {
      const res = await fetch('/api/auth/owner-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        needsClaim?: boolean;
        ownerToken?: string;
      };
      if (res.status === 409 && body.needsClaim) {
        setOwnerNeedsClaim(true);
        throw new Error(body.error || 'Owner password has not been set up yet.');
      }
      if (!res.ok) {
        throw new Error(body.error || 'Invalid login credentials');
      }
      memoryOwnerToken = typeof body.ownerToken === 'string' ? body.ownerToken : null;
      setOwnerNeedsClaim(false);
      return localSignInVerifiedOwner(memoryOwnerToken ?? undefined);
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
    return data;
  }, []);

  const claimOwnerAccess = useCallback(async (password: string) => {
    if (isSupabaseConfigured) {
      throw new Error('Owner setup is managed by Supabase Auth.');
    }
    const res = await fetch('/api/auth/owner-claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const body = (await res.json().catch(() => ({}))) as {
      error?: string;
      ownerToken?: string;
    };
    if (!res.ok) {
      if (res.status === 409) {
        setOwnerNeedsClaim(false);
      }
      throw new Error(body.error || 'Could not set owner password.');
    }
    memoryOwnerToken = typeof body.ownerToken === 'string' ? body.ownerToken : null;
    setOwnerNeedsClaim(false);
    return localSignInVerifiedOwner(memoryOwnerToken ?? undefined);
  }, []);

  const signInById = useCallback(async (loginId: string) => {
    if (!isSupabaseConfigured) {
      return localSignInById(loginId);
    }
    const res = await fetch(`${supabaseUrl}/functions/v1/login-by-id`, {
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

  const signInWithGoogle = useCallback(async () => {
    return firebaseSignInWithGoogle();
  }, []);

  const signOut = useCallback(async () => {
    memoryOwnerToken = null;
    await supabase.auth.signOut();
    setProfile(null);
  }, []);

  const uploadAvatar = useCallback(
    async (file: File): Promise<string | null> => {
      if (!profile) return null;
      const check = validateImageUpload(file);
      if (!check.ok) {
        console.warn(check.error);
        return null;
      }
      const filePath = `${profile.id}/${Date.now()}.${check.extension}`;

      const { error: upErr } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, { upsert: true, contentType: file.type || `image/${check.extension}` });
      if (upErr) {
        console.error('Avatar upload failed:', upErr.message);
        return null;
      }

      const { data: pub } = supabase.storage.from('avatars').getPublicUrl(filePath);
      const publicUrl = pub.publicUrl;
      if (!isSafeImageUrl(publicUrl)) {
        console.error('Avatar URL rejected');
        return null;
      }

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
      if (!isSupabaseConfigured && profileRef.current?.id === '10000000-0000-0000-0000-000000000001') {
        if (!memoryOwnerToken) {
          console.error('change_password failed: sign in again as owner first');
          return false;
        }
        const res = await fetch('/api/auth/owner-change', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${memoryOwnerToken}`,
          },
          body: JSON.stringify({ newPassword }),
        });
        if (!res.ok) {
          console.error('change_password failed:', res.status);
          return false;
        }
        return true;
      }
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        console.error('change_password failed:', error.message);
        return false;
      }
      return true;
    },
    [],
  );

  const changePasswordWithCurrent = useCallback(
    async (currentPassword: string, newPassword: string): Promise<{ ok: boolean; message: string }> => {
      if (newPassword.length < 6) {
        return { ok: false, message: 'New password must be at least 6 characters.' };
      }
      if (isSupabaseConfigured) {
        const { data: userData } = await supabase.auth.getUser();
        const email = userData.user?.email;
        if (!email) return { ok: false, message: 'Your session expired. Please sign in again.' };
        const { error: verifyError } = await supabase.auth.signInWithPassword({
          email,
          password: currentPassword,
        });
        if (verifyError) return { ok: false, message: 'Current password is incorrect.' };
      }
      const ok = await changePassword(newPassword);
      return ok
        ? { ok: true, message: 'Password updated.' }
        : { ok: false, message: 'Could not update password. Please try again.' };
    },
    [changePassword],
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
    async (updates: Partial<Pick<Profile, 'bio' | 'banner_design' | 'custom_status' | 'display_name' | 'quote' | 'profile_image_url' | 'pronouns' | 'location' | 'bg_design' | 'disable_doomsday_animations'>>): Promise<boolean> => {
      if (!profile) return false;
      if (
        updates.profile_image_url !== undefined &&
        updates.profile_image_url !== null &&
        !isSafeImageUrl(updates.profile_image_url)
      ) {
        return false;
      }
      if (updates.disable_doomsday_animations !== undefined) {
        try {
          if (updates.disable_doomsday_animations) {
            localStorage.setItem(`the-change-disable-doomsday-${profile.id}`, '1');
          } else {
            localStorage.removeItem(`the-change-disable-doomsday-${profile.id}`);
          }
        } catch {
          // Ignore storage error
        }
      }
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
      saveStoredChatBgId(profile.id, designId);
      setProfile((prev) => (prev ? { ...prev, bg_design: designId } : prev));
      const { error } = await supabase
        .from('profiles')
        .update({ bg_design: designId })
        .eq('id', profile.id);
      if (error) {
        console.error('Background design update failed:', error.message);
        return false;
      }
      return true;
    },
    [profile],
  );

  const recordMessageSentForDopes = useCallback(async () => {
    const current = profileRef.current;
    if (!current) return { nextCount: 0, dopes: 0, earnedBonus: false };
    const result = recordSentMessageReward(
      current.sent_messages_count ?? 0,
      current.dopes ?? 0,
    );
    const updated: Profile = {
      ...current,
      sent_messages_count: result.nextCount,
      dopes: result.dopes,
    };
    profileRef.current = updated;
    setProfile(updated);
    await supabase
      .from('profiles')
      .update({ sent_messages_count: result.nextCount, dopes: result.dopes })
      .eq('id', current.id);
    return result;
  }, []);

  const buyOrToggleDesign = useCallback(async (designId: string) => {
    const current = profileRef.current;
    if (!current) {
      return { ok: false, message: 'Sign in first.', tone: 'error' as const };
    }
    const action = applyDesignAction(
      {
        dopes: current.dopes ?? 0,
        sentMessagesCount: current.sent_messages_count ?? 0,
        ownedDesigns: current.owned_designs ?? [],
        equippedDesignId: current.equipped_design_id ?? null,
        equippedIslandId: current.equipped_island_id ?? null,
        equippedNameplateId: current.equipped_nameplate_id ?? null,
      },
      designId,
      hasUnlimitedDopes(current),
    );
    if (!action.ok) {
      return { ok: false, message: action.message, tone: action.tone };
    }
    const nextIslandId = action.nextState.equippedIslandId ?? null;
    const nextNameplateId = action.nextState.equippedNameplateId ?? null;
    const updated: Profile = {
      ...current,
      dopes: action.nextState.dopes,
      owned_designs: action.nextState.ownedDesigns,
      equipped_design_id: action.nextState.equippedDesignId,
      equipped_island_id: nextIslandId,
      equipped_nameplate_id: nextNameplateId,
    };
    profileRef.current = updated;
    setProfile(updated);
    try {
      if (nextIslandId) {
        localStorage.setItem(`the-change-equipped-island-${current.id}`, nextIslandId);
      } else {
        localStorage.removeItem(`the-change-equipped-island-${current.id}`);
      }
      if (nextNameplateId) {
        localStorage.setItem(`the-change-equipped-nameplate-${current.id}`, nextNameplateId);
      } else {
        localStorage.removeItem(`the-change-equipped-nameplate-${current.id}`);
      }
    } catch {
      // Ignore storage error
    }
    const { error } = await supabase
      .from('profiles')
      .update({
        dopes: action.nextState.dopes,
        owned_designs: action.nextState.ownedDesigns,
        equipped_design_id: action.nextState.equippedDesignId,
        equipped_island_id: nextIslandId,
        equipped_nameplate_id: nextNameplateId,
      })
      .eq('id', current.id);
    if (error) {
      await supabase
        .from('profiles')
        .update({
          dopes: action.nextState.dopes,
          owned_designs: action.nextState.ownedDesigns,
          equipped_design_id: action.nextState.equippedDesignId,
        })
        .eq('id', current.id);
    }
    return { ok: true, message: action.message, tone: action.tone };
  }, []);

  const giftDopes = useCallback(
    async (recipientId: string, amount: number): Promise<{ ok: boolean; message: string }> => {
      const current = profileRef.current;
      if (!current) {
        return { ok: false, message: 'Sign in first.' };
      }
      const { data, error } = await supabase.rpc('gift_dopes', {
        p_recipient_id: recipientId,
        p_amount: amount,
      });
      if (error) {
        return { ok: false, message: error.message || 'Could not gift Dopes.' };
      }
      const payload = data as { message?: string; sender?: Profile } | null;
      if (payload?.sender) {
        const nextProf = { ...current, ...payload.sender };
        profileRef.current = nextProf;
        setProfile(nextProf);
      } else {
        const refreshed = await loadProfile(current.id);
        if (refreshed) {
          profileRef.current = refreshed;
          setProfile(refreshed);
        }
      }
      return { ok: true, message: payload?.message || `Gifted ${amount} Dopes!` };
    },
    [loadProfile],
  );

  const setUserRole = useCallback(
    async (
      targetUserId: string,
      opts: { permanentOwner?: boolean; modDurationMinutes?: number | null },
    ): Promise<{ ok: boolean; message?: string; profile?: Profile }> => {
      const { data, error } = await supabase.rpc('set_user_role', {
        p_target_user_id: targetUserId,
        p_permanent_owner: opts.permanentOwner,
        p_mod_duration_minutes: opts.modDurationMinutes,
      });
      if (error) {
        return { ok: false, message: error.message || 'Could not update role.' };
      }
      return { ok: true, profile: data as Profile };
    },
    [],
  );

  const fetchAllProfiles = useCallback(async (): Promise<Profile[]> => {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, display_name, avatar_url, status, custom_status, dopes, equipped_design_id, equipped_nameplate_id, is_permanent_owner, mod_expires_at, created_at')
      .order('username');
    if (error) {
      console.error('Failed to load profiles:', error.message);
      return [];
    }
    return (data as Profile[]) || [];
  }, []);

  return {
    session,
    profile,
    loading,
    ownerNeedsClaim,
    signUp,
    signIn,
    signInWithGoogle,
    claimOwnerAccess,
    signInById,
    signOut,
    uploadAvatar,
    changeUsername,
    changePassword,
    changePasswordWithCurrent,
    changeDisplayName,
    updateStatus,
    updateProfile,
    updateBannerDesign,
    updateBgDesign,
    recordMessageSentForDopes,
    buyOrToggleDesign,
    giftDopes,
    setUserRole,
    fetchAllProfiles,
  };
}
