'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Dices, Play, RotateCcw, Sparkles } from 'lucide-react';
import confetti from 'canvas-confetti';
import { MimicClip } from '@/lib/data/mimicSeiyuData';

function playSpinAudioSequence(durationMs = 3850): () => void {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return () => {};

  const ctx = new AudioCtx();
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;
  const totalSec = durationMs / 1000;
  // Schedule decelerating wooden-peg ticks across the spin duration
  const tickCount = 34;
  for (let i = 0; i < tickCount; i++) {
    // Ease-in progress in time -> fast ticks early, slow suspenseful ticks at the end
    const u = i / (tickCount - 1);
    const t = now + Math.pow(u, 2.35) * (totalSec - 0.12);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const freq = 920 - u * 260;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(240, t + 0.028);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.16, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.032);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.036);
  }

  // Crisp celebratory win chime right when the wheel lands
  const chimeStart = now + totalSec;
  const notes = [587.33, 739.99, 880.0, 1174.66]; // D5 - F#5 - A5 - D6
  notes.forEach((freq, idx) => {
    const t = chimeStart + idx * 0.065;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.45);
  });

  const closeTimer = window.setTimeout(() => {
    ctx.close().catch(() => {});
  }, durationMs + 900);

  return () => {
    window.clearTimeout(closeTimer);
    ctx.close().catch(() => {});
  };
}

export type GenderFilter = 'all' | 'male' | 'female';

interface SeiyuSpinWheelProps {
  clips: MimicClip[];
  onStartSingleClip: (clip: MimicClip) => void;
}

const SLICE_PALETTE = [
  '#B91C1C', // Crimson
  '#1E3A5F', // Deep Indigo
  '#D97706', // Warm Gold
  '#0F766E', // Jade Teal
  '#9F1239', // Sakura Berry
  '#4338CA', // Royal Indigo
  '#B45309', // Amber Bronze
  '#047857', // Emerald
  '#BE185D', // Rose
];

