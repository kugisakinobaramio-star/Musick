import { ArrowRight, Music2 } from 'lucide-react';

interface WelcomeExperienceProps {
  hasCompletedSetup: boolean;
  initialMoods: string[];
  onComplete: (moods: string[]) => void;
}

export function WelcomeExperience({ initialMoods, onComplete }: WelcomeExperienceProps) {
  return (
    <div className="fixed inset-0 z-[100] flex min-h-[100dvh] items-center justify-center overflow-y-auto bg-[#050906] px-5 py-8 text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="welcome-orb absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-[#38d879]/15 blur-[100px]" />
        <div className="absolute bottom-[-14rem] right-[-8rem] h-80 w-80 rounded-full bg-[#1b8e53]/10 blur-[90px]" />
      </div>
      <section className="relative z-10 flex w-full max-w-md flex-col items-center text-center">
        <div className="welcome-mark relative mb-8 grid h-32 w-32 place-items-center rounded-[2.2rem] border border-[#8bffae]/20 bg-[#0c1710] shadow-[0_0_90px_rgba(69,224,124,0.16)]">
          <img src="/musick-mark.svg" alt="" className="h-full w-full rounded-[2.2rem]" />
          <span className="welcome-ring absolute -inset-3 rounded-[2.7rem] border border-[#7ee2a8]/20" />
        </div>
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.38em] text-[#83e9a7]">Your sound. Your space.</p>
        <h1 className="text-5xl font-black tracking-[-0.07em] sm:text-6xl">MusicKK<span className="text-[#75e99b]">.</span></h1>
        <p className="mt-4 max-w-xs text-sm leading-6 text-zinc-400">Your music, your library and a discovery feed that learns as you listen.</p>
        <button type="button" onClick={() => onComplete(initialMoods)} className="mt-10 inline-flex min-h-14 w-full max-w-xs items-center justify-center gap-3 rounded-full bg-[#79e99f] px-7 text-sm font-extrabold text-[#07110a] shadow-[0_10px_36px_rgba(69,224,124,0.2)] transition-transform active:scale-[0.98]">
          <Music2 className="h-4 w-4" /> Open MusicKK <ArrowRight className="h-4 w-4" />
        </button>
        <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.22em] text-zinc-600">Personalisation is optional and can be changed anytime</p>
      </section>
    </div>
  );
}
