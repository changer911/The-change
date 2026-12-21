import { useState, useEffect, useRef } from 'react';
import { X, Camera, Loader2, Check, Palette, ImagePlus, MapPin, User, Sparkles } from 'lucide-react';
import type { Profile } from '@/lib/types';
import { displayName } from '@/lib/types';
import { Avatar } from '@/components/Avatar';
import { BANNER_DESIGNS, getBannerStyle } from '@/lib/bannerDesigns';
import { BACKGROUNDS } from '@/components/BackgroundPicker';

interface ProfileEditorProps {
  open: boolean;
  onClose: () => void;
  profile: Profile;
  onUploadAvatar: (file: File) => Promise<string | null>;
  onUpdateBannerDesign: (designId: string) => Promise<boolean>;
  onUpdateBgDesign: (designId: string) => Promise<boolean>;
  onUpdateProfile: (updates: Partial<Pick<Profile, 'bio' | 'custom_status' | 'display_name' | 'quote' | 'profile_image_url' | 'pronouns' | 'location' | 'fireworks_on_send'>>) => Promise<boolean>;
}

export function ProfileEditor({ open, onClose, profile, onUploadAvatar, onUpdateBannerDesign, onUpdateBgDesign, onUpdateProfile }: ProfileEditorProps) {
  const [bio, setBio] = useState(profile.bio || '');
  const [customStatus, setCustomStatus] = useState(profile.custom_status || '');
  const [displayNameVal, setDisplayNameVal] = useState(profile.display_name || '');
  const [quote, setQuote] = useState(profile.quote || '');
  const [pronouns, setPronouns] = useState(profile.pronouns || '');
  const [location, setLocation] = useState(profile.location || '');
  const [profileImageUrl, setProfileImageUrl] = useState(profile.profile_image_url || '');
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [bannerBusy, setBannerBusy] = useState(false);
  const [bgBusy, setBgBusy] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [section, setSection] = useState<'banner' | 'background' | 'image' | null>(null);
  const [selectedBanner, setSelectedBanner] = useState(profile.banner_design || 'beach');
  const [selectedBg, setSelectedBg] = useState(profile.bg_design || 'default');
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [imageUrlError, setImageUrlError] = useState(false);

  useEffect(() => {
    if (open) {
      setBio(profile.bio || '');
      setCustomStatus(profile.custom_status || '');
      setDisplayNameVal(profile.display_name || '');
      setQuote(profile.quote || '');
      setPronouns(profile.pronouns || '');
      setLocation(profile.location || '');
      setProfileImageUrl(profile.profile_image_url || '');
      setSelectedBanner(profile.banner_design || 'beach');
      setSelectedBg(profile.bg_design || 'default');
    }
  }, [open, profile]);

  useEffect(() => {
    if (open) {
      setSection(null);
      setImageUrlInput('');
      setImageUrlError(false);
    }
  }, [open]);

  if (!open) return null;

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarBusy(true);
    await onUploadAvatar(file);
    setAvatarBusy(false);
  };

  const handleBannerSelect = async (designId: string) => {
    setSelectedBanner(designId);
    setBannerBusy(true);
    await onUpdateBannerDesign(designId);
    setBannerBusy(false);
  };

  const handleBgSelect = async (designId: string) => {
    setSelectedBg(designId);
    setBgBusy(true);
    await onUpdateBgDesign(designId);
    setBgBusy(false);
  };

  const handleProfileImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageBusy(true);
    const { supabase } = await import('@/lib/supabase');
    const fileName = `${profile.id}-profile-${Date.now()}-${file.name.replace(/\s/g, '_')}`;
    const { error: upErr } = await supabase.storage.from('chat-images').upload(fileName, file, { contentType: file.type });
    if (upErr) {
      console.error('Profile image upload failed:', upErr.message);
      setImageBusy(false);
      return;
    }
    const { data: urlData } = supabase.storage.from('chat-images').getPublicUrl(fileName);
    const url = urlData.publicUrl;
    setProfileImageUrl(url);
    await onUpdateProfile({ profile_image_url: url });
    setImageBusy(false);
  };

  const handleProfileImageUrl = async () => {
    const url = imageUrlInput.trim();
    if (!url) return;
    try { new URL(url); } catch { setImageUrlError(true); return; }
    setProfileImageUrl(url);
    await onUpdateProfile({ profile_image_url: url });
    setImageUrlInput('');
    setImageUrlError(false);
  };

  const handleSave = async () => {
    setSaving(true);
    const ok = await onUpdateProfile({
      bio: bio.trim() || null,
      custom_status: customStatus.trim() || null,
      display_name: displayNameVal.trim() || null,
      quote: quote.trim() || null,
      pronouns: pronouns.trim() || null,
      location: location.trim() || null,
    });
    setSaving(false);
    if (ok) {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/60 z-50" onClick={onClose} />
      <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] max-w-[92vw] max-h-[90vh] bg-slate-900 border border-slate-700 rounded-2xl z-50 flex flex-col shadow-2xl overflow-hidden">
        {/* Banner */}
        <div className="relative h-28 shrink-0" style={getBannerStyle(selectedBanner)}>
          <button
            onClick={() => setSection(section === 'banner' ? null : 'banner')}
            disabled={bannerBusy}
            className="absolute bottom-2 right-2 z-20 bg-black/60 hover:bg-black/80 text-white p-2 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-1.5 text-xs font-medium"
            aria-label="Change banner design"
          >
            {bannerBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Palette className="w-4 h-4" />}
            <span>Banner</span>
          </button>
          <button
            onClick={() => setSection(section === 'background' ? null : 'background')}
            disabled={bgBusy}
            className="absolute bottom-2 left-2 z-20 bg-black/60 hover:bg-black/80 text-white p-2 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-1.5 text-xs font-medium"
            aria-label="Change background design"
          >
            {bgBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Palette className="w-4 h-4" />}
            <span>Background</span>
          </button>
          <button onClick={onClose} className="absolute top-2 right-2 z-20 bg-black/40 hover:bg-black/60 text-white p-1.5 rounded-lg transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Avatar */}
        <div className="px-6 -mt-10 relative shrink-0">
          <div className="relative inline-block">
            <Avatar username={profile.username} avatarUrl={profile.avatar_url} size={72} className="ring-4 ring-slate-900" />
            <label className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-sky-500 hover:bg-sky-400 text-white flex items-center justify-center transition-colors shadow-lg ring-2 ring-slate-900 cursor-pointer">
              {avatarBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleAvatarChange} className="hidden" />
            </label>
          </div>
        </div>

        {/* Banner design picker */}
        {section === 'banner' && (
          <div className="px-4 py-3 bg-slate-800/50 border-b border-slate-800 max-h-64 overflow-y-auto">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Choose a Banner Design</p>
            <div className="grid grid-cols-3 gap-2.5">
              {BANNER_DESIGNS.map((design) => (
                <button
                  key={design.id}
                  onClick={() => handleBannerSelect(design.id)}
                  className="group flex flex-col items-center gap-1"
                  aria-label={design.name}
                  title={design.name}
                >
                  <div
                    className={`w-full h-14 rounded-lg transition-all relative ${selectedBanner === design.id ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-800' : 'ring-0 hover:ring-2 hover:ring-slate-400'}`}
                    style={design.preview}
                  >
                    {selectedBanner === design.id && (
                      <span className="absolute inset-0 flex items-center justify-center">
                        <Check className="w-4 h-4 text-white drop-shadow-lg" />
                      </span>
                    )}
                  </div>
                  <span className={`text-[10px] leading-tight transition-colors ${selectedBanner === design.id ? 'text-sky-400 font-medium' : 'text-slate-400'}`}>
                    {design.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Background design picker */}
        {section === 'background' && (
          <div className="px-4 py-3 bg-slate-800/50 border-b border-slate-800 max-h-48 overflow-y-auto">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Choose a Background (applies everywhere)</p>
            <div className="grid grid-cols-4 gap-2">
              {BACKGROUNDS.map((bg) => (
                <button
                  key={bg.id}
                  onClick={() => handleBgSelect(bg.id)}
                  className={`h-12 rounded-lg transition-all relative ${selectedBg === bg.id ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-800' : 'ring-0 hover:ring-2 hover:ring-slate-400'}`}
                  style={bg.preview}
                  aria-label={bg.name}
                  title={bg.name}
                >
                  {selectedBg === bg.id && (
                    <span className="absolute inset-0 flex items-center justify-center">
                      <Check className="w-4 h-4 text-white drop-shadow-lg" />
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Profile image section */}
        {section === 'image' && (
          <div className="px-4 py-3 bg-slate-800/50 border-b border-slate-800 space-y-3">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Profile Image (1 image)</p>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs bg-sky-500 hover:bg-sky-400 text-white px-3 py-2 rounded-lg font-medium cursor-pointer transition-colors">
                {imageBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                Upload
                <input type="file" accept="image/*" onChange={handleProfileImageUpload} className="hidden" />
              </label>
              <input
                type="url"
                value={imageUrlInput}
                onChange={(e) => { setImageUrlInput(e.target.value); setImageUrlError(false); }}
                onKeyDown={(e) => { if (e.key === 'Enter') handleProfileImageUrl(); }}
                placeholder="Or paste image URL"
                className={`flex-1 px-3 py-2 bg-slate-800 border rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50 ${imageUrlError ? 'border-red-500/50' : 'border-slate-700'}`}
              />
              <button onClick={handleProfileImageUrl} disabled={!imageUrlInput.trim()} className="text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 px-3 py-2 rounded-lg font-medium disabled:opacity-50">
                Set
              </button>
            </div>
            {imageUrlError && <p className="text-xs text-red-400">Please enter a valid URL.</p>}
            {profileImageUrl && (
              <div className="relative">
                <img src={profileImageUrl} alt="Profile" className="w-full rounded-lg max-h-40 object-cover" />
                <button onClick={async () => { setProfileImageUrl(''); await onUpdateProfile({ profile_image_url: null as unknown as string }); }} className="absolute top-1 right-1 bg-rose-500 hover:bg-rose-400 text-white p-1 rounded-lg">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        <div className="px-6 py-4 space-y-4 overflow-y-auto">
          <div>
            <p className="text-white font-bold text-lg">{displayName(profile)}</p>
            <p className="text-slate-400 text-sm">{profile.username}</p>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">Display Name</label>
            <input type="text" value={displayNameVal} onChange={(e) => setDisplayNameVal(e.target.value)} placeholder="Display name" maxLength={30}
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50" />
          </div>

          <div>
            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">Custom Status</label>
            <input type="text" value={customStatus} onChange={(e) => setCustomStatus(e.target.value)} placeholder="What are you up to?" maxLength={100}
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50" />
          </div>

          <div>
            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">Quote</label>
            <input type="text" value={quote} onChange={(e) => setQuote(e.target.value)} placeholder="Your favorite quote or motto" maxLength={150}
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50" />
          </div>

          <div>
            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">About Me</label>
            <textarea value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Tell people about yourself..." maxLength={200} rows={3}
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50 resize-none" />
            <p className="text-[10px] text-slate-500 mt-0.5 text-right">{bio.length}/200</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">Pronouns</label>
              <input type="text" value={pronouns} onChange={(e) => setPronouns(e.target.value)} placeholder="he/him, she/her..." maxLength={20}
                className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1 flex items-center gap-1"><MapPin className="w-3 h-3" /> Location</label>
              <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City, Country" maxLength={50}
                className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50" />
            </div>
          </div>

          {/* Profile image toggle */}
          <button
            onClick={() => setSection(section === 'image' ? null : 'image')}
            className="w-full flex items-center gap-2 py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm transition-colors"
          >
            <ImagePlus className="w-4 h-4 text-sky-400" />
            {profileImageUrl ? 'Change Profile Image' : 'Add Profile Image'}
            {profileImageUrl && <Check className="w-3.5 h-3.5 text-emerald-400 ml-auto" />}
          </button>

          <button
            role="switch"
            aria-checked={profile.fireworks_on_send}
            onClick={() => onUpdateProfile({ fireworks_on_send: !profile.fireworks_on_send })}
            className="w-full flex items-center justify-between py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm transition-colors"
          >
            <span className="flex items-center gap-2"><Sparkles className="w-4 h-4 text-amber-400" /> Firework when I send a message</span>
            <span className={`relative w-9 h-5 rounded-full transition-colors ${profile.fireworks_on_send ? 'bg-amber-500' : 'bg-slate-600'}`}>
              <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${profile.fireworks_on_send ? 'translate-x-4' : ''}`} />
            </span>
          </button>

          <div className="flex items-center gap-2 pt-2">
            <button onClick={handleSave} disabled={saving}
              className="flex-1 bg-sky-500 hover:bg-sky-400 text-white py-2 rounded-lg text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-1.5 transition-colors">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? <Check className="w-4 h-4" /> : null}
              {saved ? 'Saved!' : 'Save Changes'}
            </button>
            <button onClick={onClose} className="px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 py-2 rounded-lg text-sm font-medium transition-colors">
              Close
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
