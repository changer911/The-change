import { useState, FormEvent } from 'react';
import { Calendar, Video, MapPin, X, Loader2 } from 'lucide-react';
import type { CreateMeetingFormData, MeetingType } from '@/lib/types';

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-sky-400" />
            <h2 className="text-white font-semibold text-lg">Schedule Meeting</h2>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={submit} className="px-6 py-5 space-y-4">
          <div>
            <label className="text-xs font-medium text-slate-400 mb-1 block">Title</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => update('title', e.target.value)}
              placeholder="Weekly sync"
              autoFocus
              maxLength={120}
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-400 mb-1 block">Description</label>
            <textarea
              value={form.description}
              onChange={(e) => update('description', e.target.value)}
              placeholder="What will you cover?"
              rows={3}
              maxLength={1000}
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-sky-500/50"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-400 mb-1 block">Format</label>
            <div className="grid grid-cols-2 gap-2">
              {typeOptions.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => update('meetingType', value)}
                  className={`inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium transition-all ${
                    form.meetingType === value
                      ? 'border-sky-400 bg-sky-500/15 text-sky-200'
                      : 'border-slate-700 bg-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-400 mb-1 block">
              {form.meetingType === 'online' ? 'Meeting link' : 'Address'}
            </label>
            <input
              type={form.meetingType === 'online' ? 'url' : 'text'}
              value={form.location}
              onChange={(e) => update('location', e.target.value)}
              placeholder={form.meetingType === 'online' ? 'https://meet.example.com/abc' : 'Coffee shop on Main St.'}
              maxLength={500}
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-400 mb-1 block">Starts</label>
            <input
              type="datetime-local"
              value={form.startsAt}
              min={localMinDateTime()}
              onChange={(e) => update('startsAt', e.target.value)}
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50 [color-scheme:dark]"
            />
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isValid || busy}
              className="px-4 py-2 text-sm font-medium text-white bg-sky-500 hover:bg-sky-400 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors inline-flex items-center gap-1.5"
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
