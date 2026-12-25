import { ArrowRight, Check, Music2, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  combinePreferences,
  MUSIC_GENRES,
  MUSIC_MOODS,
  partitionPreferences,
  type GenreId,
  type MoodId,
} from '../utils/tasteTaxonomy';
import { LiveWallpaper } from './LiveWallpaper';

const QUICK_GENRES = MUSIC_GENRES.slice(0, 6);
const QUICK_MOODS = MUSIC_MOODS.slice(0, 6);

interface WelcomeExperienceProps {
  hasCompletedSetup: boolean;
  initialMoods: string[];
  onComplete: (moods: string[]) => void;
}

export function WelcomeExperience({
  hasCompletedSetup: _hasCompletedSetup,
  initialMoods,
  onComplete,
}: WelcomeExperienceProps) {
  const initialPart = partitionPreferences(initialMoods);
  const [stage, setStage] = useState<'intro' | 'taste'>('intro');
  const [selectedGenres, setSelectedGenres] = useState<GenreId[]>(initialPart.genres);
  const [selectedMoods, setSelectedMoods] = useState<MoodId[]>(initialPart.moods);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onComplete(initialMoods);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [initialMoods, onComplete]);

  const toggleGenre = (genre: GenreId) => {
    setSelectedGenres((current) =>
      current.includes(genre) ? current.filter((item) => item !== genre) : [...current, genre]
    );
  };

  const toggleMood = (mood: MoodId) => {
    setSelectedMoods((current) =>
      current.includes(mood) ? current.filter((item) => item !== mood) : [...current, mood]
    );
  };

  const totalPicked = selectedGenres.length + selectedMoods.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to MusicKK"
      className="fixed inset-0 z-[100] flex min-h-[100dvh] items-center justify-center overflow-y-auto bg-[var(--bg-shell)] px-5 py-8 text-white"
    >
      {/* Top right escape hatch - never trapped */}
      <button
        type="button"
        onClick={() => onComplete(initialMoods)}
        className="absolute right-5 top-5 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/40 px-3.5 py-1.5 text-xs font-bold text-zinc-200 shadow-lg backdrop-blur-md transition hover:bg-white/15 hover:text-white active:scale-95"
      >
        Skip to Music →
      </button>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 isolate overflow-hidden"
        style={{ clipPath: 'inset(0)' }}
      >
        <LiveWallpaper
          surface="ambient"
          className="h-full w-full"
          objectPositionClassName="object-[50%_58%]"
        />
        <div className="absolute -inset-px bg-gradient-to-b from-[var(--bg-shell)]/55 via-[var(--bg-shell)]/70 to-[var(--bg-shell)]" />
        <div className="welcome-orb absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-[#8B5CF6]/20 blur-[110px]" />
      </div>

      {stage === 'intro' ? (
        <section className="relative z-10 flex w-full max-w-md flex-col items-center text-center">
          <div className="welcome-mark relative mb-8 grid h-28 w-28 place-items-center rounded-[2rem] border border-violet-300/30 bg-[#120b24]/80 shadow-[0_0_80px_rgba(139,92,246,0.35)] backdrop-blur-md">
            <img
              src="/musick-mark.svg"
              alt=""
              className="h-full w-full rounded-[2rem]"
              onError={(e) => {
                // Graceful fallback to initial badge if svg is unavailable
                e.currentTarget.style.display = 'none';
              }}
            />
            <span className="welcome-ring absolute -inset-3 rounded-[2.5rem] border border-violet-300/25" />
          </div>
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.38em] text-[#DDD6FE] drop-shadow">
            Your sound. Your space.
          </p>
          <h1 className="text-5xl font-black tracking-[-0.07em] drop-shadow sm:text-6xl">
            MusicKK<span className="text-[#A78BFA]">.</span>
          </h1>
          <p className="mt-4 max-w-md text-balance text-sm leading-6 text-zinc-200 drop-shadow">
            One place for the music you love, wherever you find it.
          </p>
          <div className="mt-8 flex w-full max-w-xs flex-col gap-2.5">
            <button
              type="button"
              onClick={() => onComplete(initialMoods)}
              className="musickk-glow-btn inline-flex min-h-13 w-full items-center justify-center gap-2.5 rounded-full px-7 text-sm font-extrabold transition-transform active:scale-[0.98]"
            >
              Start Listening <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setStage('taste')}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 text-xs font-bold text-zinc-300 backdrop-blur-md transition hover:bg-white/10 hover:text-white"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#A78BFA]" /> Choose Genres &amp; Moods
            </button>
          </div>
          <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.22em] text-zinc-400">
            Made for your listening mood
          </p>
        </section>
      ) : (
        <section className="relative z-10 w-full max-w-lg rounded-3xl border border-violet-300/15 bg-[#0e091b]/92 p-6 shadow-2xl backdrop-blur-xl">
          <div className="mb-5 flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl border border-violet-400/25 bg-[#8B5CF6]/20 text-[#A78BFA]">
              <Music2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#DDD6FE]">A quick first step</p>
              <p className="text-xs text-zinc-400">Refine languages and artists anytime in Personalise.</p>
            </div>
          </div>

          <h2 className="text-2xl font-black tracking-tight sm:text-3xl">
            Tune your starting sound
          </h2>

          <div className="mt-5 space-y-5">
            <div>
              <h3 className="mb-2 text-xs font-semibold text-zinc-300">Genres</h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {QUICK_GENRES.map((genre) => {
                  const active = selectedGenres.includes(genre.id);
                  return (
                    <button
                      key={genre.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleGenre(genre.id)}
                      className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 text-left text-xs font-bold transition ${
                        active
                          ? 'border-violet-400/80 bg-[#8B5CF6]/25 text-white'
                          : 'border-white/10 bg-black/35 text-zinc-200 hover:bg-white/[0.08]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2 truncate">
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: genre.accentDot }}
                        />
                        <span className="truncate">{genre.label}</span>
                      </span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#C4B5FD]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold text-zinc-300">Moods</h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {QUICK_MOODS.map((mood) => {
                  const active = selectedMoods.includes(mood.id);
                  return (
                    <button
                      key={mood.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleMood(mood.id)}
                      className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 text-left text-xs font-bold transition ${
                        active
                          ? 'border-white/75 bg-white text-[#0b0714]'
                          : 'border-white/10 bg-black/35 text-zinc-200 hover:bg-white/[0.08]'
                      }`}
                    >
                      <span className="truncate">{mood.label}</span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onComplete(totalPicked ? combinePreferences(selectedGenres, selectedMoods) : initialMoods)
            }
            className="musickk-glow-btn mt-6 flex min-h-13 w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-extrabold transition-transform active:scale-[0.99]"
          >
            <Sparkles className="h-4 w-4" />
            {totalPicked ? 'Build my music space' : 'Continue to Music'}
          </button>
          <button
            type="button"
            onClick={() => onComplete(initialMoods)}
            className="mt-2 min-h-10 w-full text-xs font-semibold text-zinc-400 hover:text-white"
          >
            Skip for now
          </button>
        </section>
      )}
    </div>
  );
}
