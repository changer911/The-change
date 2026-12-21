import type React from 'react';
import { isSafeImageUrl } from './security';

export const DEFAULT_CHAT_BG_ID = 'default';
export const DEFAULT_CHAT_BG_IMAGE_URL =
  'https://images5.alphacoders.com/141/1415592.png';

export function getChatBgStorageKey(profileId?: string | null): string {
  return profileId ? `chat-bg:${profileId}` : 'chat-bg';
}

export function isSafeCustomBgUrl(rawUrl: string): boolean {
  return isSafeImageUrl(rawUrl);
}

export function isValidBgId(
  id: string | null | undefined,
  knownPresetIds?: ReadonlySet<string>,
): id is string {
  if (!id || typeof id !== 'string') return false;
  const trimmed = id.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('custom:')) {
    return isSafeCustomBgUrl(trimmed.slice(7));
  }
  if (knownPresetIds && knownPresetIds.size > 0) {
    return knownPresetIds.has(trimmed);
  }
  return true;
}

export function loadStoredChatBgId(
  profileId?: string | null,
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined' ? window.localStorage : null,
): string | null {
  if (!storage) return null;
  try {
    const key = getChatBgStorageKey(profileId);
    const value = storage.getItem(key);
    return value && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

export function saveStoredChatBgId(
  profileId: string | null | undefined,
  bgId: string,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null,
): void {
  if (!storage) return;
  try {
    storage.setItem(getChatBgStorageKey(profileId), bgId);
  } catch {
    // ignore storage quota errors
  }
}

export function resolveChatBgId(options: {
  profileBgDesign?: string | null;
  storedBgId?: string | null;
  knownPresetIds?: ReadonlySet<string>;
}): string {
  const { profileBgDesign, storedBgId, knownPresetIds } = options;

  if (isValidBgId(storedBgId, knownPresetIds)) {
    return storedBgId;
  }

  if (isValidBgId(profileBgDesign, knownPresetIds)) {
    return profileBgDesign;
  }

  return DEFAULT_CHAT_BG_ID;
}

export function buildCustomChatBgStyle(customId: string): React.CSSProperties {
  const rawUrl = customId.startsWith('custom:') ? customId.slice(7).trim() : customId.trim();
  const safeUrl = isSafeCustomBgUrl(rawUrl)
    ? encodeURI(rawUrl).replace(/"/g, '%22')
    : DEFAULT_CHAT_BG_IMAGE_URL;

  return {
    backgroundColor: '#1a1003',
    backgroundImage: `linear-gradient(rgba(10, 18, 12, 0.42), rgba(10, 18, 12, 0.52)), url("${safeUrl}")`,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
  };
}