function polarToCartesian(cx: number, cy: number, r: number, angleDegFromTop: number) {
  const rad = ((angleDegFromTop - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSlicePath(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, endAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)} Z`;
}

export const SeiyuSpinWheel: React.FC<SeiyuSpinWheelProps> = ({
  clips,
  onStartSingleClip,
}) => {
  const [genderFilter, setGenderFilter] = useState<GenderFilter>('all');
  const [rotation, setRotation] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [selectedClip, setSelectedClip] = useState<MimicClip | null>(null);
  const [showRevealModal, setShowRevealModal] = useState(false);
  const spinTimerRef = useRef<number | null>(null);
  const revealTimerRef = useRef<number | null>(null);
  const stopAudioRef = useRef<(() => void) | null>(null);

  const filteredClips = useMemo(() => {
    if (genderFilter === 'all') return clips;
    return clips.filter((c) => c.voiceGender === genderFilter);
  }, [clips, genderFilter]);

  const maleCount = useMemo(() => clips.filter((c) => c.voiceGender === 'male').length, [clips]);
  const femaleCount = useMemo(() => clips.filter((c) => c.voiceGender === 'female').length, [clips]);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
      if (revealTimerRef.current) window.clearTimeout(revealTimerRef.current);
      if (stopAudioRef.current) stopAudioRef.current();
    };
  }, []);

  const handleFilterChange = (next: GenderFilter) => {
    if (isSpinning) return;
    setGenderFilter(next);
    setSelectedClip(null);
    setShowRevealModal(false);
    setRotation(0);
  };

  const handleSpin = () => {
    if (isSpinning || filteredClips.length === 0) return;

    if (revealTimerRef.current) window.clearTimeout(revealTimerRef.current);
    if (stopAudioRef.current) stopAudioRef.current();

    setIsSpinning(true);
    setSelectedClip(null);
    setShowRevealModal(false);

    // Play decelerating spin wheel ticks + landing chime
    stopAudioRef.current = playSpinAudioSequence(3850);

    const n = filteredClips.length;
    const sliceAngle = 360 / n;
    const pickedIndex = Math.floor(Math.random() * n);
    const sliceCenter = (pickedIndex + 0.5) * sliceAngle;
    const jitter = (Math.random() - 0.5) * sliceAngle * 0.45;
    const targetMod = (360 - (sliceCenter + jitter) + 360) % 360;
    const currentMod = ((rotation % 360) + 360) % 360;
    const delta = (targetMod - currentMod + 360) % 360;
    const extraSpins = (5 + Math.floor(Math.random() * 2)) * 360;
    const nextRotation = rotation + extraSpins + delta;

    setRotation(nextRotation);

    spinTimerRef.current = window.setTimeout(() => {
      setIsSpinning(false);
      setSelectedClip(filteredClips[pickedIndex]);
      setShowRevealModal(true);
      confetti({ particleCount: 60, spread: 68, origin: { y: 0.58 } });

      // Auto-dismiss brief pop-up after 1.5 seconds
      revealTimerRef.current = window.setTimeout(() => {
        setShowRevealModal(false);
      }, 1500);
    }, 3900);
  };

  const n = Math.max(1, filteredClips.length);
  const sliceAngle = 360 / n;
  const cx = 170;
  const cy = 170;
  const radius = 158;
  const labelFontSize = n <= 12 ? 12 : n <= 20 ? 9.5 : n <= 32 ? 7.6 : 6.4;
  const sliceStrokeWidth = n <= 16 ? 1.6 : n <= 32 ? 0.95 : 0.65;

  return (
    <div className="panel-washi-pagoda rounded-3xl border border-[#E6DCD0] p-5 sm:p-6 space-y-4">
      {/* Header & Gender Filter Pills */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Dices className="w-4 h-4 text-crimson" />
            <h2 className="text-xs font-black uppercase tracking-wider text-sumi">
              Spin Wheel Satuan
            </h2>
          </div>
          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-white/80 text-sumi-charcoal border border-sumi-border">
            {filteredClips.length} Karakter
          </span>
        </div>

        {/* 3 Filter Pills: Semua | Cowok | Cewek */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-white/75 border border-sumi-border">
          {(
            [
              { id: 'all', label: `Semua (${clips.length})` },
              { id: 'male', label: `Cowok (${maleCount})` },
              { id: 'female', label: `Cewek (${femaleCount})` },
            ] as const
          ).map((opt) => {
            const active = genderFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={isSpinning}
                onClick={() => handleFilterChange(opt.id)}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold transition-all ${
                  active
                    ? 'bg-crimson text-white shadow-2xs'
                    : 'text-sumi-charcoal hover:text-crimson'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* SVG Spin Wheel */}
      <div className="relative flex flex-col items-center justify-center py-1">
        {/* Top Crimson Pointer Triangle */}
        <div className="relative z-20 -mb-2.5 drop-shadow-md">
          <svg width="26" height="22" viewBox="0 0 26 22" fill="none">
            <path
              d="M13 21L2 3C1.4 2 2.1 1 3.2 1H22.8C23.9 1 24.6 2 24 3L13 21Z"
              fill="#B91C1C"
              stroke="#FFFFFF"
              strokeWidth="2"
            />
          </svg>
        </div>

        {/* Rotating Wheel Container */}
        <div className="relative w-[280px] h-[280px] sm:w-[320px] sm:h-[320px]">
          <svg
            viewBox="0 0 340 340"
            className="w-full h-full drop-shadow-lg select-none"
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: isSpinning
                ? 'transform 3.85s cubic-bezier(0.16, 0.85, 0.22, 1)'
                : 'none',
            }}
          >
            {/* Outer Gold/Paper Rim */}
            <circle cx={cx} cy={cy} r={radius + 6} fill="#FAF7F2" stroke="#D4AF37" strokeWidth="3" />

            {filteredClips.map((clip, i) => {
              const startAngle = i * sliceAngle;
              const endAngle = (i + 1) * sliceAngle;
              const midAngle = startAngle + sliceAngle / 2;
              const fill = SLICE_PALETTE[i % SLICE_PALETTE.length];
              const labelPos = polarToCartesian(cx, cy, radius * (n > 20 ? 0.70 : 0.63), midAngle);
              const shortName =
                clip.character.split(' ').length > 1
                  ? clip.character.split(' ')[clip.character.split(' ').length - 1]
                  : clip.character;

              return (
                <g key={clip.id}>
                  <path
                    d={describeSlicePath(cx, cy, radius, startAngle, endAngle)}
                    fill={fill}
                    stroke="#FFFDF9"
                    strokeWidth={sliceStrokeWidth}
                  />
                  <text
                    x={labelPos.x}
                    y={labelPos.y}
                    fill="#FFFFFF"
                    fontSize={labelFontSize}
                    fontWeight="800"
                    textAnchor="middle"
                    dominantBaseline="central"
                    transform={`rotate(${midAngle - 90}, ${labelPos.x}, ${labelPos.y})`}
                    style={{ textShadow: '0 1px 2px rgba(0,0,0,0.75)' }}
                  >
                    {shortName.length > 10 ? `${shortName.slice(0, 9)}…` : shortName}
                  </text>
                </g>
              );
            })}

            {/* Center Hub */}
            <circle cx={cx} cy={cy} r="22" fill="#FFFDF9" stroke="#B91C1C" strokeWidth="3.5" />
            <circle cx={cx} cy={cy} r="8" fill="#B91C1C" />
          </svg>
        </div>
      </div>

      {/* Action Button or Selected Result Card */}
      {selectedClip && !isSpinning ? (
        <div className="p-3.5 rounded-2xl bg-white/90 border-2 border-crimson/50 space-y-2.5 animate-in fade-in zoom-in-95 duration-200">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-crimson">
                <Sparkles className="w-3 h-3" />
                <span>Karakter Terpilih!</span>
              </div>
              <div className="text-sm font-black text-sumi mt-0.5">
                {selectedClip.character}{' '}
                <span className="text-xs font-semibold text-sumi-muted">
                  • {selectedClip.anime}
                </span>
              </div>
              <p className="text-xs font-jp font-bold text-sumi mt-0.5">
                「{selectedClip.japanese}」
              </p>
            </div>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-washi border border-sumi-border text-sumi-charcoal shrink-0">
              {selectedClip.durationSec.toFixed(1)}s
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSpin}
              className="px-3.5 py-2.5 rounded-xl bg-washi hover:bg-white border border-sumi-border text-sumi text-xs font-bold flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Putar Lagi</span>
            </button>
            <button
              type="button"
              onClick={() => onStartSingleClip(selectedClip)}
              className="flex-1 py-2.5 px-3 rounded-xl bg-crimson hover:bg-crimson-dark text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              <span>Latihan Karakter Ini</span>
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleSpin}
          disabled={isSpinning}
          className="w-full py-3 rounded-2xl bg-crimson hover:bg-crimson-dark disabled:opacity-70 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.98]"
        >
          <Dices className={`w-4 h-4 ${isSpinning ? 'animate-spin' : ''}`} />
          <span>{isSpinning ? 'Memutar Roda Karakter...' : 'Putar Roda (Latihan Satuan)'}</span>
        </button>
      )}

      {/* Brief 1.5s Character Reveal Pop-up (Name + Anime only) */}
      {showRevealModal && selectedClip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4 pointer-events-none animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-xs w-full px-6 py-5 shadow-2xl border-2 border-crimson/50 text-center space-y-1.5 animate-in zoom-in-95 duration-150">
            <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-crimson-tint text-crimson text-[10px] font-black uppercase tracking-wider">
              <Sparkles className="w-3 h-3" />
              <span>Karakter Terpilih</span>
            </div>
            <h3 className="text-2xl font-black text-sumi tracking-tight">
              {selectedClip.character}
            </h3>
            <p className="text-xs font-bold text-crimson">
              {selectedClip.anime}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
