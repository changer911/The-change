import { useState, FormEvent } from 'react';
import { BarChart3, X, Plus, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface PollComposerProps {
  roomId: string;
  profileId: string;
  username: string;
  subRoomId: string | null;
  onSent: () => void;
  onCancel: () => void;
}

export function PollComposer({ roomId, profileId, username, subRoomId, onSent, onCancel }: PollComposerProps) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addOption = () => {
    if (options.length < 6) setOptions([...options, '']);
  };

  const updateOption = (idx: number, val: string) => {
    setOptions(options.map((o, i) => (i === idx ? val : o)));
  };

  const removeOption = (idx: number) => {
    if (options.length <= 2) return;
    setOptions(options.filter((_, i) => i !== idx));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    const opts = options.map((o) => o.trim()).filter(Boolean);
    if (!q || opts.length < 2 || busy) return;
    setBusy(true);
    setError(null);

    const { data: poll, error: pollErr } = await supabase
      .from('polls')
      .insert({ room_id: roomId, question: q, created_by: profileId })
      .select('id')
      .maybeSingle();

    if (pollErr || !poll) {
      setError('Failed to create poll.');
      setBusy(false);
      return;
    }

    const optRows = opts.map((text, i) => ({
      poll_id: poll.id,
      text,
      ordinal: i,
    }));

    const { error: optErr } = await supabase.from('poll_options').insert(optRows);
    if (optErr) {
      setError('Failed to create poll options.');
      setBusy(false);
      return;
    }

    const msgInsert: Record<string, unknown> = {
      room_id: roomId,
      user_id: profileId,
      username,
      content: q,
      poll_id: poll.id,
    };
    if (subRoomId) msgInsert.sub_room_id = subRoomId;
    const { error: msgErr } = await supabase
      .from('messages')
      .insert(msgInsert);

    if (msgErr) {
      setError('Failed to post poll message.');
      setBusy(false);
      return;
    }

    setBusy(false);
    onSent();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-md mx-4 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-sky-400" />
            <h2 className="text-white font-semibold text-lg">Create Poll</h2>
          </div>
          <button onClick={onCancel} className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="text-xs font-medium text-slate-400 mb-1 block">Question</label>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask something..."
              autoFocus
              maxLength={200}
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-400">Options</label>
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={opt}
                  onChange={(e) => updateOption(idx, e.target.value)}
                  placeholder={`Option ${idx + 1}`}
                  maxLength={100}
                  className="flex-1 px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => removeOption(idx)}
                    className="text-slate-400 hover:text-red-400 p-1.5 rounded-lg hover:bg-slate-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            {options.length < 6 && (
              <button
                type="button"
                onClick={addOption}
                className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300 font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                Add option
              </button>
            )}
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-sm text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!question.trim() || options.filter((o) => o.trim()).length < 2 || busy}
              className="px-4 py-2 text-sm font-medium text-white bg-sky-500 hover:bg-sky-400 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors inline-flex items-center gap-1.5"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Create Poll
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
