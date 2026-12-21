import type { Profile, Room } from './types.ts';

export const GENERAL_ROOM_ID = '00000000-0000-0000-0000-000000000001';
export const PRIMARY_OWNER_USERNAME = 'owner';
export const LEGACY_MOD_USERNAMES = ['U00T', 'ZR2', 'Prygz_24', 'evaanpoops67'];

export type RoleProfileLike = Pick<
  Profile,
  'id' | 'username' | 'is_permanent_owner' | 'mod_expires_at'
>;

export function isPrimaryOwnerUsername(username: string | null | undefined): boolean {
  if (!username) return false;
  return username.trim().toLowerCase() === PRIMARY_OWNER_USERNAME;
}

export function isLegacyModUsername(username: string | null | undefined): boolean {
  if (!username) return false;
  const lower = username.trim().toLowerCase();
  return LEGACY_MOD_USERNAMES.some((m) => m.toLowerCase() === lower);
}

/**
 * Full Owner privileges (primary 'owner' OR permanently promoted by an Owner).
 */
export function isOwnerProfile(
  profile: Pick<Profile, 'username' | 'is_permanent_owner'> | null | undefined,
): boolean {
  if (!profile) return false;
  return isPrimaryOwnerUsername(profile.username) || profile.is_permanent_owner === true;
}

export function getTimedModRemainingMs(
  profile: Pick<Profile, 'mod_expires_at'> | null | undefined,
  nowMs = Date.now(),
): number {
  if (!profile?.mod_expires_at) return 0;
  const expMs = Date.parse(profile.mod_expires_at);
  if (!Number.isFinite(expMs)) return 0;
  return Math.max(0, expMs - nowMs);
}

export function isTimedModActive(
  profile: Pick<Profile, 'mod_expires_at'> | null | undefined,
  nowMs = Date.now(),
): boolean {
  return getTimedModRemainingMs(profile, nowMs) > 0;
}

/**
 * Moderation rights (delete messages in chat) belong to Owners, active Timed Mods, and legacy named mods.
 * Timed Mods do NOT receive unlimited Dopes, "All Created Rooms" access, or permission to delete others' rooms.
 */
export function canModerateChat(
  profile: Pick<Profile, 'username' | 'is_permanent_owner' | 'mod_expires_at'> | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!profile) return false;
  return (
    isOwnerProfile(profile) ||
    isTimedModActive(profile, nowMs) ||
    isLegacyModUsername(profile.username)
  );
}

export function hasUnlimitedDopes(
  profile: Pick<Profile, 'username' | 'is_permanent_owner'> | null | undefined,
): boolean {
  return isOwnerProfile(profile);
}

export function canAccessAllRooms(
  profile: Pick<Profile, 'username' | 'is_permanent_owner'> | null | undefined,
): boolean {
  return isOwnerProfile(profile);
}

export function canManageRoles(
  profile: Pick<Profile, 'username' | 'is_permanent_owner'> | null | undefined,
): boolean {
  return isOwnerProfile(profile);
}

export function canScheduleAdminAbuse(
  profile: Pick<Profile, 'username' | 'is_permanent_owner'> | null | undefined,
): boolean {
  return isOwnerProfile(profile);
}

/**
 * A user who created a room can delete it; Owners can delete ANY created room.
 * Other users (including Timed Mods) cannot delete someone else's room.
 * The built-in General room is protected as the app default.
 */
export function canDeleteRoom(
  profile: Pick<Profile, 'id' | 'username' | 'is_permanent_owner'> | null | undefined,
  room: Pick<Room, 'id' | 'owner_id'> | null | undefined,
): boolean {
  if (!profile || !room) return false;
  if (room.id === GENERAL_ROOM_ID) return false;
  if (isOwnerProfile(profile)) return true;
  return room.owner_id !== null && room.owner_id === profile.id;
}

export function formatModRemaining(remainingMs: number): string {
  if (remainingMs <= 0) return 'Expired';
  const totalMinutes = Math.ceil(remainingMs / 60_000);
  if (totalMinutes < 60) {
    return `${totalMinutes}m left`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours < 24) {
    return mins > 0 ? `${hours}h ${mins}m left` : `${hours}h left`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}d ${remHours}h left` : `${days}d left`;
}

export type ProfileRoleKind =
  | 'primary-owner'
  | 'permanent-owner'
  | 'timed-mod'
  | 'legacy-mod'
  | 'member';

export function getRoleBadge(
  profile: Pick<Profile, 'username' | 'is_permanent_owner' | 'mod_expires_at'> | null | undefined,
  nowMs = Date.now(),
): { kind: ProfileRoleKind; label: string } {
  if (!profile) return { kind: 'member', label: 'Member' };
  if (isPrimaryOwnerUsername(profile.username)) {
    return { kind: 'primary-owner', label: 'Owner' };
  }
  if (profile.is_permanent_owner === true) {
    return { kind: 'permanent-owner', label: 'Owner' };
  }
  const remMs = getTimedModRemainingMs(profile, nowMs);
  if (remMs > 0) {
    return { kind: 'timed-mod', label: `Mod · ${formatModRemaining(remMs)}` };
  }
  if (isLegacyModUsername(profile.username)) {
    return { kind: 'legacy-mod', label: 'Mod' };
  }
  return { kind: 'member', label: 'Member' };
}
