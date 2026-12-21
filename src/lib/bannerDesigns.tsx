import type React from 'react';

export interface BannerDesign {
  id: string;
  name: string;
  css: React.CSSProperties;
  preview: React.CSSProperties;
}

const sceneBeach: React.CSSProperties = {
  background: 'linear-gradient(180deg, #87ceeb 0%, #87ceeb 40%, #f0d894 40%, #e8c878 55%, #2ec4b6 55%, #1a9a8a 100%)',
};

const sceneSunset: React.CSSProperties = {
  background: 'linear-gradient(180deg, #1a1a2e 0%, #6b2d5c 20%, #e34a4a 40%, #f7931e 55%, #ffc857 70%, #ffe5b4 100%)',
};

const sceneSunshine: React.CSSProperties = {
  background: 'radial-gradient(circle at 50% 30%, #fef08a 0%, #fbbf24 15%, #f59e0b 30%, #fbbf24 50%, #87ceeb 70%, #38bdf8 100%)',
};

const sceneOcean: React.CSSProperties = {
  background: 'linear-gradient(180deg, #0c4a6e 0%, #0284c7 20%, #0ea5e9 35%, #38bdf8 50%, #7dd3fc 65%, #e0f2fe 100%)',
};

const sceneForest: React.CSSProperties = {
  background: 'linear-gradient(180deg, #064e3b 0%, #065f46 25%, #047857 50%, #065f46 75%, #064e3b 100%)',
};

const sceneNightSky: React.CSSProperties = {
  background: 'linear-gradient(180deg, #020617 0%, #0f172a 30%, #1e1b4b 60%, #312e81 100%)',
};

const sceneAurora: React.CSSProperties = {
  background: 'linear-gradient(180deg, #020617 0%, #064e3b 20%, #06b6d4 40%, #10b981 55%, #8b5cf6 75%, #0f172a 100%)',
};

const sceneDesert: React.CSSProperties = {
  background: 'linear-gradient(180deg, #fde68a 0%, #fbbf24 25%, #f59e0b 45%, #d97706 60%, #b45309 80%, #78350f 100%)',
};

const sceneCherry: React.CSSProperties = {
  background: 'linear-gradient(180deg, #fce7f3 0%, #fbcfe8 20%, #f9a8d4 40%, #f472b6 60%, #ec4899 80%, #be185d 100%)',
};

const sceneLavender: React.CSSProperties = {
  background: 'linear-gradient(180deg, #ede9fe 0%, #ddd6fe 20%, #c4b5fd 40%, #a78bfa 60%, #8b5cf6 80%, #7c3aed 100%)',
};

const sceneCoral: React.CSSProperties = {
  background: 'linear-gradient(180deg, #fff1f2 0%, #fecdd3 20%, #fda4af 40%, #fb7185 60%, #f43f5e 80%, #e11d48 100%)',
};

const sceneMint: React.CSSProperties = {
  background: 'linear-gradient(180deg, #ecfdf5 0%, #d1fae5 20%, #a7f3d0 40%, #6ee7b7 60%, #34d399 80%, #10b981 100%)',
};

const sceneStorm: React.CSSProperties = {
  background: 'linear-gradient(180deg, #0f172a 0%, #1e293b 25%, #334155 50%, #475569 75%, #64748b 100%)',
};

const sceneFire: React.CSSProperties = {
  background: 'linear-gradient(180deg, #18181b 0%, #7c2d12 20%, #dc2626 40%, #f97316 60%, #fbbf24 80%, #fde047 100%)',
};

const sceneGalaxy: React.CSSProperties = {
  background: 'linear-gradient(135deg, #020617 0%, #1e1b4b 25%, #4338ca 50%, #7c3aed 75%, #c026d3 100%)',
};

const sceneRainbow: React.CSSProperties = {
  background: 'linear-gradient(135deg, #ef4444 0%, #f97316 15%, #eab308 30%, #22c55e 45%, #06b6d4 60%, #3b82f6 75%, #8b5cf6 100%)',
};

const sceneTropical: React.CSSProperties = {
  background: 'linear-gradient(180deg, #06b6d4 0%, #0ea5e9 30%, #38bdf8 50%, #67e8f9 70%, #a7f3d0 100%)',
};

const sceneIce: React.CSSProperties = {
  background: 'linear-gradient(180deg, #e0f2fe 0%, #bae6fd 20%, #7dd3fc 40%, #38bdf8 60%, #0ea5e9 80%, #0284c7 100%)',
};

const sceneMidnight: React.CSSProperties = {
  background: 'linear-gradient(180deg, #0f172a 0%, #1e293b 30%, #334155 60%, #475569 100%)',
};

const sceneSpring: React.CSSProperties = {
  background: 'linear-gradient(180deg, #fef3c7 0%, #fde68a 20%, #d9f99d 40%, #86efac 60%, #4ade80 80%, #22c55e 100%)',
};

const sceneGold: React.CSSProperties = {
  background: 'linear-gradient(180deg, #422006 0%, #a16207 25%, #eab308 50%, #fde047 75%, #fef08a 100%)',
};

const sceneCrimson: React.CSSProperties = {
  background: 'linear-gradient(180deg, #450a0a 0%, #991b1b 25%, #dc2626 50%, #f87171 75%, #fca5a5 100%)',
};

