'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Volume2, VolumeX, SkipForward } from 'lucide-react';

export const IntroSplashOverlay: React.FC = () => {
  const pathname = usePathname();
  const isBookRoute = pathname?.startsWith('/panduan') || pathname?.startsWith('/modul');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [phase, setPhase] = useState<'playing' | 'fading' | 'done'>(
    isBookRoute ? 'done' : 'playing'
  );
  const [isMuted, setIsMuted] = useState(false);

  useEffect(() => {
    if (isBookRoute) {
      setPhase('done');
    }
  }, [isBookRoute]);

  const finishIntro = () => {
    setPhase((prev) => {
      if (prev !== 'playing') return prev;
      return 'fading';
    });
  };

  useEffect(() => {
    if (phase === 'fading') {
      const timer = window.setTimeout(() => {
        setPhase('done');
      }, 500);
      return () => window.clearTimeout(timer);
    }
  }, [phase]);

  useEffect(() => {
    if (isBookRoute) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const video = videoRef.current;
    let removeUnlockListeners: (() => void) | null = null;

    if (video) {
      video.muted = false;
      video.volume = 1;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Browser blocked unmuted autoplay on fresh load: play muted & auto-unmute on first interaction
          video.muted = true;
          setIsMuted(true);
          video.play().catch(() => {
            finishIntro();
          });

          const unlockAudio = () => {
            if (videoRef.current) {
              videoRef.current.muted = false;
              videoRef.current.volume = 1;
              setIsMuted(false);
            }
          };
          window.addEventListener('pointerdown', unlockAudio, { once: true });
          window.addEventListener('keydown', unlockAudio, { once: true });
          removeUnlockListeners = () => {
            window.removeEventListener('pointerdown', unlockAudio);
            window.removeEventListener('keydown', unlockAudio);
          };
        });
      }
    }

    // Safety fallback so users are never stuck if video stalls
    const safetyTimer = window.setTimeout(() => {
      finishIntro();
    }, 10500);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(safetyTimer);
      if (removeUnlockListeners) removeUnlockListeners();
    };
  }, []);

  useEffect(() => {
    if (phase === 'done') {
      document.body.style.overflow = '';
    }
  }, [phase]);

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !isMuted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted) {
      video.volume = 1;
    }
  };

  if (phase === 'done') {
    return null;
  }

  return (
    <div
      role="status"
      aria-label="Memuat J-TRAIN"
      style={{ backgroundColor: '#FFFFFF' }}
      className={`fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden transition-opacity duration-500 ${
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <video
        ref={videoRef}
        src="/videos/jtrain-intro.mp4"
        autoPlay
        muted={isMuted}
        playsInline
        preload="auto"
        onEnded={finishIntro}
        onError={finishIntro}
        className="w-full h-full object-contain md:object-cover select-none"
      />

      {/* Subtle Controls (Bottom Right) */}
      <div className="fixed bottom-5 right-5 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={toggleMute}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#111827]/75 hover:bg-[#111827]/90 border border-black/15 text-white text-xs font-semibold backdrop-blur-md shadow-sm transition-colors"
          aria-label={isMuted ? 'Aktifkan suara intro' : 'Bisukan suara intro'}
        >
          {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          <span>{isMuted ? 'Suara Mati' : 'Suara Aktif'}</span>
        </button>

        <button
          type="button"
          onClick={finishIntro}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#B91C1C]/90 hover:bg-[#991B1B] border border-[#B91C1C]/30 text-white text-xs font-bold backdrop-blur-md shadow-sm transition-colors"
        >
          <span>Lewati</span>
          <SkipForward className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
