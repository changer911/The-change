import type React from 'react';
import { useState, useEffect } from 'react';
import { X, Camera, Loader2, Check, Palette, ImagePlus, MapPin, Sparkles, KeyRound, Eye, EyeOff } from 'lucide-react';
import type { Profile } from '@/lib/types';
import { displayName } from '@/lib/types';
import { Avatar } from '@/components/Avatar';
import { BANNER_DESIGNS, getBannerStyle } from '@/lib/bannerDesigns';
import { BACKGROUNDS } from '@/components/BackgroundPicker';
import {
  isSafeHttpUrl,
  isSafeImageUrl,
  sanitizeStorageFilename,
  validateImageUpload,
} from '@/lib/security';

interface ProfileEditorProps {
  open: boolean;
  onClose: () => void;
  profile: Profile;
  onUploadAvatar: (file: File) => Promise<string | null>;
  onUpdateBannerDesign: (designId: string) => Promise<boolean>;
  onUpdateBgDesign: (designId: string) => Promise<boolean>;
  onUpdateProfile: (updates: Partial<Pick<Profile, 'bio' | 'custom_status' | 'display_name' | 'quote' | 'profile_image_url' | 'pronouns' | 'location' | 'disable_doomsday_animations'>>) => Promise<boolean>;
  onChangePassword?: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; message: string }>;
}

const passwordInputClass =
  'w-full px-3 py-2 bg-[#07110a]/90 border border-[#309C48]/45 rounded-lg text-white placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40';

