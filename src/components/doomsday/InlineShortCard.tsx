import { useState } from 'react';
import { Clapperboard, ExternalLink, Play, X } from 'lucide-react';
import {
  buildYouTubeEmbedUrl,
  buildYouTubeShortsWatchUrl,
  buildYouTubeThumbnailUrl,
} from '@/lib/youtubeShorts';

interface InlineShortCardProps {
  videoId: string;
  isOwn: boolean;
  onOpenInFeed: (videoId: string) => void;
}

export function InlineShortCard({ videoId, isOwn, onOpenInFeed }: InlineShortCardProps) {
  const [playing, setPlaying] = useState(false);
  const [imgError, setImgError] = useState(false);

  const watchUrl = buildYouTubeShortsWatchUrl(videoId);
  const thumbUrl = buildYouTubeThumbnailUrl(videoId);

  return (
    <div
      data-testid={`inline-short-card-${videoId}`}
      className={`mt-2 rounded-xl overflow-hidden border backdrop-blur-md ${
        isOwn
          ? 'bg-[#081a10]/85 border-[#9CFC33]/40'
          : 'bg-[#07150d]/90 border-[#48C078]/40'
      } max-w-[260px]`}
    >
      {playing ? (
        <div className="relative aspect-[9/16] w-full bg-black">
          <iframe
            src={buildYouTubeEmbedUrl(videoId, { autoplay: true, muted: false })}
            title="YouTube Short"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="w-full h-full border-0"
          />
          <button
            type="button"
            onClick={() => setPlaying(false)}
            className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-black/75 hover:bg-black text-white flex items-center justify-center border border-white/20"
            aria-label="Close inline Short player"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          className="relative w-full aspect-[16/9] bg-[#040c07] group block overflow-hidden focus:outline-none"
          aria-label="Play YouTube Short inline"
        >
          {!imgError ? (
            <img
              src={thumbUrl}
              alt="YouTube Short thumbnail"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#0e321d] to-[#231538] flex items-center justify-center">
              <Clapperboard className="w-7 h-7 text-[#9CFC33]" />
            </div>
          )}
          <div className="absolute inset-0 bg-black/30 group-hover:bg-black/15 transition-colors flex items-center justify-center">
            <div className="w-10 h-10 rounded-full bg-[#07170e]/90 border border-[#9CFC33]/70 text-[#9CFC33] flex items-center justify-center shadow-lg">
              <Play className="w-4 h-4 fill-current ml-0.5" />
            </div>
          </div>
        </button>
      )}

      <div className="px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]">
        <button
          type="button"
          onClick={() => onOpenInFeed(videoId)}
          className="inline-flex items-center gap-1.5 font-semibold text-[#9CFC33] hover:text-white transition-colors truncate"
        >
          <Clapperboard className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Open in Shorts</span>
        </button>
        <a
          href={watchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#8fb889] hover:text-white inline-flex items-center gap-1 shrink-0"
          aria-label="Open on YouTube"
        >
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
}
