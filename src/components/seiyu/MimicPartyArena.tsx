'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Mic,
  Play,
  Square,
  RotateCcw,
  Users,
  User,
  Sparkles,
  Trophy,
  Volume2,
  Film,
  ArrowRight,
  Plus,
  Trash2,
  Loader2,
  CheckCircle2,
  Clapperboard,
  AlertCircle,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { MIMIC_CLIPS, MimicClip } from '@/lib/data/mimicSeiyuData';
import {
  analyzeMimicAttempt,
  extractReferenceWaveform,
  MimicScoreResult,
} from '@/lib/utils/mimicAudioScorer';
import { SeiyuSpinWheel } from '@/components/seiyu/SeiyuSpinWheel';
import { useAppStore } from '@/lib/data/store';

type GameMode = 'solo' | 'party';
type ScreenPhase = 'lobby' | 'playing' | 'summary';
type TurnStage = 'watch' | 'countdown' | 'recording' | 'analyzing' | 'result';

interface RecordedTake {
  roundIndex: number;
  clip: MimicClip;
  playerName: string;
  audioUrl: string;
  score: MimicScoreResult;
}

interface MimicPartyArenaProps {
  defaultPlayerName?: string;
}

function shuffleClips(list: MimicClip[]): MimicClip[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const MimicPartyArena: React.FC<MimicPartyArenaProps> = ({
  defaultPlayerName = 'Pemain 1',
}) => {
  // Lobby State
  const [mode, setMode] = useState<GameMode>('solo');
  const [players, setPlayers] = useState<string[]>([defaultPlayerName, 'Pemain 2']);
  const [roundCount, setRoundCount] = useState<number>(Math.min(5, MIMIC_CLIPS.length));
  const [screen, setScreen] = useState<ScreenPhase>('lobby');

  // Match State
  const LEAD_IN_SEC = 0;
  const LEAD_OUT_SEC = 0;
  const SPECTRUM_BINS = 48;

  const [deck, setDeck] = useState<MimicClip[]>([]);
  const [roundIdx, setRoundIdx] = useState(0);
  const [playerIdx, setPlayerIdx] = useState(0);
  const [turnStage, setTurnStage] = useState<TurnStage>('watch');
  const [recSubStage, setRecSubStage] = useState<'lead-in' | 'speak' | 'lead-out'>('lead-in');
  const [countdownNum, setCountdownNum] = useState(3);
  const [recordProgress, setRecordProgress] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [liveSpectrum, setLiveSpectrum] = useState<number[]>(() => new Array(SPECTRUM_BINS).fill(0));
  const [refTimelineBars, setRefTimelineBars] = useState<number[]>(() => new Array(SPECTRUM_BINS).fill(6));
  const [micError, setMicError] = useState<string | null>(null);
  const micLevelRef = useRef(0);

  // Current Take & History
  const [currentResult, setCurrentResult] = useState<RecordedTake | null>(null);
  const [takes, setTakes] = useState<RecordedTake[]>([]);
  const [playbackMode, setPlaybackMode] = useState<'idle' | 'original' | 'dub'>('idle');
  const [summaryPlayingId, setSummaryPlayingId] = useState<string | null>(null);

  // Media Refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const summaryVideoRef = useRef<HTMLVideoElement | null>(null);
  const dubAudioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const animFrameRef = useRef<number | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const analyserCtxRef = useRef<AudioContext | null>(null);
  const objectUrlsRef = useRef<string[]>([]);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);
  const recognizedTextRef = useRef<string>('');
  const speechSupportedRef = useRef<boolean>(false);

  const activePlayers = mode === 'solo' ? [players[0] || defaultPlayerName] : players.map((p, i) => p.trim() || `Pemain ${i + 1}`);
  const currentClip: MimicClip | undefined = deck[roundIdx];
  const currentPlayerName = activePlayers[playerIdx] || 'Pemain 1';

  const cleanupRecordingHardware = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (analyserCtxRef.current) {
      analyserCtxRef.current.close().catch(() => {});
      analyserCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const stopAllPlayback = useCallback(() => {
    if (videoRef.current) {
      videoRef.current.pause();
    }
    if (summaryVideoRef.current) {
      summaryVideoRef.current.pause();
    }
    if (dubAudioRef.current) {
      dubAudioRef.current.pause();
      dubAudioRef.current.currentTime = 0;
    }
    setPlaybackMode('idle');
    setSummaryPlayingId(null);
  }, []);

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      cleanupRecordingHardware();
      stopAllPlayback();
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [cleanupRecordingHardware, stopAllPlayback]);

  // Pre-extract real anime reference waveform into the 48-bin timeline
  useEffect(() => {
    if (!currentClip) return;
    let cancelled = false;

    extractReferenceWaveform(currentClip.videoSrc, SPECTRUM_BINS).then((speechWave) => {
      if (cancelled) return;
      setRefTimelineBars(speechWave.map((v) => Math.max(10, v)));
    });

    return () => {
      cancelled = true;
    };
  }, [currentClip]);

  const startGame = () => {
    stopAllPlayback();
    cleanupRecordingHardware();
    const shuffled = shuffleClips(MIMIC_CLIPS).slice(0, Math.min(roundCount, MIMIC_CLIPS.length));
    setDeck(shuffled);
    setRoundIdx(0);
    setPlayerIdx(0);
    setTakes([]);
    setCurrentResult(null);
    setTurnStage('watch');
    setMicError(null);
    setScreen('playing');
  };

  const startSingleClip = (clip: MimicClip) => {
    stopAllPlayback();
    cleanupRecordingHardware();
    setMode('solo');
    setDeck([clip]);
    setRoundIdx(0);
    setPlayerIdx(0);
    setTakes([]);
    setCurrentResult(null);
    setTurnStage('watch');
    setMicError(null);
    setScreen('playing');
  };

  const playOriginalClip = () => {
    if (!videoRef.current) return;
    stopAllPlayback();
    const v = videoRef.current;
    v.currentTime = 0;
    v.muted = false;
    v.volume = 1;
    setPlaybackMode('original');
    v.play().catch(() => setPlaybackMode('idle'));
  };

  const playDubbedClip = (audioUrl: string) => {
    if (!videoRef.current) return;
    stopAllPlayback();
    const v = videoRef.current;
    const audio = new Audio(audioUrl);
    audio.volume = 1;
    audio.muted = false;
    dubAudioRef.current = audio;

    v.currentTime = 0;
    v.muted = true;
    setPlaybackMode('dub');

    const startSynced = () => {
      try {
        if (Number.isFinite(audio.duration) && audio.duration > LEAD_IN_SEC + 0.4) {
          audio.currentTime = Math.max(0, LEAD_IN_SEC - 0.08);
        }
      } catch {
        // ignore seek error on streamable webm
      }
      v.play().catch(() => {});
      audio.play().catch(() => setPlaybackMode('idle'));
    };

    audio.onended = () => {
      v.pause();
      setPlaybackMode('idle');
    };
    v.onended = () => {
      // Allow up to 1s tail audio to finish naturally
    };

    if (audio.readyState >= 1) {
      startSynced();
    } else {
      audio.addEventListener('loadedmetadata', startSynced, { once: true });
      audio.load();
    }
  };

  const stopRecordingNow = useCallback(() => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      // Do NOT stop MediaStream tracks here! Let recorder.onstop fire after flushing final chunks.
      mediaRecorderRef.current.stop();
    } else {
      cleanupRecordingHardware();
    }
  }, [cleanupRecordingHardware]);

  const beginRecordingSynced = useCallback(async () => {
    if (!currentClip) return;
    setMicError(null);
    chunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      // Setup live VU meter & spectrogram feed
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const actx = new AudioCtx();
      if (actx.state === 'suspended') {
        await actx.resume().catch(() => {});
      }
      analyserCtxRef.current = actx;
      const source = actx.createMediaStreamSource(stream);
      const analyser = actx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const dataArr = new Uint8Array(analyser.frequencyBinCount);

      const updateMeter = () => {
        analyser.getByteTimeDomainData(dataArr);
        let sum = 0;
        let peak = 0;
        for (let i = 0; i < dataArr.length; i++) {
          const v = Math.abs((dataArr[i] - 128) / 128);
          sum += v * v;
          if (v > peak) peak = v;
        }
        const rms = Math.sqrt(sum / dataArr.length);
        // Responsive non-linear visual gain so normal speech draws crisp tall/short bars
        const boosted = Math.pow(Math.max(peak * 0.75, rms * 1.8), 0.55) * 135;
        const lvl = peak < 0.015 ? 6 : Math.min(100, Math.round(boosted));
        micLevelRef.current = lvl;
        setMicLevel(lvl);
        animFrameRef.current = requestAnimationFrame(updateMeter);
      };
      updateMeter();

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        // Stop speech recognition first & give it 250ms to emit final Japanese transcript
        if (speechRecRef.current) {
          try {
            speechRecRef.current.stop();
          } catch {
            // ignore
          }
          speechRecRef.current = null;
        }
        cleanupRecordingHardware();
        setTurnStage('analyzing');

        await new Promise((r) => window.setTimeout(r, 260));

        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const audioUrl = URL.createObjectURL(blob);
        objectUrlsRef.current.push(audioUrl);

        const score = await analyzeMimicAttempt(currentClip.videoSrc, blob, {
          leadInSec: LEAD_IN_SEC,
          leadOutSec: LEAD_OUT_SEC,
          recognizedText: recognizedTextRef.current,
          speechRecognitionSupported: speechSupportedRef.current,
          targetJapanese: currentClip.japanese,
          targetFuriganaHtml: currentClip.furiganaHtml,
        });
        const take: RecordedTake = {
          roundIndex: roundIdx,
          clip: currentClip,
          playerName: currentPlayerName,
          audioUrl,
          score,
        };
        setCurrentResult(take);
        setTakes((prev) => {
          const filtered = prev.filter(
            (t) => !(t.roundIndex === roundIdx && t.playerName === currentPlayerName)
          );
          return [...filtered, take];
        });
        setTurnStage('result');

        // Record real score & live submission to student progress + Sensei Hub
        useAppStore.getState().submitPracticeResult({
          set_id: `mimic-${currentClip.id}`,
          category: 'seiyu',
          score: score.totalScore,
          total_questions: 1,
          correct_answers: score.totalScore >= 70 ? 1 : 0,
          time_spent_seconds: Math.max(1, Math.round(currentClip.durationSec)),
          set_title: `Mimic Seiyu: ${currentClip.character} (${currentClip.anime})`,
          type: 'voice_practiced',
        });

        if (score.totalScore >= 85) {
          confetti({ particleCount: 55, spread: 60, origin: { y: 0.65 } });
        }
      };

      // Start parallel Japanese Speech Recognition (ja-JP) for strict pronunciation check
      recognizedTextRef.current = '';
      speechSupportedRef.current = false;
      const win = window as unknown as {
        SpeechRecognition?: new () => {
          lang: string;
          continuous: boolean;
          interimResults: boolean;
          onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
          onerror: (() => void) | null;
          start: () => void;
          stop: () => void;
        };
        webkitSpeechRecognition?: new () => {
          lang: string;
          continuous: boolean;
          interimResults: boolean;
          onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
          onerror: (() => void) | null;
          start: () => void;
          stop: () => void;
        };
      };
      const SpeechRecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (SpeechRecCtor) {
        try {
          const rec = new SpeechRecCtor();
          rec.lang = 'ja-JP';
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (ev) => {
            let full = '';
            for (let i = 0; i < ev.results.length; i++) {
              full += ev.results[i][0]?.transcript || '';
            }
            recognizedTextRef.current = full.trim();
          };
          rec.onerror = () => {
            // Keep acoustic scoring active even if speech recognition errors
          };
          rec.start();
          speechRecRef.current = rec;
          speechSupportedRef.current = true;
        } catch {
          speechSupportedRef.current = false;
        }
      }

      // Direct sync: start video (muted) and recording immediately after 3-2-1 countdown
      const totalSec = currentClip.durationSec;
      const totalMs = Math.round(totalSec * 1000);

      setTurnStage('recording');
      setRecSubStage('speak');
      setRecordProgress(0);
      setLiveSpectrum(new Array(SPECTRUM_BINS).fill(0));

      // Emit chunks every 100ms so audio is never lost!
      recorder.start(100);

      if (videoRef.current) {
        videoRef.current.currentTime = 0;
        videoRef.current.muted = true;
        videoRef.current.play().catch(() => {});
      }

      const startedAt = Date.now();
      recordTimerRef.current = window.setInterval(() => {
        const elapsed = Date.now() - startedAt;
        const pct = Math.min(100, (elapsed / totalMs) * 100);
        setRecordProgress(pct);

        // Update live rolling spectrogram bin
        const binIdx = Math.min(SPECTRUM_BINS - 1, Math.floor((elapsed / totalMs) * SPECTRUM_BINS));
        const curLvl = micLevelRef.current;
        setLiveSpectrum((prev) => {
          const next = [...prev];
          next[binIdx] = Math.max(next[binIdx], Math.max(8, curLvl));
          return next;
        });

        if (elapsed >= totalMs) {
          stopRecordingNow();
        }
      }, 50);
    } catch {
      cleanupRecordingHardware();
      setMicError('Izin mikrofon ditolak atau tidak ditemukan. Aktifkan izin mikrofon di browser lalu coba lagi.');
      setTurnStage('watch');
    }
  }, [currentClip, currentPlayerName, roundIdx, cleanupRecordingHardware, stopRecordingNow]);

  const triggerCountdownAndRecord = () => {
    stopAllPlayback();
    setMicError(null);
    setTurnStage('countdown');
    setCountdownNum(3);

    let step = 3;
    const id = window.setInterval(() => {
      step -= 1;
      if (step > 0) {
        setCountdownNum(step);
      } else {
        window.clearInterval(id);
        beginRecordingSynced();
      }
    }, 850);
  };

  const handleNextStep = () => {
    stopAllPlayback();
    setCurrentResult(null);

    if (playerIdx + 1 < activePlayers.length) {
      setPlayerIdx(playerIdx + 1);
      setTurnStage('watch');
      return;
    }

    if (roundIdx + 1 < deck.length) {
      setRoundIdx(roundIdx + 1);
      setPlayerIdx(0);
      setTurnStage('watch');
      return;
    }

    // Match finished!
    setScreen('summary');
    confetti({ particleCount: 90, spread: 80, origin: { y: 0.6 } });
  };

  const playSummaryTake = (take: RecordedTake, key: string) => {
    stopAllPlayback();
    setSummaryPlayingId(key);
    setTimeout(() => {
      const v = summaryVideoRef.current;
      const audio = new Audio(take.audioUrl);
      audio.volume = 1;
      audio.muted = false;
      dubAudioRef.current = audio;

      const startSynced = () => {
        try {
          if (Number.isFinite(audio.duration) && audio.duration > LEAD_IN_SEC + 0.4) {
            audio.currentTime = Math.max(0, LEAD_IN_SEC - 0.08);
          }
        } catch {
          // ignore seek error
        }
        if (v) {
          v.src = take.clip.videoSrc;
          v.currentTime = 0;
          v.muted = true;
          v.play().catch(() => {});
        }
        audio.play().catch(() => setSummaryPlayingId(null));
      };

      audio.onended = () => {
        if (v) v.pause();
        setSummaryPlayingId(null);
      };

      if (audio.readyState >= 1) {
        startSynced();
      } else {
        audio.addEventListener('loadedmetadata', startSynced, { once: true });
        audio.load();
      }
    }, 60);
  };

  // =========================================================================
  // PHASE 1: LOBBY
  // =========================================================================
  if (screen === 'lobby') {
    return (
      <div className="space-y-4">
        {/* Hero Header */}
        <div className="panel-frost-glass rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-crimson-tint text-crimson text-[11px] font-black uppercase tracking-wider">
              <Clapperboard className="w-3.5 h-3.5" />
              <span>Mimic Seiyu Party • Beta ({MIMIC_CLIPS.length} Klip Anime)</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-sumi tracking-tight">
              Tantangan Sulih Suara Anime <span className="font-jp text-crimson">(声真似パーティ)</span>
            </h1>
            <p className="text-xs sm:text-sm text-sumi-charcoal max-w-2xl">
              Tonton cuplikan adegan anime 2–5 detik, tirukan akting seiyuu-nya dalam 1 kali take, lalu dengarkan hasil dubbing-mu langsung di atas video animenya!
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left 7 cols: Mode & Player Setup */}
          <div className="lg:col-span-7 panel-frost-glass rounded-3xl p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-xs font-black uppercase tracking-wider text-sumi-charcoal mb-2.5">
                1. Pilih Mode Bermain
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setMode('solo')}
                  className={`p-4 rounded-2xl border-2 text-left transition-all ${
                    mode === 'solo'
                      ? 'border-sumi bg-sumi text-white shadow-sm'
                      : 'border-sumi-border bg-white/75 text-sumi hover:border-crimson/40'
                  }`}
                >
                  <div className="flex items-center gap-2 font-extrabold text-sm">
                    <User className="w-4 h-4 text-crimson-scarlet" />
                    <span>Solo Challenge</span>
                  </div>
                  <p className={`text-xs mt-1 ${mode === 'solo' ? 'text-white/75' : 'text-sumi-muted'}`}>
                    Latihan mandiri & kejar skor S per karakter
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('party')}
                  className={`p-4 rounded-2xl border-2 text-left transition-all ${
                    mode === 'party'
                      ? 'border-sumi bg-sumi text-white shadow-sm'
                      : 'border-sumi-border bg-white/75 text-sumi hover:border-crimson/40'
                  }`}
                >
                  <div className="flex items-center gap-2 font-extrabold text-sm">
                    <Users className="w-4 h-4 text-crimson-scarlet" />
                    <span>Party (2–4 Pemain)</span>
                  </div>
                  <p className={`text-xs mt-1 ${mode === 'party' ? 'text-white/75' : 'text-sumi-muted'}`}>
                    Bergantian di 1 perangkat, adu skor & dubbing!
                  </p>
                </button>
              </div>
            </div>

            {/* Player Names */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-black uppercase tracking-wider text-sumi-charcoal">
                  2. Nama Pemain
                </h2>
                {mode === 'party' && players.length < 4 && (
                  <button
                    type="button"
                    onClick={() => setPlayers((prev) => [...prev, `Pemain ${prev.length + 1}`])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/80 border border-sumi-border text-xs font-bold text-crimson hover:bg-white transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Pemain</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(mode === 'solo' ? [players[0]] : players).map((name, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/80 border border-sumi-border"
                  >
                    <span className="w-6 h-6 rounded-full bg-crimson text-white text-[11px] font-black flex items-center justify-center shrink-0">
                      P{idx + 1}
                    </span>
                    <input
                      type="text"
                      maxLength={18}
                      value={name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPlayers((prev) => prev.map((p, i) => (i === idx ? val : p)));
                      }}
                      placeholder={`Pemain ${idx + 1}`}
                      className="w-full bg-transparent text-xs sm:text-sm font-bold text-sumi focus:outline-none px-1.5 py-0.5 rounded"
                    />
                    {mode === 'party' && players.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setPlayers((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-sumi-muted hover:text-crimson p-1"
                        aria-label="Hapus pemain"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Round Count */}
            <div className="space-y-2">
              <h2 className="text-xs font-black uppercase tracking-wider text-sumi-charcoal">
                3. Jumlah Ronde
              </h2>
              <div className="grid grid-cols-3 gap-2">
                {[3, 5, Math.min(10, MIMIC_CLIPS.length)].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setRoundCount(cnt)}
                    className={`py-2.5 rounded-xl text-xs font-extrabold border transition-all ${
                      roundCount === cnt
                        ? 'bg-sumi text-white border-sumi'
                        : 'bg-white/75 text-sumi-charcoal border-sumi-border hover:border-crimson/40'
                    }`}
                  >
                    {cnt} Ronde
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={startGame}
              className="w-full py-3.5 rounded-2xl bg-crimson hover:bg-crimson-dark text-white font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 shadow-float transition-all active:scale-[0.99]"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>Mulai Mimic Seiyu Party</span>
            </button>
          </div>

          {/* Right 5 cols: Spin Wheel Karakter (Satuan + Filter Semua / Cowok / Cewek) */}
          <div className="lg:col-span-5">
            <SeiyuSpinWheel clips={MIMIC_CLIPS} onStartSingleClip={startSingleClip} />
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PHASE 3: SUMMARY / PODIUM SHOWDOWN
  // =========================================================================
  if (screen === 'summary') {
    const standings = activePlayers
      .map((pName) => {
        const pTakes = takes.filter((t) => t.playerName === pName);
        const avg =
          pTakes.length > 0
            ? Math.round(pTakes.reduce((acc, t) => acc + t.score.totalScore, 0) / pTakes.length)
            : 0;
        const best =
          pTakes.length > 0 ? Math.max(...pTakes.map((t) => t.score.totalScore)) : 0;
        return { name: pName, avg, best, count: pTakes.length };
      })
      .sort((a, b) => b.avg - a.avg);

    return (
      <div className="space-y-4">
        <div className="panel-frost-glass rounded-3xl p-5 sm:p-7 text-center space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-black uppercase tracking-wider">
            <Trophy className="w-4 h-4" />
            <span>Hasil Akhir Mimic Seiyu Party</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-sumi">
            {mode === 'party'
              ? `Juara: ${standings[0]?.name || 'Pemain 1'}!`
              : `Skor Rata-Rata: ${standings[0]?.avg || 0} / 100`}
          </h2>
          <p className="text-xs sm:text-sm text-sumi-charcoal">
            Putar ulang momen dubbing paling epik (atau paling kocak) di bawah ini!
          </p>

          {/* Standings */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 max-w-4xl mx-auto">
            {standings.map((st, idx) => (
              <div
                key={st.name}
                className={`p-4 rounded-2xl border text-left ${
                  idx === 0
                    ? 'bg-amber-50/80 border-amber-300'
                    : 'bg-white/80 border-sumi-border'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase text-crimson">
                    Peringkat #{idx + 1}
                  </span>
                  <span className="text-xs font-bold text-sumi-muted">
                    Terbaik: {st.best}
                  </span>
                </div>
                <div className="text-sm font-extrabold text-sumi mt-1 truncate">{st.name}</div>
                <div className="text-2xl font-black text-sumi mt-1">
                  {st.avg} <span className="text-xs font-bold text-sumi-muted">/ 100</span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-3">
            <button
              type="button"
              onClick={startGame}
              className="px-5 py-2.5 rounded-xl bg-crimson hover:bg-crimson-dark text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Main Lagi (Acak Klip)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopAllPlayback();
                setScreen('lobby');
              }}
              className="px-5 py-2.5 rounded-xl bg-white/80 hover:bg-white border border-sumi-border text-sumi text-xs font-bold"
            >
              Kembali ke Lobby
            </button>
          </div>
        </div>

        {/* Showdown Dubbing Replay Stage */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-5 panel-frost-glass rounded-3xl p-4 space-y-2.5">
            <div className="text-xs font-black uppercase tracking-wider text-sumi flex items-center gap-1.5">
              <Film className="w-4 h-4 text-crimson" />
              <span>Layar Showdown Replay</span>
            </div>
            <div className="aspect-video rounded-2xl overflow-hidden bg-black relative border border-sumi-border/50">
              <video
                ref={summaryVideoRef}
                playsInline
                muted
                className="w-full h-full object-contain"
              />
              {!summaryPlayingId && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-white/80 text-xs font-semibold px-4 text-center">
                  Pilih salah satu rekaman di samping untuk memutar video anime dengan suara dubbing pemain
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 panel-frost-glass rounded-3xl p-4 sm:p-5 space-y-2.5">
            <div className="text-xs font-black uppercase tracking-wider text-sumi">
              Daftar Rekaman Dubbing ({takes.length} Take)
            </div>
            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
              {takes.map((t, i) => {
                const key = `${t.roundIndex}-${t.playerName}-${i}`;
                const isPlaying = summaryPlayingId === key;
                return (
                  <div
                    key={key}
                    className="p-3 rounded-2xl bg-white/80 border border-sumi-border flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded-full bg-crimson-tint text-crimson text-[10px] font-black">
                          {t.playerName}
                        </span>
                        <span className="text-xs font-extrabold text-sumi truncate">
                          {t.clip.character} ({t.clip.anime})
                        </span>
                      </div>
                      <p className="text-[11px] font-jp text-sumi-charcoal truncate mt-0.5">
                        「{t.clip.japanese}」
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="text-right">
                        <div className="text-sm font-black text-crimson">{t.score.totalScore}</div>
                        <div className="text-[10px] font-bold text-sumi-muted">
                          Grade {t.score.grade}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => (isPlaying ? stopAllPlayback() : playSummaryTake(t, key))}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors ${
                          isPlaying
                            ? 'bg-crimson text-white'
                            : 'bg-washi hover:bg-crimson hover:text-white border border-sumi-border text-sumi'
                        }`}
                      >
                        {isPlaying ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                        <span>{isPlaying ? 'Stop' : 'Putar Dub'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PHASE 2: ACTIVE GAMEPLAY STAGE
  // =========================================================================
  if (!currentClip) return null;

  return (
    <div className="space-y-4">
      {/* Top Progress Bar */}
      <div className="panel-frost-glass rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="px-2.5 py-0.5 rounded-full bg-crimson text-white font-black text-[11px]">
            Ronde {roundIdx + 1} / {deck.length}
          </span>
          <span className="font-extrabold text-sumi">
            Giliran: <span className="text-crimson">{currentPlayerName}</span>
          </span>
          <span className="text-sumi-muted hidden sm:inline">
            • {currentClip.anime}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            stopAllPlayback();
            cleanupRecordingHardware();
            setScreen('lobby');
          }}
          className="text-xs font-bold text-sumi-charcoal hover:text-crimson transition-colors"
        >
          Keluar ke Lobby
        </button>
      </div>

      {/* Main 2-Column Arena */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT 7 COLS: VIDEO STAGE + DIALOGUE SCRIPT */}
        <div className="lg:col-span-7 panel-frost-glass rounded-3xl p-4 sm:p-5 space-y-4">
          {/* Anime Video Player */}
          <div className="relative aspect-video rounded-2xl overflow-hidden bg-black border border-sumi-border/50 shadow-md">
            <video
              ref={videoRef}
              key={currentClip.id}
              src={currentClip.videoSrc}
              playsInline
              preload="auto"
              onEnded={() => {
                if (playbackMode === 'original') setPlaybackMode('idle');
              }}
              className="w-full h-full object-contain"
            />

            {/* Top-left Character Pill Overlay */}
            <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-white text-[11px] font-bold flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: currentClip.accentColor }}
              />
              <span>{currentClip.character}</span>
              <span className="text-white/60">• {currentClip.durationSec.toFixed(1)}s</span>
            </div>

            {/* Playback status badge */}
            {playbackMode !== 'idle' && (
              <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-crimson/90 text-white text-[10px] font-black uppercase tracking-wider">
                {playbackMode === 'original' ? 'Audio Seiyuu Asli' : `Dubbing: ${currentPlayerName}`}
              </div>
            )}

            {/* 3-2-1 Countdown Overlay */}
            {turnStage === 'countdown' && (
              <div className="absolute inset-0 bg-black/70 backdrop-blur-xs flex flex-col items-center justify-center text-white">
                <span className="text-xs font-bold uppercase tracking-widest text-white/75 mb-1">
                  Siap-siap Dubbing...
                </span>
                <div className="text-7xl font-black text-white animate-pulse">
                  {countdownNum}
                </div>
              </div>
            )}

            {/* Live Recording Overlay */}
            {turnStage === 'recording' && (
              <>
                <div
                  className={`absolute top-3 right-3 px-3 py-1 rounded-full text-white text-[11px] font-black flex items-center gap-1.5 shadow ${
                    recSubStage === 'speak'
                      ? 'bg-red-600 animate-pulse'
                      : recSubStage === 'lead-in'
                        ? 'bg-amber-600'
                        : 'bg-slate-700'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-white" />
                  <span>
                    {recSubStage === 'lead-in'
                      ? 'JEDA 1 DETIK • TARIK NAPAS...'
                      : recSubStage === 'speak'
                        ? 'REC • BICARA SEKARANG!'
                        : 'EKOR 1 DETIK • PENUTUP...'}
                  </span>
                </div>
                <div className="absolute bottom-0 inset-x-0 h-1.5 bg-white/20">
                  <div
                    className={`h-full transition-all duration-75 ${
                      recSubStage === 'speak' ? 'bg-red-500' : 'bg-amber-400'
                    }`}
                    style={{ width: `${recordProgress}%` }}
                  />
                </div>
              </>
            )}
          </div>

          {/* Dialogue Script Box */}
          <div className="p-4 rounded-2xl bg-white/80 border border-sumi-border space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-sumi">
                  {currentClip.character}{' '}
                  <span className="font-jp text-crimson">({currentClip.characterJp})</span>
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-crimson-subtle text-crimson">
                  {currentClip.emotionTag}
                </span>
              </div>
              <span className="text-[11px] text-sumi-muted font-medium">
                CV: {currentClip.seiyuu}
              </span>
            </div>

            <div
              className="text-lg sm:text-xl font-jp font-black text-sumi leading-relaxed"
              dangerouslySetInnerHTML={{ __html: currentClip.furiganaHtml }}
            />

            <div className="space-y-0.5 text-xs">
              <p className="font-bold text-crimson">{currentClip.romaji}</p>
              <p className="text-sumi-charcoal italic">&ldquo;{currentClip.meaningId}&rdquo;</p>
            </div>

            <div className="pt-2 border-t border-sumi-border/60 text-[11px] text-sumi-charcoal flex items-start gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
              <span>
                <strong>Tips Akting:</strong> {currentClip.actingTip}
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT 5 COLS: RECORDER & SCORE CONSOLE */}
        <div className="lg:col-span-5 panel-washi-pagoda rounded-3xl border border-[#E6DCD0] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-sumi">
              <Mic className="w-4 h-4 text-crimson" />
              <span>Konsol Mimic Take</span>
            </div>
            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-white/80 border border-sumi-border text-sumi-charcoal">
              {currentClip.difficulty}
            </span>
          </div>

          {micError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200/80 text-red-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{micError}</span>
            </div>
          )}

          {/* WATCH STAGE */}
          {turnStage === 'watch' && (
            <div className="space-y-3.5">
              <div className="p-4 rounded-2xl bg-white/80 border border-sumi-border space-y-2 text-xs text-sumi-charcoal">
                <p className="font-bold text-sumi">Cara Main Ronde Ini:</p>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>Klik <strong>Dengarkan Klip Asli</strong> untuk menyimak intonasi seiyuu.</li>
                  <li>Klik <strong>Mulai Rekam (1x Take)</strong> → hitung mundur 3-2-1.</li>
                  <li>Tirukan dialog tepat saat video anime berjalan tanpa suara!</li>
                </ol>
              </div>

              <button
                type="button"
                onClick={playOriginalClip}
                className="w-full py-3 rounded-2xl bg-white/85 hover:bg-white border border-sumi-border text-sumi font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors shadow-2xs"
              >
                <Volume2 className="w-4 h-4 text-crimson" />
                <span>Dengarkan Klip Asli ({currentClip.durationSec.toFixed(1)}s)</span>
              </button>

              <button
                type="button"
                onClick={triggerCountdownAndRecord}
                className="w-full py-4 rounded-2xl bg-crimson hover:bg-crimson-dark text-white font-black text-sm tracking-wide flex items-center justify-center gap-2 shadow-float transition-all active:scale-[0.98]"
              >
                <Mic className="w-4 h-4" />
                <span>Mulai Rekam (1x Take)</span>
              </button>
            </div>
          )}

          {/* COUNTDOWN STAGE */}
          {turnStage === 'countdown' && (
            <div className="p-6 rounded-2xl bg-white/80 border border-sumi-border text-center space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-sumi-muted">
                Bersiaplah, {currentPlayerName}
              </p>
              <div className="text-5xl font-black text-crimson">{countdownNum}</div>
              <p className="text-xs text-sumi-charcoal">
                Posisikan mikrofon dan tarik napas...
              </p>
            </div>
          )}

          {/* RECORDING STAGE (Direct Sync Spectrogram Timeline) */}
          {turnStage === 'recording' && (() => {
            const totalDur = currentClip.durationSec;

            return (
              <div className="p-4 sm:p-5 rounded-2xl bg-white/85 border-2 border-crimson/50 space-y-4">
                <div className="flex items-center justify-between text-xs font-black">
                  <span className="flex items-center gap-1.5 text-crimson">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping" />
                    BICARA SEKARANG!
                  </span>
                  <span className="font-mono text-sumi-muted">
                    {((recordProgress / 100) * totalDur).toFixed(1)}s / {totalDur.toFixed(1)}s
                  </span>
                </div>

                {/* Live Rolling Spectrogram Timeline */}
                <div className="space-y-1.5">
                  <div className="relative h-24 rounded-2xl bg-washi border border-sumi-border overflow-hidden px-2 py-2.5 flex items-center shadow-inner">
                    {/* Subtle Center Baseline */}
                    <div className="absolute inset-x-2 top-1/2 -translate-y-1/2 h-px bg-sumi-border/70 pointer-events-none" />

                    {/* Sweeping Playhead */}
                    <div
                      className="absolute inset-y-0 w-0.5 bg-crimson shadow-[0_0_8px_rgba(185,28,28,0.55)] z-20 pointer-events-none transition-all duration-75"
                      style={{ left: `${recordProgress}%` }}
                    />

                    {/* 48 Mirrored Spectrogram Bars: Reference Anime Silhouette + Live Player Overlay */}
                    <div className="relative z-10 w-full h-full flex items-center gap-[2px]">
                      {refTimelineBars.map((refVal, idx) => {
                        const binPct = ((idx + 0.5) / SPECTRUM_BINS) * 100;
                        const isPast = binPct <= recordProgress;
                        const userVal = liveSpectrum[idx] ?? 0;
                        const refHeight = Math.max(12, refVal);
                        const userHeight = isPast ? Math.max(8, userVal) : 0;

                        return (
                          <div
                            key={idx}
                            className="flex-1 h-full flex items-center justify-center relative"
                          >
                            <div
                              className="w-full rounded-full bg-sumi/20 dark:bg-slate-400/30 transition-all"
                              style={{ height: `${refHeight}%` }}
                            />
                            {isPast && (
                              <div
                                className={`absolute w-[78%] rounded-full transition-all duration-75 ${
                                  userVal > 60
                                    ? 'bg-gradient-to-t from-crimson via-red-500 to-amber-500'
                                    : 'bg-crimson/90'
                                }`}
                                style={{ height: `${userHeight}%` }}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-sumi-muted px-0.5">
                    <span>Panduan: garis abu = pola suara seiyuu asli</span>
                    <span className="text-crimson font-bold">merah = suaramu</span>
                  </div>
                </div>

                {/* Live Mic Indicator */}
                <div className="flex items-center justify-between text-[11px] font-bold text-sumi-charcoal">
                  <span>Input Mikrofon:</span>
                  <span className={micLevel > 10 ? 'text-emerald-600 dark:text-emerald-400' : 'text-sumi-muted'}>
                    {micLevel > 10 ? `Aktif (${micLevel}%)` : 'Menunggu suara...'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={stopRecordingNow}
                  className="w-full py-2.5 rounded-xl bg-sumi text-white font-extrabold text-xs flex items-center justify-center gap-2"
                >
                  <Square className="w-3.5 h-3.5 fill-white" />
                  <span>Selesai Lebih Awal</span>
                </button>
              </div>
            );
          })()}

          {/* ANALYZING STAGE */}
          {turnStage === 'analyzing' && (
            <div className="p-8 rounded-2xl bg-white/80 border border-sumi-border flex flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="w-8 h-8 text-crimson animate-spin" />
              <p className="text-xs font-extrabold text-sumi">
                Menganalisis Intonasi, Ritme & Timing...
              </p>
            </div>
          )}

          {/* RESULT STAGE */}
          {turnStage === 'result' && currentResult && (
            <div className="space-y-3.5">
              {/* Score Banner */}
              <div className="p-4 rounded-2xl bg-white/85 border border-sumi-border flex items-center justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-crimson">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Grade {currentResult.score.grade}</span>
                  </div>
                  <div className="text-base font-black text-sumi mt-0.5">
                    {currentResult.score.verdict}
                  </div>
                  <p className="text-[11px] text-sumi-charcoal mt-0.5 leading-snug">
                    {currentResult.score.feedback}
                  </p>
                </div>
                <div className="w-16 h-16 rounded-2xl bg-crimson text-white flex flex-col items-center justify-center shrink-0 shadow-sm">
                  <span className="text-2xl font-black leading-none">
                    {currentResult.score.totalScore}
                  </span>
                  <span className="text-[9px] font-bold uppercase opacity-80">/ 100</span>
                </div>
              </div>

              {/* Dual Waveform Overlay */}
              <div className="p-3 rounded-2xl bg-white/80 border border-sumi-border space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-bold text-sumi-muted">
                  <span>Perbandingan Energi Suara</span>
                  <span className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-slate-400" /> Asli
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-crimson" /> Kamu
                    </span>
                  </span>
                </div>
                <div className="h-12 flex items-end gap-0.5 px-1">
                  {currentResult.score.refWaveform.map((refVal, i) => {
                    const userVal = currentResult.score.userWaveform[i] ?? 0;
                    return (
                      <div key={i} className="flex-1 h-full flex items-end justify-center relative">
                        <div
                          className="w-full rounded-t bg-slate-400/50 absolute bottom-0"
                          style={{ height: `${Math.max(8, Math.round(refVal * 100))}%` }}
                        />
                        <div
                          className="w-[65%] rounded-t bg-crimson/85 relative z-10"
                          style={{ height: `${Math.max(8, Math.round(userVal * 100))}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Side-by-Side Playback */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => playDubbedClip(currentResult.audioUrl)}
                  className="py-2.5 px-3 rounded-xl bg-crimson hover:bg-crimson-dark text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>Putar Dubbing-mu</span>
                </button>
                <button
                  type="button"
                  onClick={playOriginalClip}
                  className="py-2.5 px-3 rounded-xl bg-white/85 hover:bg-white border border-sumi-border text-sumi text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Volume2 className="w-3.5 h-3.5 text-crimson" />
                  <span>Bandingkan Asli</span>
                </button>
              </div>

              {/* Next / Retry */}
              <div className="flex items-center gap-2 pt-1">
                {mode === 'solo' && (
                  <button
                    type="button"
                    onClick={() => {
                      stopAllPlayback();
                      setCurrentResult(null);
                      setTurnStage('watch');
                    }}
                    className="px-4 py-3 rounded-xl bg-white/80 hover:bg-white border border-sumi-border text-sumi text-xs font-bold flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Ulangi</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="flex-1 py-3 rounded-xl bg-sumi text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <span>
                    {playerIdx + 1 < activePlayers.length
                      ? `Lanjut: ${activePlayers[playerIdx + 1]}`
                      : roundIdx + 1 < deck.length
                        ? 'Ronde Berikutnya'
                        : 'Lihat Podium Akhir'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