const scenePeach: React.CSSProperties = {
  background: 'linear-gradient(180deg, #fff7ed 0%, #fed7aa 20%, #fdba74 40%, #fb923c 60%, #ea580c 80%, #9a3412 100%)',
};

const sceneDenim: React.CSSProperties = {
  background: 'linear-gradient(180deg, #172554 0%, #1e40af 25%, #3b82f6 50%, #60a5fa 75%, #bfdbfe 100%)',
};

const scenePlum: React.CSSProperties = {
  background: 'linear-gradient(180deg, #3b0764 0%, #6b21a8 25%, #c026d3 50%, #e879f9 75%, #f5d0fe 100%)',
};

const sceneOlive: React.CSSProperties = {
  background: 'linear-gradient(180deg, #1a2e05 0%, #3f6212 25%, #84cc16 50%, #bef264 75%, #d9f99d 100%)',
};

const sceneSlate: React.CSSProperties = {
  background: 'linear-gradient(180deg, #020617 0%, #1e293b 30%, #64748b 60%, #f1f5f9 100%)',
};

const sceneNeon: React.CSSProperties = {
  background: 'linear-gradient(135deg, #0a0a0a 0%, #1a1a2e 25%, #16213e 50%, #0f3460 75%, #e94560 100%)',
};

const sceneMagma: React.CSSProperties = {
  background: 'linear-gradient(135deg, #18181b 0%, #7c2d12 30%, #dc2626 60%, #fbbf24 100%)',
};

const sceneMono: React.CSSProperties = {
  background: 'linear-gradient(135deg, #000000 0%, #262626 30%, #525252 60%, #a3a3a3 100%)',
};

const sceneSand: React.CSSProperties = {
  background: 'linear-gradient(135deg, #44403c 0%, #78716c 30%, #a8a29e 60%, #d6d3d1 100%)',
};

export const BANNER_DESIGNS: BannerDesign[] = [
  { id: 'beach', name: 'Beach', css: sceneBeach, preview: sceneBeach },
  { id: 'sunset', name: 'Sunset', css: sceneSunset, preview: sceneSunset },
  { id: 'sunshine', name: 'Sunshine', css: sceneSunshine, preview: sceneSunshine },
  { id: 'ocean', name: 'Ocean', css: sceneOcean, preview: sceneOcean },
  { id: 'forest', name: 'Forest', css: sceneForest, preview: sceneForest },
  { id: 'night-sky', name: 'Night Sky', css: sceneNightSky, preview: sceneNightSky },
  { id: 'desert', name: 'Desert', css: sceneDesert, preview: sceneDesert },
  { id: 'cherry', name: 'Cherry Blossom', css: sceneCherry, preview: sceneCherry },
  { id: 'aurora', name: 'Aurora', css: sceneAurora, preview: sceneAurora },
  { id: 'lavender', name: 'Lavender', css: sceneLavender, preview: sceneLavender },
  { id: 'coral', name: 'Coral', css: sceneCoral, preview: sceneCoral },
  { id: 'mint', name: 'Mint', css: sceneMint, preview: sceneMint },
  { id: 'storm', name: 'Storm', css: sceneStorm, preview: sceneStorm },
  { id: 'fire', name: 'Fire', css: sceneFire, preview: sceneFire },
  { id: 'galaxy', name: 'Galaxy', css: sceneGalaxy, preview: sceneGalaxy },
  { id: 'rainbow', name: 'Rainbow', css: sceneRainbow, preview: sceneRainbow },
  { id: 'tropical', name: 'Tropical', css: sceneTropical, preview: sceneTropical },
  { id: 'ice', name: 'Ice', css: sceneIce, preview: sceneIce },
  { id: 'midnight', name: 'Midnight', css: sceneMidnight, preview: sceneMidnight },
  { id: 'spring', name: 'Spring Meadow', css: sceneSpring, preview: sceneSpring },
  { id: 'gold', name: 'Gold', css: sceneGold, preview: sceneGold },
  { id: 'crimson', name: 'Crimson', css: sceneCrimson, preview: sceneCrimson },
  { id: 'peach', name: 'Peach', css: scenePeach, preview: scenePeach },
  { id: 'denim', name: 'Denim', css: sceneDenim, preview: sceneDenim },
  { id: 'plum', name: 'Plum', css: scenePlum, preview: scenePlum },
  { id: 'olive', name: 'Olive', css: sceneOlive, preview: sceneOlive },
  { id: 'slate', name: 'Slate', css: sceneSlate, preview: sceneSlate },
  { id: 'neon', name: 'Neon', css: sceneNeon, preview: sceneNeon },
  { id: 'magma', name: 'Magma', css: sceneMagma, preview: sceneMagma },
  { id: 'mono', name: 'Mono', css: sceneMono, preview: sceneMono },
  { id: 'sand', name: 'Sand', css: sceneSand, preview: sceneSand },
];

export const DEFAULT_BANNER_ID = 'beach';

export function getBannerStyle(bannerDesign: string | null): React.CSSProperties {
  if (!bannerDesign) return BANNER_DESIGNS[0].css;
  const design = BANNER_DESIGNS.find((d) => d.id === bannerDesign);
  return design ? design.css : BANNER_DESIGNS[0].css;
}
