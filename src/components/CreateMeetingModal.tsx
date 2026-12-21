import { useState, FormEvent } from 'react';
import { Calendar, Video, MapPin, X, Loader2 } from 'lucide-react';
import type { CreateMeetingFormData, MeetingType } from '@/lib/types';
import { isSafeHttpUrl } from '@/lib/security';

interface CreateMeetingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (form: CreateMeetingFormData) => Promise<string | null>;
}

const EMPTY_FORM: CreateMeetingFormData = {
  title: '',
  description: '',
  meetingType: 'online',
  location: '',
  startsAt: '',
};

function localMinDateTime(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export function CreateMeetingModal({ isOpen, onClose, onCreate }: CreateMeetingModalProps) {
  const [form, setForm] = useState<CreateMeetingFormData>(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const update = <K extends keyof CreateMeetingFormData>(key: K, value: CreateMeetingFormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const isValid =
    form.title.trim().length > 0 &&
    form.location.trim().length > 0 &&
    form.startsAt.length > 0 &&
    !Number.isNaN(new Date(form.startsAt).getTime());

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValid || busy) return;
    if (form.meetingType === 'online' && !isSafeHttpUrl(form.location.trim())) {
      setError('Please enter a valid http:// or https:// meeting link.');
      return;
    }
    if (new Date(form.startsAt).getTime() < Date.now() - 60_000) {
      setError('Pick a start time in the future.');
      return;
    }
    setBusy(true);
    setError(null);
    const failure = await onCreate({
      ...form,
      title: form.title.trim(),
      description: form.description.trim(),
      location: form.location.trim(),
    });
    setBusy(false);
    if (failure) {
      setError(failure);
      return;
    }
    setForm(EMPTY_FORM);
    onClose();
  };

  const typeOptions: { value: MeetingType; label: string; icon: typeof Video }[] = [
    { value: 'online', label: 'Online', icon: Video },
    { value: 'offline', label: 'Offline', icon: MapPin },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="bg-[#0b1811]/98 border border-[#48C078]/40 rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-[#309C48]/30">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#9CFC33]" />
            <h2 className="text-[#eef5ec] font-semibold text-lg">Schedule Meeting</h2>
          </div>
          <button
            onClick={onClose}
            className="text-[#8fb889] hover:text-white p-1 rounded-lg hover:bg-[#163322] transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={submit} className="px-6 py-5 space-y-4">
          <div>
            <label className="text-xs font-medium text-[#8fb889] mb-1 block">Title</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => update('title', e.target.value)}
              placeholder="Weekly sync"
              autoFocus
              maxLength={120}
              className="w-full px-3 py-2 bg-[#07110a] border border-[#309C48]/45 rounded-lg text-white placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-[#8fb889] mb-1 block">Description</label>
            <textarea
              value={form.description}
              onChange={(e) => update('description', e.target.value)}
              placeholder="What will you cover?"
              rows={3}
              maxLength={1000}
              className="w-full px-3 py-2 bg-[#07110a] border border-[#309C48]/45 rounded-lg text-white placeholder-[#68846a] text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-[#8fb889] mb-1 block">Format</label>
            <div className="grid grid-cols-2 gap-2">
              {typeOptions.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => update('meetingType', value)}
                  className={`inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium transition-all ${
                    form.meetingType === value
                      ? 'border-[#9CFC33] bg-[#309C48]/25 text-[#eef5ec]'
                      : 'border-[#309C48]/40 bg-[#07110a] text-[#b9c7b5] hover:border-[#48C078]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-[#8fb889] mb-1 block">
              {form.meetingType === 'online' ? 'Meeting link' : 'Address'}
            </label>
            <input
              type={form.meetingType === 'online' ? 'url' : 'text'}
              value={form.location}
              onChange={(e) => update('location', e.target.value)}
              placeholder={form.meetingType === 'online' ? 'https://meet.example.com/abc' : 'Coffee shop on Main St.'}
              maxLength={500}
              className="w-full px-3 py-2 bg-[#07110a] border border-[#309C48]/45 rounded-lg text-white placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-[#8fb889] mb-1 block">Starts</label>
            <input
              type="datetime-local"
              value={form.startsAt}
              min={localMinDateTime()}
              onChange={(e) => update('startsAt', e.target.value)}
              className="w-full px-3 py-2 bg-[#07110a] border border-[#309C48]/45 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40 [color-scheme:dark]"
            />
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-[#eef5ec] iphone-glass-btn iphone-glass-btn-subtle rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isValid || busy}
              className="px-4 py-2 text-sm font-semibold text-white iphone-glass-btn iphone-glass-btn-primary disabled:opacity-40 disabled:cursor-not-allowed rounded-lg inline-flex items-center gap-1.5"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Schedule Meeting
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
