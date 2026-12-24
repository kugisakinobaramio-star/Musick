export function DownloadGlyph({
  downloaded = false,
  downloading = false,
  className = 'h-[17px] w-[17px]',
}: {
  downloaded?: boolean;
  downloading?: boolean;
  className?: string;
}) {
  if (downloading) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <circle
          cx="12"
          cy="12"
          r="9.5"
          stroke="currentColor"
          strokeOpacity="0.22"
          strokeWidth="1.8"
        />
        <path
          d="M12 2.5a9.5 9.5 0 0 1 9.5 9.5"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          className="origin-center animate-spin"
        />
        <path
          d="M12 7.5v5.5m-2.2-2.2 2.2 2.2 2.2-2.2"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M8.5 16.5h7"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (downloaded) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <circle cx="12" cy="12" r="9.75" fill="currentColor" />
        <path
          d="m8.25 12.25 2.65 2.65 5.1-5.3"
          stroke="#ffffff"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle
        cx="12"
        cy="12"
        r="9.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeOpacity="0.82"
      />
      <path
        d="M12 7.25v6m-2.4-2.4 2.4 2.4 2.4-2.4"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 16.25h7"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface DownloadButtonProps {
  trackName: string;
  downloaded: boolean;
  downloading: boolean;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  size?: 'xs' | 'sm' | 'md';
  variant?: 'ghost' | 'overlay' | 'pill';
  className?: string;
  disabled?: boolean;
  disabledReason?: string;
}

export function DownloadButton({
  trackName,
  downloaded,
  downloading,
  onClick,
  size = 'sm',
  variant = 'ghost',
  className = '',
  disabled = false,
  disabledReason,
}: DownloadButtonProps) {
  const boxSize =
    size === 'xs'
      ? 'h-8 w-8'
      : size === 'md'
        ? 'h-10 w-10'
        : 'h-8 w-8';
  const iconSize =
    size === 'xs'
      ? 'h-[16px] w-[16px]'
      : size === 'md'
        ? 'h-[19px] w-[19px]'
        : 'h-[18px] w-[18px]';

  const isDisabled = downloading || disabled;
  const label = disabled
    ? disabledReason || `Offline listening is not available for ${trackName}`
    : downloading
      ? `Saving ${trackName} for offline listening`
      : downloaded
        ? `Remove ${trackName} from downloads`
        : `Save ${trackName} for offline listening`;

  if (variant === 'pill') {
    return (
      <button
        type="button"
        disabled={isDisabled}
        onClick={(e) => {
          e.stopPropagation();
          onClick(e);
        }}
        aria-label={label}
        aria-pressed={downloaded}
        title={label}
        className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold tracking-tight backdrop-blur-md transition-all duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 ${
          downloaded
            ? 'border-violet-400/45 bg-[#8B5CF6]/20 text-[#EDE9FE] hover:border-violet-300/60 hover:bg-[#8B5CF6]/30 hover:text-white'
            : downloading
              ? 'border-violet-400/40 bg-[#8B5CF6]/15 text-[#DDD6FE]'
              : 'border-white/15 bg-white/[0.08] text-zinc-200 hover:border-violet-300/45 hover:bg-[#8B5CF6]/20 hover:text-white'
        } ${className}`}
      >
        <DownloadGlyph
          downloaded={downloaded}
          downloading={downloading}
          className={`h-4 w-4 ${downloaded || downloading ? 'text-[#A78BFA]' : 'text-current'}`}
        />
        <span>{downloading ? 'Saving…' : downloaded ? 'Downloaded' : 'Download'}</span>
      </button>
    );
  }

  if (variant === 'overlay') {
    return (
      <button
        type="button"
        disabled={isDisabled}
        onClick={(e) => {
          e.stopPropagation();
          onClick(e);
        }}
        aria-label={label}
        aria-pressed={downloaded}
        title={label}
        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/20 backdrop-blur-md transition-all duration-150 hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${
          downloaded
            ? 'border-violet-400/50 bg-black/75 text-[#A78BFA] shadow-[0_2px_12px_rgba(139,92,246,0.35)]'
            : downloading
              ? 'border-violet-400/50 bg-black/75 text-[#C4B5FD]'
              : 'border-white/20 bg-black/70 text-white/95 hover:border-violet-300/60 hover:bg-[#8B5CF6] hover:text-white'
        } ${className}`}
      >
        <DownloadGlyph downloaded={downloaded} downloading={downloading} className="h-[18px] w-[18px]" />
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={(e) => {
        e.stopPropagation();
        onClick(e);
      }}
      aria-label={label}
      aria-pressed={downloaded}
      title={label}
      className={`grid shrink-0 place-items-center rounded-full transition-colors duration-150 hover:bg-white/10 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 ${boxSize} ${
        downloaded
          ? 'text-[#8B5CF6] hover:text-[#A78BFA]'
          : downloading
            ? 'text-[#A78BFA]'
            : 'text-zinc-400 hover:text-white'
      } ${className}`}
    >
      <DownloadGlyph downloaded={downloaded} downloading={downloading} className={iconSize} />
    </button>
  );
}
