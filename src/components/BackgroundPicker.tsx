import type React from 'react';
import { useState, useEffect } from 'react';
import { Palette, Check, X, Link2 } from 'lucide-react';
import { buildCustomChatBgStyle, isSafeCustomBgUrl } from '@/lib/chatBackground';

export interface ChatBackground {
  id: string;
  name: string;
  style: React.CSSProperties;
  preview: React.CSSProperties;
}

export const BACKGROUNDS: ChatBackground[] = [
  {
    id: 'default',
    name: 'Doomsday',
    style: {
      backgroundColor: '#09140d',
      backgroundImage:
        'linear-gradient(rgba(6, 16, 10, 0.42), rgba(6, 16, 10, 0.52)), url("https://images5.alphacoders.com/141/1415592.png")',
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundRepeat: 'no-repeat',
    },
    preview: {
      backgroundColor: '#09140d',
      backgroundImage:
        'url("https://images5.alphacoders.com/141/1415592.png")',
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    },
  },
  {
    id: 'diwali-specials',
    name: 'Diwali specials',
    style: {
      backgroundColor: '#1a1003',
      backgroundImage:
        'linear-gradient(rgba(26, 16, 3, 0.52), rgba(26, 16, 3, 0.62)), url("https://images.pexels.com/photos/4078516/pexels-photo-4078516.jpeg"), radial-gradient(at 20% 20%, rgba(217, 119, 6, 0.28) 0px, transparent 55%), radial-gradient(at 80% 80%, rgba(180, 83, 9, 0.25) 0px, transparent 55%)',
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundRepeat: 'no-repeat',
    },
    preview: {
      backgroundColor: '#2a1a05',
      backgroundImage:
        'url("https://images.pexels.com/photos/4078516/pexels-photo-4078516.jpeg"), radial-gradient(circle at 50% 40%, #d97706 0%, #451a03 70%)',
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    },
  },
  {
  id: 'misty-mountains',
  name: 'Misty Mountains',
  style: {
    backgroundImage: 'url("https://images.unsplash.com/photo-1506744038136-46273834b3fb")', // Replace with your image URL or local path
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
  },
  preview: {
    backgroundImage: 'url("https://images.unsplash.com/photo-1506744038136-46273834b3fb")', // Replace with your image URL or local path
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  },
},
  {
  id: 'car',
  name: 'car',
  style: {
    backgroundImage: 'url("https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?auto=format&fit=crop&w=1920&q=80")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
  },
  preview: {
    backgroundImage: 'url("https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?auto=format&fit=crop&w=400&q=80")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  },
},
  {
    id: 'dots',
    name: 'Dotted',
    style: {
      backgroundColor: '#0e1628',
      backgroundImage: 'radial-gradient(rgba(148,163,184,0.07) 1px, transparent 1px)',
      backgroundSize: '22px 22px',
    },
    preview: {
      backgroundColor: '#0e1628',
      backgroundImage: 'radial-gradient(rgba(148,163,184,0.15) 1px, transparent 1px)',
      backgroundSize: '10px 10px',
    },
  },
  {
    id: 'grid',
    name: 'Grid',
    style: {
      backgroundColor: '#0d1117',
      backgroundImage:
        'linear-gradient(rgba(148,163,184,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.05) 1px, transparent 1px)',
      backgroundSize: '28px 28px',
    },
    preview: {
      backgroundColor: '#0d1117',
      backgroundImage:
        'linear-gradient(rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.12) 1px, transparent 1px)',
      backgroundSize: '12px 12px',
    },
  },
  {
    id: 'mesh',
    name: 'Mesh',
    style: {
      backgroundColor: '#101626',
      backgroundImage:
        'radial-gradient(at 0% 0%, rgba(56,189,248,0.12) 0px, transparent 50%), radial-gradient(at 100% 0%, rgba(244,114,182,0.08) 0px, transparent 50%), radial-gradient(at 50% 100%, rgba(52,211,153,0.10) 0px, transparent 50%)',
    },
    preview: {
      backgroundColor: '#101626',
      backgroundImage:
        'radial-gradient(at 0% 0%, rgba(56,189,248,0.25) 0px, transparent 50%), radial-gradient(at 100% 0%, rgba(244,114,182,0.2) 0px, transparent 50%), radial-gradient(at 50% 100%, rgba(52,211,153,0.2) 0px, transparent 50%)',
    },
  },
  {
  id: 'anime-heroes',
  name: 'Anime Heroes',
  style: {
    backgroundImage: 'url("https://images5.alphacoders.com/118/thumb-1920-1184726.jpg")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
  },
  preview: {
    backgroundImage: 'url("https://images5.alphacoders.com/118/thumb-1920-1184726.jpg")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  },
},
  {
  id: 'avengers',
  name: 'The Avengers',
  style: {
    backgroundImage: 'url("https://images3.alphacoders.com/605/thumb-1920-605986.jpg")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
  },
  preview: {
    backgroundImage: 'url("https://images3.alphacoders.com/605/thumb-1920-605986.jpg")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  },
},
  {
  id: 'space-astronomy',
  name: 'Space Nebula',
  style: {
    backgroundImage: 'url("https://cdn.mos.cms.futurecdn.net/mu3VH8Sib9nRMZYPEueNqS-1920-80.jpg")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
  },
  preview: {
    backgroundImage: 'url("https://cdn.mos.cms.futurecdn.net/mu3VH8Sib9nRMZYPEueNqS-1920-80.jpg")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  },
},
  {
  id: 'halloween-special',
  name: 'Halloween Special',
  style: {
    backgroundImage: 'url("https://4kwallpapers.com/images/wallpapers/haunted-halloween-2880x1800-19266.jpg")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
  },
  preview: {
    backgroundImage: 'url("https://4kwallpapers.com/images/wallpapers/haunted-halloween-2880x1800-19266.jpg")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  },
},
  {
  id: 'doctor-doom',
  name: 'Doctor Doom',
  style: {
    backgroundImage: 'url("https://images4.alphacoders.com/178/thumb-1920-178848.jpg")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
  },
  preview: {
    backgroundImage: 'url("https://images4.alphacoders.com/178/thumb-1920-178848.jpg")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  },
},
  {
  id: 'spiderman',
  name: 'Spider-Man',
  style: {
    backgroundImage: 'url("https://images5.alphacoders.com/140/thumb-1920-1408334.jpg")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
  },
  preview: {
    backgroundImage: 'url("https://images5.alphacoders.com/140/thumb-1920-1408334.jpg")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  },
},
  {
    id: 'emerald',
    name: 'Emerald',
    style: {
      backgroundColor: '#0a1a14',
      backgroundImage:
        'radial-gradient(at 20% 80%, rgba(16,185,129,0.12) 0px, transparent 50%), radial-gradient(at 80% 20%, rgba(5,150,105,0.10) 0px, transparent 50%)',
    },
    preview: {
      backgroundColor: '#0a1a14',
      backgroundImage:
        'radial-gradient(at 20% 80%, rgba(16,185,129,0.25) 0px, transparent 50%), radial-gradient(at 80% 20%, rgba(5,150,105,0.2) 0px, transparent 50%)',
    },
  },
  {
  id: 'minecraft',
  name: 'Minecraft Landscape',
  style: {
    backgroundImage: 'url("https://i.redd.it/1t9tq02ve1mg1.png")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
  },
  preview: {
    backgroundImage: 'url("https://i.redd.it/1t9tq02ve1mg1.png")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  },
},
  {
  id: 'luxury-watches',
  name: 'Luxury Watch Collection',
  style: {
    backgroundImage: 'url("https://cdn.shopify.com/s/files/1/0896/0009/8591/files/vastu-watch-colors-hero-flat-lay.png?v=1781709820")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
  },
  preview: {
    backgroundImage: 'url("https://cdn.shopify.com/s/files/1/0896/0009/8591/files/vastu-watch-colors-hero-flat-lay.png?v=1781709820")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  },
},
  {
    id: 'slate',
    name: 'Slate',
    style: {
      backgroundColor: '#1e293b',
      backgroundImage: 'linear-gradient(180deg, #1e293b 0%, #334155 100%)',
    },
    preview: {
      backgroundColor: '#1e293b',
      backgroundImage: 'linear-gradient(180deg, #1e293b 0%, #475569 100%)',
    },
  },
  {
    id: 'charcoal',
    name: 'Charcoal',
    style: {
      backgroundColor: '#18181b',
      backgroundImage: 'linear-gradient(180deg, #18181b 0%, #27272a 100%)',
    },
    preview: {
      backgroundColor: '#18181b',
      backgroundImage: 'linear-gradient(180deg, #18181b 0%, #3f3f46 100%)',
    },
  },
  {
    id: 'diagonal',
    name: 'Diagonal',
    style: {
      backgroundColor: '#0e1628',
      backgroundImage: 'repeating-linear-gradient(45deg, rgba(56,189,248,0.04) 0px, rgba(56,189,248,0.04) 2px, transparent 2px, transparent 12px)',
    },
    preview: {
      backgroundColor: '#0e1628',
      backgroundImage: 'repeating-linear-gradient(45deg, rgba(56,189,248,0.12) 0px, rgba(56,189,248,0.12) 2px, transparent 2px, transparent 8px)',
    },
  },
  {
    id: 'honeycomb',
    name: 'Honeycomb',
    style: {
      backgroundColor: '#0d1117',
      backgroundImage:
        'radial-gradient(circle at 50% 50%, rgba(148,163,184,0.06) 2px, transparent 3px), radial-gradient(circle at 0% 50%, rgba(148,163,184,0.06) 2px, transparent 3px), radial-gradient(circle at 100% 50%, rgba(148,163,184,0.06) 2px, transparent 3px)',
      backgroundSize: '20px 35px',
    },
    preview: {
      backgroundColor: '#0d1117',
      backgroundImage:
        'radial-gradient(circle at 50% 50%, rgba(148,163,184,0.15) 2px, transparent 3px), radial-gradient(circle at 0% 50%, rgba(148,163,184,0.15) 2px, transparent 3px)',
      backgroundSize: '10px 17px',
    },
  },
  {
    id: 'topo',
    name: 'Topographic',
    style: {
      backgroundColor: '#0c1420',
      backgroundImage:
        'radial-gradient(ellipse at 30% 40%, rgba(56,189,248,0.06) 0%, transparent 40%), radial-gradient(ellipse at 70% 60%, rgba(52,211,153,0.05) 0%, transparent 40%)',
    },
    preview: {
      backgroundColor: '#0c1420',
      backgroundImage:
        'radial-gradient(ellipse at 30% 40%, rgba(56,189,248,0.15) 0%, transparent 40%), radial-gradient(ellipse at 70% 60%, rgba(52,211,153,0.12) 0%, transparent 40%)',
    },
  },
  {
    id: 'aurora2',
    name: 'Northern Lights',
    style: {
      backgroundColor: '#051020',
      backgroundImage:
        'linear-gradient(180deg, rgba(16,185,129,0.08) 0%, transparent 40%), linear-gradient(180deg, rgba(99,102,241,0.06) 20%, transparent 50%), linear-gradient(180deg, rgba(34,211,238,0.05) 30%, transparent 60%)',
    },
    preview: {
      backgroundColor: '#051020',
      backgroundImage:
        'linear-gradient(180deg, rgba(16,185,129,0.2) 0%, transparent 40%), linear-gradient(180deg, rgba(99,102,241,0.15) 20%, transparent 50%)',
    },
  },
  {
    id: 'circuit',
    name: 'Circuit',
    style: {
      backgroundColor: '#0a0e1a',
      backgroundImage:
        'linear-gradient(90deg, rgba(56,189,248,0.04) 1px, transparent 1px), linear-gradient(rgba(56,189,248,0.04) 1px, transparent 1px), radial-gradient(circle at 50% 50%, rgba(56,189,248,0.03) 2px, transparent 3px)',
      backgroundSize: '30px 30px, 30px 30px, 60px 60px',
    },
    preview: {
      backgroundColor: '#0a0e1a',
      backgroundImage:
        'linear-gradient(90deg, rgba(56,189,248,0.12) 1px, transparent 1px), linear-gradient(rgba(56,189,248,0.12) 1px, transparent 1px)',
      backgroundSize: '12px 12px',
    },
  },
  {
    id: 'gradient-purple',
    name: 'Twilight',
    style: {
      backgroundColor: '#0f0a1e',
      backgroundImage: 'linear-gradient(135deg, #0f0a1e 0%, #1e1b4b 40%, #312e81 100%)',
    },
    preview: {
      backgroundColor: '#0f0a1e',
      backgroundImage: 'linear-gradient(135deg, #0f0a1e 0%, #312e81 100%)',
    },
  },
  {
    id: 'gradient-teal',
    name: 'Deep Sea',
    style: {
      backgroundColor: '#042f2e',
      backgroundImage: 'linear-gradient(135deg, #042f2e 0%, #0f766e 40%, #115e59 100%)',
    },
    preview: {
      backgroundColor: '#042f2e',
      backgroundImage: 'linear-gradient(135deg, #042f2e 0%, #0f766e 100%)',
    },
  },
  {
    id: 'gradient-rose',
    name: 'Wine',
    style: {
      backgroundColor: '#1a0a14',
      backgroundImage: 'linear-gradient(135deg, #1a0a14 0%, #4c0519 40%, #881337 100%)',
    },
    preview: {
      backgroundColor: '#1a0a14',
      backgroundImage: 'linear-gradient(135deg, #1a0a14 0%, #881337 100%)',
    },
  },
  {
    id: 'gradient-amber',
    name: 'Bronze',
    style: {
      backgroundColor: '#1c1208',
      backgroundImage: 'linear-gradient(135deg, #1c1208 0%, #422006 40%, #78350f 100%)',
    },
    preview: {
      backgroundColor: '#1c1208',
      backgroundImage: 'linear-gradient(135deg, #1c1208 0%, #78350f 100%)',
    },
  },
  {
    id: 'stars',
    name: 'Starfield',
    style: {
      backgroundColor: '#0a0a1a',
      backgroundImage:
        'radial-gradient(1px 1px at 20% 30%, rgba(255,255,255,0.15), transparent), radial-gradient(1px 1px at 60% 70%, rgba(255,255,255,0.12), transparent), radial-gradient(1px 1px at 80% 20%, rgba(255,255,255,0.1), transparent), radial-gradient(1px 1px at 40% 80%, rgba(255,255,255,0.08), transparent), radial-gradient(1px 1px at 10% 60%, rgba(255,255,255,0.06), transparent)',
      backgroundSize: '200px 200px',
    },
    preview: {
      backgroundColor: '#0a0a1a',
      backgroundImage:
        'radial-gradient(1px 1px at 20% 30%, rgba(255,255,255,0.4), transparent), radial-gradient(1px 1px at 60% 70%, rgba(255,255,255,0.3), transparent), radial-gradient(1px 1px at 80% 20%, rgba(255,255,255,0.25), transparent)',
      backgroundSize: '50px 50px',
    },
  },
];

interface BackgroundPickerProps {
  selectedId: string;
  onSelect: (id: string) => void;
}

export function BackgroundPicker({ selectedId, onSelect }: BackgroundPickerProps) {
  const [open, setOpen] = useState(false);
  const [customUrl, setCustomUrl] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [urlError, setUrlError] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open]);

  const applyCustomUrl = () => {
    const url = customUrl.trim();
    if (!url) return;
    if (!isSafeCustomBgUrl(url)) {
      setUrlError(true);
      return;
    }
    onSelect(`custom:${url}`);
    setOpen(false);
    setCustomUrl('');
    setShowUrlInput(false);
    setUrlError(false);
  };

  const isCustomImage = selectedId.startsWith('custom:');

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
        aria-label="Change chat background"
        title="Chat background"
      >
        <Palette className="w-4 h-4" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-md p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-slate-800 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
              <div className="flex items-center gap-2">
                <Palette className="w-5 h-5 text-sky-400" />
                <p className="text-base font-semibold text-slate-100">Chat Background</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 grid grid-cols-3 sm:grid-cols-4 gap-3 max-h-[55vh] overflow-y-auto">
              {BACKGROUNDS.map((bg) => (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() => {
                    onSelect(bg.id);
                    setOpen(false);
                  }}
                  className="group flex flex-col items-center gap-2"
                  title={bg.name}
                >
                  <div
                    style={bg.preview}
                    className={`w-full aspect-square rounded-xl border-2 transition-all ${
                      selectedId === bg.id
                        ? 'border-sky-400 ring-2 ring-sky-400/30'
                        : 'border-slate-700 group-hover:border-slate-600 group-hover:scale-105'
                    }`}
                  >
                    {selectedId === bg.id && (
                      <div className="w-full h-full flex items-center justify-center">
                        <Check className="w-5 h-5 text-sky-400 drop-shadow-lg" />
                      </div>
                    )}
                  </div>
                  <span
                    className={`text-[11px] leading-tight transition-colors ${
                      selectedId === bg.id ? 'text-sky-400 font-medium' : 'text-slate-400'
                    }`}
                  >
                    {bg.id === 'default' ? `${bg.name} (Default)` : bg.name}
                  </span>
                </button>
              ))}

              {/* Custom image tile */}
              <button
                type="button"
                onClick={() => setShowUrlInput(true)}
                className="group flex flex-col items-center gap-2"
                title="Custom image URL"
              >
                <div
                  className={`w-full aspect-square rounded-xl border-2 flex items-center justify-center transition-all ${
                    isCustomImage
                      ? 'border-sky-400 ring-2 ring-sky-400/30'
                      : 'border-slate-700 group-hover:border-slate-600 group-hover:scale-105'
                  } bg-slate-900`}
                >
                  {isCustomImage ? (
                    <Check className="w-5 h-5 text-sky-400" />
                  ) : (
                    <Link2 className="w-5 h-5 text-slate-500 group-hover:text-sky-400 transition-colors" />
                  )}
                </div>
                <span className={`text-[11px] ${isCustomImage ? 'text-sky-400 font-medium' : 'text-slate-400'}`}>
                  Custom
                </span>
              </button>
            </div>

            {/* Custom URL input */}
            {showUrlInput && (
              <div className="px-5 py-4 border-t border-slate-700 bg-slate-900/50">
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">Paste an image URL</label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={customUrl}
                    onChange={(e) => { setCustomUrl(e.target.value); setUrlError(false); }}
                    onKeyDown={(e) => { if (e.key === 'Enter') applyCustomUrl(); }}
                    placeholder="https://example.com/image.jpg"
                    autoFocus
                    className={`flex-1 px-3 py-2 bg-slate-800 border rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50 ${
                      urlError ? 'border-red-500/50' : 'border-slate-700'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={applyCustomUrl}
                    disabled={!customUrl.trim()}
                    className="px-3 py-2 text-sm font-medium text-white bg-sky-500 hover:bg-sky-400 disabled:opacity-40 rounded-lg transition-colors"
                  >
                    Apply
                  </button>
                </div>
                {urlError && <p className="text-xs text-red-400 mt-1">Please enter a valid URL.</p>}
              </div>
            )}

            {/* Preview current */}
            {isCustomImage && (
              <div className="px-5 py-3 border-t border-slate-700 flex items-center gap-3">
                <div
                  className="w-16 h-16 rounded-lg border border-slate-700 bg-cover bg-center"
                  style={buildCustomChatBgStyle(selectedId)}
                />
                <div>
                  <p className="text-xs text-sky-400 font-medium">Custom background active</p>
                  <p className="text-[11px] text-slate-500 truncate max-w-[300px]">{selectedId.slice(7)}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