export function ProfileEditor({ open, onClose, profile, onUploadAvatar, onUpdateBannerDesign, onUpdateBgDesign, onUpdateProfile, onChangePassword }: ProfileEditorProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordResult, setPasswordResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [bio, setBio] = useState(profile.bio || '');
  const [customStatus, setCustomStatus] = useState(profile.custom_status || '');
  const [displayNameVal, setDisplayNameVal] = useState(profile.display_name || '');
  const [quote, setQuote] = useState(profile.quote || '');
  const [pronouns, setPronouns] = useState(profile.pronouns || '');
  const [location, setLocation] = useState(profile.location || '');
  const [profileImageUrl, setProfileImageUrl] = useState(profile.profile_image_url || '');
  const [disableDoomsdayAnimations, setDisableDoomsdayAnimations] = useState(
    Boolean(profile.disable_doomsday_animations),
  );
  const [animBusy, setAnimBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [bannerBusy, setBannerBusy] = useState(false);
  const [bgBusy, setBgBusy] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [section, setSection] = useState<'banner' | 'background' | 'image' | 'password' | null>(null);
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
      setDisableDoomsdayAnimations(Boolean(profile.disable_doomsday_animations));
    }
  }, [open, profile]);

  useEffect(() => {
    if (open) {
      setSection(null);
      setImageUrlInput('');
      setImageUrlError(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setShowPasswords(false);
      setPasswordResult(null);
    }
  }, [open]);

  if (!open) return null;

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateImageUpload(file);
    if (!check.ok) {
      e.target.value = '';
      return;
    }
    setAvatarBusy(true);
    await onUploadAvatar(file);
    setAvatarBusy(false);
    e.target.value = '';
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
    const check = validateImageUpload(file);
    if (!check.ok) {
      setImageUrlError(true);
      e.target.value = '';
      return;
    }
    setImageBusy(true);
    setImageUrlError(false);
    const { supabase } = await import('@/lib/supabase');
    const safeName = sanitizeStorageFilename(file.name);
    const fileName = `${profile.id}-profile-${Date.now()}-${safeName}`;
    const { error: upErr } = await supabase.storage
      .from('chat-images')
      .upload(fileName, file, { contentType: file.type || `image/${check.extension}` });
    if (upErr) {
      console.error('Profile image upload failed:', upErr.message);
      setImageBusy(false);
      e.target.value = '';
      return;
    }
    const { data: urlData } = supabase.storage.from('chat-images').getPublicUrl(fileName);
    const url = urlData.publicUrl;
    if (!isSafeImageUrl(url)) {
      setImageUrlError(true);
      setImageBusy(false);
      e.target.value = '';
      return;
    }
    setProfileImageUrl(url);
    await onUpdateProfile({ profile_image_url: url });
    setImageBusy(false);
    e.target.value = '';
  };

  const handleProfileImageUrl = async () => {
    const url = imageUrlInput.trim();
    if (!url) return;
    if (!isSafeHttpUrl(url)) {
      setImageUrlError(true);
      return;
    }
    setProfileImageUrl(url);
    await onUpdateProfile({ profile_image_url: url });
    setImageUrlInput('');
    setImageUrlError(false);
  };

  const handleToggleDoomsdayAnimations = async () => {
    if (animBusy) return;
    const nextVal = !disableDoomsdayAnimations;
    setDisableDoomsdayAnimations(nextVal);
    setAnimBusy(true);
    await onUpdateProfile({ disable_doomsday_animations: nextVal });
    setAnimBusy(false);
  };

  const passwordsMatch = newPassword === confirmNewPassword;
  const canSubmitPassword =
    currentPassword.length > 0 && newPassword.length >= 6 && passwordsMatch && !passwordBusy;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onChangePassword || !canSubmitPassword) return;
    setPasswordBusy(true);
    setPasswordResult(null);
    const result = await onChangePassword(currentPassword, newPassword);
    setPasswordBusy(false);
    setPasswordResult(result);
    if (result.ok) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    }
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
      disable_doomsday_animations: disableDoomsdayAnimations,
    });
    setSaving(false);
    if (ok) {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/65 backdrop-blur-xs z-[119]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Customize Profile"
        data-testid="profile-editor-modal"
        className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[440px] max-w-[92vw] max-h-[90vh] ios-liquid-panel border border-purple-400/35 rounded-2xl z-[120] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Banner */}
        <div className="relative h-32 shrink-0" style={getBannerStyle(selectedBanner)}>
          <div className="absolute bottom-2.5 right-2.5 z-30 flex items-center gap-1.5 max-w-[calc(100%-6.75rem)] flex-wrap justify-end">
            <button
              type="button"
              onClick={() => setSection(section === 'background' ? null : 'background')}
              disabled={bgBusy}
              className={`iphone-glass-btn px-2.5 py-1.5 rounded-lg disabled:opacity-50 flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
                section === 'background' ? 'iphone-glass-btn-active text-white' : 'iphone-glass-btn-subtle text-white'
              }`}
              aria-label="Change background design"
            >
              {bgBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Palette className="w-3.5 h-3.5" />}
              <span>Background</span>
            </button>
            <button
              type="button"
              onClick={() => setSection(section === 'banner' ? null : 'banner')}
              disabled={bannerBusy}
              className={`iphone-glass-btn px-2.5 py-1.5 rounded-lg disabled:opacity-50 flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
                section === 'banner' ? 'iphone-glass-btn-active text-white' : 'iphone-glass-btn-subtle text-white'
              }`}
              aria-label="Change banner design"
            >
              {bannerBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Palette className="w-3.5 h-3.5" />}
              <span>Banner</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="absolute top-2.5 right-2.5 z-30 iphone-glass-btn iphone-glass-btn-subtle text-white p-1.5 rounded-lg"
            aria-label="Close profile editor"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Avatar */}
        <div className="px-6 -mt-10 relative z-20 shrink-0 pb-1 pointer-events-none">
          <div className="relative inline-block pointer-events-auto">
            <Avatar username={profile.username} avatarUrl={profile.avatar_url} designId={profile.equipped_design_id} size={72} className="ring-4 ring-[#0b1811]" />
            <label className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#309C48] hover:bg-[#48C078] text-white flex items-center justify-center transition-colors shadow-lg ring-2 ring-[#0b1811] cursor-pointer z-30">
              {avatarBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleAvatarChange} className="hidden" />
            </label>
          </div>
        </div>

        {/* Scrollable body (inline pickers + profile fields) */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-3 space-y-4">
          {/* Banner design picker */}
          {section === 'banner' && (
            <div className="p-3 rounded-xl bg-[#07160d]/85 border border-[#48C078]/30">
              <p className="text-[11px] font-semibold text-[#86efac] uppercase tracking-wider mb-2">Choose a Banner Design</p>
              <div className="grid grid-cols-3 gap-2.5">
                {BANNER_DESIGNS.map((design) => (
                  <button
                    key={design.id}
                    type="button"
                    onClick={() => handleBannerSelect(design.id)}
                    className="group flex flex-col items-center gap-1"
                    aria-label={design.name}
                    title={design.name}
                  >
                    <div
                      className={`w-full h-14 rounded-lg transition-all relative ${selectedBanner === design.id ? 'ring-2 ring-[#9CFC33] ring-offset-2 ring-offset-[#07160d]' : 'ring-0 hover:ring-2 hover:ring-[#86efac]/60'}`}
                      style={design.preview}
                    >
                      {selectedBanner === design.id && (
                        <span className="absolute inset-0 flex items-center justify-center">
                          <Check className="w-4 h-4 text-white drop-shadow-lg" />
                        </span>
                      )}
                    </div>
                    <span className={`text-[10px] leading-tight transition-colors ${selectedBanner === design.id ? 'text-[#9CFC33] font-medium' : 'text-[#9cb89a]'}`}>
                      {design.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Background design picker */}
          {section === 'background' && (
            <div className="p-3 rounded-xl bg-[#07160d]/85 border border-[#48C078]/30">
              <p className="text-[11px] font-semibold text-[#86efac] uppercase tracking-wider mb-2">Choose a Background (applies everywhere)</p>
              <div className="grid grid-cols-4 gap-2">
                {BACKGROUNDS.map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => handleBgSelect(bg.id)}
                    className={`h-12 rounded-lg transition-all relative ${selectedBg === bg.id ? 'ring-2 ring-[#9CFC33] ring-offset-2 ring-offset-[#07160d]' : 'ring-0 hover:ring-2 hover:ring-[#86efac]/60'}`}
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
            <div className="p-3 rounded-xl bg-[#07160d]/85 border border-[#48C078]/30 space-y-3">
              <p className="text-[11px] font-semibold text-[#86efac] uppercase tracking-wider">Profile Image (1 image)</p>
              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                <label className="iphone-glass-btn iphone-glass-btn-primary flex items-center gap-1.5 text-xs text-white px-3 py-2 rounded-lg font-medium cursor-pointer shrink-0">
                  {imageBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                  <span>Upload</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleProfileImageUpload} className="hidden" />
                </label>
                <input
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => { setImageUrlInput(e.target.value); setImageUrlError(false); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleProfileImageUrl(); }}
                  placeholder="Or paste image URL"
                  className={`flex-1 min-w-0 px-3 py-2 bg-[#07110a] border rounded-lg text-white placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40 ${imageUrlError ? 'border-red-500/50' : 'border-[#309C48]/45'}`}
                />
                <button
                  type="button"
                  onClick={handleProfileImageUrl}
                  disabled={!imageUrlInput.trim()}
                  className="iphone-glass-btn iphone-glass-btn-subtle text-xs text-[#eef5ec] px-3 py-2 rounded-lg font-medium disabled:opacity-50 shrink-0"
                >
                  Set
                </button>
              </div>
              {imageUrlError && <p className="text-xs text-red-400">Please enter a valid http/https image URL or upload PNG, JPEG, WebP, or GIF.</p>}
              {profileImageUrl && isSafeImageUrl(profileImageUrl) && (
                <div className="relative">
                  <img
                    src={profileImageUrl}
                    alt="Profile"
                    referrerPolicy="no-referrer"
                    className="w-full rounded-lg max-h-40 object-cover"
                  />
                  <button
                    type="button"
                    onClick={async () => { setProfileImageUrl(''); await onUpdateProfile({ profile_image_url: null as unknown as string }); }}
                    className="absolute top-1.5 right-1.5 iphone-glass-btn iphone-glass-btn-danger text-white p-1 rounded-lg"
                    aria-label="Remove profile image"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          <div>
            <p className="text-white font-bold text-lg truncate">{displayName(profile)}</p>
            <p className="text-[#8fb889] text-sm truncate">{profile.username}</p>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-[#8fb889] uppercase tracking-wider block mb-1">Display Name</label>
            <input type="text" value={displayNameVal} onChange={(e) => setDisplayNameVal(e.target.value)} placeholder="Display name" maxLength={30}
              className="w-full px-3 py-2 bg-[#07110a]/90 border border-[#309C48]/45 rounded-lg text-white placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40" />
          </div>

          <div>
            <label className="text-[11px] font-semibold text-[#8fb889] uppercase tracking-wider block mb-1">Custom Status</label>
            <input type="text" value={customStatus} onChange={(e) => setCustomStatus(e.target.value)} placeholder="What are you up to?" maxLength={100}
              className="w-full px-3 py-2 bg-[#07110a]/90 border border-[#309C48]/45 rounded-lg text-white placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40" />
          </div>

          <div>
            <label className="text-[11px] font-semibold text-[#8fb889] uppercase tracking-wider block mb-1">Quote</label>
            <input type="text" value={quote} onChange={(e) => setQuote(e.target.value)} placeholder="Your favorite quote or motto" maxLength={150}
              className="w-full px-3 py-2 bg-[#07110a]/90 border border-[#309C48]/45 rounded-lg text-white placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40" />
          </div>

          <div>
            <label className="text-[11px] font-semibold text-[#8fb889] uppercase tracking-wider block mb-1">About Me</label>
            <textarea value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Tell people about yourself..." maxLength={200} rows={3}
              className="w-full px-3 py-2 bg-[#07110a]/90 border border-[#309C48]/45 rounded-lg text-white placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40 resize-none" />
            <p className="text-[10px] text-[#78967a] mt-0.5 text-right">{bio.length}/200</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-[#8fb889] uppercase tracking-wider block mb-1">Pronouns</label>
              <input type="text" value={pronouns} onChange={(e) => setPronouns(e.target.value)} placeholder="he/him, she/her..." maxLength={20}
                className="w-full px-3 py-2 bg-[#07110a]/90 border border-[#309C48]/45 rounded-lg text-white placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#8fb889] uppercase tracking-wider block mb-1 flex items-center gap-1"><MapPin className="w-3 h-3" /> Location</label>
              <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City, Country" maxLength={50}
                className="w-full px-3 py-2 bg-[#07110a]/90 border border-[#309C48]/45 rounded-lg text-white placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40" />
            </div>
          </div>

          {/* Turn off every Doomsday animation toggle */}
          <div
            className="p-3 rounded-xl border border-purple-400/35 flex items-center justify-between gap-3"
            style={{
              background:
                'linear-gradient(135deg, rgba(44, 18, 72, 0.42) 0%, rgba(10, 32, 20, 0.72) 100%)',
            }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#f3e8ff]">
                <Sparkles className="w-3.5 h-3.5 text-[#c084fc] shrink-0" />
                <span>Turn Off Doomsday Animations</span>
              </div>
              <p className="text-[11px] text-[#a6c4a4] mt-0.5 leading-snug">
                Disables Mjolnir lightning, Eye Beams, Shield Roll, Time Stone &amp; Infinity Stone cursor trail.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={disableDoomsdayAnimations}
              aria-label="Turn off Doomsday animations"
              data-testid="toggle-disable-doomsday-animations"
              disabled={animBusy}
              onClick={handleToggleDoomsdayAnimations}
              className={`relative shrink-0 w-11 h-6 rounded-full transition-colors border ${
                disableDoomsdayAnimations
                  ? 'bg-purple-500 border-purple-300/70'
                  : 'bg-[#122b1b] border-[#309C48]/50'
              } disabled:opacity-50`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
                  disableDoomsdayAnimations ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Profile image toggle */}
          <button
            type="button"
            onClick={() => setSection(section === 'image' ? null : 'image')}
            className="w-full flex items-center gap-2 py-2.5 px-3 rounded-xl iphone-glass-btn iphone-glass-btn-subtle text-[#eef5ec] text-sm font-medium"
          >
            <ImagePlus className="w-4 h-4 text-[#c084fc] shrink-0" />
            <span>{profileImageUrl ? 'Change Profile Image' : 'Add Profile Image'}</span>
            {profileImageUrl && <Check className="w-3.5 h-3.5 text-[#9CFC33] ml-auto shrink-0" />}
          </button>

          {onChangePassword && (
            <button
              type="button"
              onClick={() => {
                setSection(section === 'password' ? null : 'password');
                setPasswordResult(null);
              }}
              aria-expanded={section === 'password'}
              aria-controls="change-password-panel"
              data-testid="toggle-change-password"
              className="w-full flex items-center gap-2 py-2.5 px-3 rounded-xl iphone-glass-btn iphone-glass-btn-subtle text-[#eef5ec] text-sm font-medium"
            >
              <KeyRound className="w-4 h-4 text-[#9CFC33] shrink-0" />
              <span>Change Password</span>
            </button>
          )}

          {onChangePassword && section === 'password' && (
            <form
              id="change-password-panel"
              onSubmit={handleChangePassword}
              className="p-3 rounded-xl bg-[#07160d]/85 border border-[#48C078]/30 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold text-[#86efac] uppercase tracking-wider">Change Password</p>
                <button
                  type="button"
                  onClick={() => setShowPasswords((v) => !v)}
                  className="text-[#8fb889] hover:text-white"
                  aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                >
                  {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div>
                <label htmlFor="current-password" className="text-[11px] font-semibold text-[#8fb889] uppercase tracking-wider block mb-1">Current Password</label>
                <input id="current-password" type={showPasswords ? 'text' : 'password'} value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" className={passwordInputClass} />
              </div>
              <div>
                <label htmlFor="new-password" className="text-[11px] font-semibold text-[#8fb889] uppercase tracking-wider block mb-1">New Password</label>
                <input id="new-password" type={showPasswords ? 'text' : 'password'} value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" placeholder="At least 6 characters" className={passwordInputClass} />
              </div>
              <div>
                <label htmlFor="confirm-new-password" className="text-[11px] font-semibold text-[#8fb889] uppercase tracking-wider block mb-1">Confirm New Password</label>
                <input id="confirm-new-password" type={showPasswords ? 'text' : 'password'} value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)} autoComplete="new-password" className={passwordInputClass} />
                {confirmNewPassword.length > 0 && !passwordsMatch && (
                  <p className="text-xs text-red-400 mt-1">Passwords do not match.</p>
                )}
              </div>
              {passwordResult && (
                <p role="status" className={`text-xs ${passwordResult.ok ? 'text-[#9CFC33]' : 'text-red-400'}`}>
                  {passwordResult.message}
                </p>
              )}
              <button
                type="submit"
                disabled={!canSubmitPassword}
                className="iphone-glass-btn iphone-glass-btn-primary text-white py-2 rounded-lg text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                {passwordBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Update Password</span>
              </button>
            </form>
          )}
        </div>

        {/* Pinned footer actions */}
        <div
          className="px-6 py-3.5 border-t border-purple-400/25 flex items-center gap-2.5 shrink-0"
          style={{
            background:
              'linear-gradient(135deg, rgba(24, 14, 42, 0.78) 0%, rgba(7, 21, 13, 0.88) 100%)',
          }}
        >
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="flex-1 iphone-glass-btn iphone-glass-btn-primary text-white py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-1.5"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? <Check className="w-4 h-4" /> : null}
            <span>{saved ? 'Saved!' : 'Save Changes'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 iphone-glass-btn iphone-glass-btn-subtle text-[#eef5ec] py-2.5 rounded-xl text-sm font-medium shrink-0"
          >
            Close
          </button>
        </div>
      </div>
    </>
  );
}
