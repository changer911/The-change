import { useState, useEffect, useCallback } from 'react';
import { BarChart3, Loader2, Check } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Poll, PollOption, Message } from '@/lib/types';

interface PollMessageProps {
  poll: Poll;
  message: Message;
  profileId: string;
}

export function PollMessage({ poll, profileId }: PollMessageProps) {
  const [options, setOptions] = useState<PollOption[]>(poll.options || []);
  const [myVote, setMyVote] = useState<string | null>(null);
  const [voting, setVoting] = useState(false);
  const [voteCounts, setVoteCounts] = useState<Record<string, number>>({});
  const totalVotes = Object.values(voteCounts).reduce((a, b) => a + b, 0);

  useEffect(() => {
    if (poll.options && poll.options.length > 0) {
      setOptions(poll.options);
      return;
    }
    let cancelled = false;
    supabase
      .from('poll_options')
      .select('id, poll_id, text, ordinal')
      .eq('poll_id', poll.id)
      .order('ordinal', { ascending: true })
      .then(({ data }) => {
        if (!cancelled && data) {
          setOptions(data as PollOption[]);
        }
      });
    return () => { cancelled = true; };
  }, [poll.id, poll.options]);

  const fetchVotes = useCallback(async () => {
    const { data } = await supabase
      .from('poll_votes')
      .select('option_id, user_id')
      .eq('poll_id', poll.id);
    if (data) {
      const counts: Record<string, number> = {};
      let myOpt = null;
      (data as { option_id: string; user_id: string }[]).forEach((v) => {
        counts[v.option_id] = (counts[v.option_id] || 0) + 1;
        if (v.user_id === profileId) myOpt = v.option_id;
      });
      setVoteCounts(counts);
      setMyVote(myOpt);
    }
  }, [poll.id, profileId]);

  useEffect(() => {
    fetchVotes();
    const channel = supabase
      .channel(`poll-${poll.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'poll_votes', filter: `poll_id=eq.${poll.id}` },
        () => { fetchVotes(); },
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'poll_votes', filter: `poll_id=eq.${poll.id}` },
        () => { fetchVotes(); },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [poll.id, fetchVotes]);

  const vote = async (optionId: string) => {
    if (myVote || voting) return;
    setVoting(true);
    const { error } = await supabase.from('poll_votes').insert({
      poll_id: poll.id,
      option_id: optionId,
      user_id: profileId,
    });
    if (!error) {
      setMyVote(optionId);
      fetchVotes();
    }
    setVoting(false);
  };

  return (
    <div className="rounded-xl bg-slate-800/60 border border-slate-700 p-3 space-y-2 min-w-[240px]">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-400">
        <BarChart3 className="w-3.5 h-3.5" />
        Poll · {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
      </div>
      <p className="text-sm font-medium text-slate-100">{poll.question}</p>
      <div className="space-y-1.5">
        {options
          .sort((a, b) => a.ordinal - b.ordinal)
          .map((opt) => {
            const count = voteCounts[opt.id] || 0;
            const pct = totalVotes > 0 ? (count / totalVotes) * 100 : 0;
            const isMyVote = myVote === opt.id;
            return (
              <button
                key={opt.id}
                onClick={() => vote(opt.id)}
                disabled={!!myVote || voting}
                className={`w-full text-left relative overflow-hidden rounded-lg px-3 py-2 text-sm transition-all ${
                  isMyVote
                    ? 'bg-sky-500/20 border border-sky-500/40 text-white'
                    : myVote
                      ? 'bg-slate-700/40 border border-slate-700 text-slate-300'
                      : 'bg-slate-700/60 border border-slate-700 hover:border-sky-500/40 hover:bg-slate-700 text-slate-200'
                }`}
              >
                {myVote && (
                  <div
                    className={`absolute inset-y-0 left-0 ${isMyVote ? 'bg-sky-500/20' : 'bg-slate-600/30'}`}
                    style={{ width: `${pct}%` }}
                  />
                )}
                <div className="relative flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    {isMyVote && <Check className="w-3.5 h-3.5 text-sky-400" />}
                    {opt.text}
                  </span>
                  {myVote && (
                    <span className="text-xs text-slate-400 font-medium">
                      {count} ({Math.round(pct)}%)
                    </span>
                  )}
                </div>
              </button>
            );
          })}
      </div>
      {voting && (
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <Loader2 className="w-3 h-3 animate-spin" />
          Submitting vote...
        </div>
      )}
    </div>
  );
}
