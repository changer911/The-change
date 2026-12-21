export interface StickerRenderCtx {
  /** Returns a globally unique SVG element id scoped to this sticker instance */
  g: (name: string) => string;
  /** Returns `url(#<scoped-id>)` for fills/strokes */
  u: (name: string) => string;
}

export function createStickerCtx(uid: string): StickerRenderCtx {
  const safe = uid.replace(/[^a-zA-Z0-9_-]/g, '');
  const g = (name: string) => `stk-${safe}-${name}`;
  return { g, u: (name: string) => `url(#${g(name)})` };
}
