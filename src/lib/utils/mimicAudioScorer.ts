export interface MimicScoreResult {
  totalScore: number;
  rhythmScore: number;
  pitchScore: number;
  timingScore: number;
  speechScore: number | null;
  recognizedText: string;
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  verdict: string;
  feedback: string;
  refWaveform: number[];
  userWaveform: number[];
  isTooQuiet: boolean;
}

const referenceBufferCache = new Map<string, AudioBuffer>();

function getAudioContext(): AudioContext {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  return new AudioCtx();
}

function mixToMono(buffer: AudioBuffer): Float32Array {
  const len = buffer.length;
  const mono = new Float32Array(len);
  const channels = buffer.numberOfChannels;
  for (let c = 0; c < channels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < len; i++) {
      mono[i] += data[i] / channels;
    }
  }
  return mono;
}

function extractRmsBins(samples: Float32Array, numBins: number): number[] {
  const bins: number[] = [];
  const step = Math.max(1, Math.floor(samples.length / numBins));
  for (let b = 0; b < numBins; b++) {
    const start = b * step;
    const end = Math.min(samples.length, start + step);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      sumSq += samples[i] * samples[i];
    }
    bins.push(Math.sqrt(sumSq / Math.max(1, end - start)));
  }
  return bins;
}

function normalizeArray(arr: number[]): number[] {
  const maxVal = Math.max(...arr, 1e-6);
  return arr.map((v) => v / maxVal);
}

/**
 * Mean-centered Pearson correlation (-1 to +1).
 * Unlike raw cosine on positive numbers, uncorrelated noise or flat hum scores <= 0!
 */
function pearsonCorrelation(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 3) return 0;
  let meanA = 0;
  let meanB = 0;
  for (let i = 0; i < n; i++) {
    meanA += a[i];
    meanB += b[i];
  }
  meanA /= n;
  meanB /= n;

  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  const denom = Math.sqrt(denA * denB);
  if (denom < 1e-9) return 0;
  return num / denom;
}

function bestShiftedPearson(refArr: number[], userArr: number[], maxShift = 2): number {
  let best = -1;
  const n = refArr.length;
  for (let shift = -maxShift; shift <= maxShift; shift++) {
    const a: number[] = [];
    const b: number[] = [];
    for (let i = 0; i < n; i++) {
      const j = i + shift;
      if (j >= 0 && j < n) {
        a.push(refArr[i]);
        b.push(userArr[j]);
      }
    }
    const corr = pearsonCorrelation(a, b);
    if (corr > best) best = corr;
  }
  return Math.max(0, best);
}

/**
 * Strict Speech Activity IoU (Intersection over Union) across timeline bins.
 */
function speechMaskIoU(refNorm: number[], userNorm: number[], maxShift = 2): number {
  const refMask = refNorm.map((v) => v >= 0.22);
  const userMask = userNorm.map((v) => v >= 0.22);
  let bestIoU = 0;
  const n = refMask.length;

  for (let shift = -maxShift; shift <= maxShift; shift++) {
    let inter = 0;
    let union = 0;
    for (let i = 0; i < n; i++) {
      const j = i + shift;
      const r = refMask[i];
      const u = j >= 0 && j < n ? userMask[j] : false;
      if (r && u) inter++;
      if (r || u) union++;
    }
    const iou = union > 0 ? inter / union : 0;
    if (iou > bestIoU) bestIoU = iou;
  }
  return bestIoU;
}

function estimateFramePitch(
  samples: Float32Array,
  start: number,
  frameSize: number,
  sampleRate: number
): number | null {
  const end = Math.min(samples.length, start + frameSize);
  const len = end - start;
  if (len < 256) return null;

  let rms = 0;
  for (let i = 0; i < len; i++) {
    const s = samples[start + i];
    rms += s * s;
  }
  rms = Math.sqrt(rms / len);
  if (rms < 0.018) return null;

  const minLag = Math.floor(sampleRate / 480);
  const maxLag = Math.min(Math.floor(sampleRate / 75), Math.floor(len / 2));
  if (maxLag <= minLag) return null;

  let bestLag = -1;
  let bestCorr = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    let normA = 0;
    let normB = 0;
    const limit = len - lag;
    for (let i = 0; i < limit; i += 2) {
      const a = samples[start + i];
      const b = samples[start + i + lag];
      corr += a * b;
      normA += a * a;
      normB += b * b;
    }
    const denom = Math.sqrt(normA * normB);
    if (denom > 1e-6) {
      const normalized = corr / denom;
      if (normalized > bestCorr) {
        bestCorr = normalized;
        bestLag = lag;
      }
    }
  }

  if (bestLag === -1 || bestCorr < 0.42) return null;
  return sampleRate / bestLag;
}

function extractPitchContour(samples: Float32Array, sampleRate: number, numSteps = 24): (number | null)[] {
  const step = Math.max(256, Math.floor(samples.length / numSteps));
  const frameSize = Math.min(2048, step);
  const rawPitches: (number | null)[] = [];

  for (let i = 0; i < numSteps; i++) {
    rawPitches.push(estimateFramePitch(samples, i * step, frameSize, sampleRate));
  }

  const valid = rawPitches.filter((p): p is number => p !== null);
  if (valid.length < 2) {
    return new Array(numSteps).fill(null);
  }

  const sorted = [...valid].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];

  return rawPitches.map((p) => {
    if (p === null) return null;
    const semitones = 12 * Math.log2(p / median);
    return Math.max(-1, Math.min(1, semitones / 7));
  });
}

function computeVoiceTypeScore(
  refSamples: Float32Array,
  refSr: number,
  userSamples: Float32Array,
  userSr: number
): number {
  // 1. Median fundamental frequency (F0) register comparison (semitones)
  const getMedianF0 = (samples: Float32Array, sr: number): number | null => {
    const steps = 20;
    const step = Math.max(256, Math.floor(samples.length / steps));
    const frameSize = Math.min(2048, step);
    const vals: number[] = [];
    for (let i = 0; i < steps; i++) {
      const f0 = estimateFramePitch(samples, i * step, frameSize, sr);
      if (f0 !== null) vals.push(f0);
    }
    if (vals.length < 2) return null;
    vals.sort((a, b) => a - b);
    return vals[Math.floor(vals.length / 2)];
  };

  // 2. Spectral brightness / vocal texture via Zero-Crossing Rate (ZCR) on active frames
  const getActiveZcr = (samples: Float32Array, sr: number): number => {
    const frameSize = Math.floor(sr * 0.04);
    if (frameSize < 64) return 0;
    let zcrSum = 0;
    let activeFrames = 0;
    for (let start = 0; start + frameSize <= samples.length; start += frameSize) {
      let sumSq = 0;
      let crossings = 0;
      for (let i = 0; i < frameSize; i++) {
        const s = samples[start + i];
        sumSq += s * s;
        if (i > 0 && ((s >= 0 && samples[start + i - 1] < 0) || (s < 0 && samples[start + i - 1] >= 0))) {
          crossings++;
        }
      }
      const rms = Math.sqrt(sumSq / frameSize);
      if (rms >= 0.02) {
        zcrSum += (crossings / frameSize) * sr; // crossings per second (Hz proxy)
        activeFrames++;
      }
    }
    return activeFrames > 0 ? zcrSum / activeFrames : 0;
  };

  const refF0 = getMedianF0(refSamples, refSr);
  const userF0 = getMedianF0(userSamples, userSr);
  const refZcr = getActiveZcr(refSamples, refSr);
  const userZcr = getActiveZcr(userSamples, userSr);

  if (userZcr <= 0 && userF0 === null) return 0;

  // Semitone distance score: <=2 semitones -> ~95-100; 12 semitones (1 octave) -> ~35
  let registerScore = 70;
  if (refF0 !== null && userF0 !== null) {
    const semitoneDiff = Math.abs(12 * Math.log2(userF0 / refF0));
    registerScore = Math.max(0, Math.min(100, Math.round(104 - semitoneDiff * 5.8)));
  }

  // Timbre brightness match (deep/raspy vs bright/light)
  let timbreScore = 70;
  if (refZcr > 0 && userZcr > 0) {
    const ratio = Math.min(refZcr, userZcr) / Math.max(refZcr, userZcr);
    timbreScore = Math.max(0, Math.min(100, Math.round(Math.pow(ratio, 0.75) * 104)));
  }

  return Math.round(registerScore * 0.65 + timbreScore * 0.35);
}

function computeStrictPitchScore(
  refSamples: Float32Array,
  refSr: number,
  userSamples: Float32Array,
  userSr: number
): number {
  const refContour = extractPitchContour(refSamples, refSr, 24);
  const userContour = extractPitchContour(userSamples, userSr, 24);

  const userVoicedCount = userContour.filter((v) => v !== null).length;
  const refVoicedCount = refContour.filter((v) => v !== null).length;

  // No clear voiced speech detected -> 0
  if (userVoicedCount < 2) return 0;
  if (refVoicedCount < 2) {
    return Math.round(Math.min(100, (userVoicedCount / 24) * 100));
  }

  const refNums = refContour.map((v) => v ?? 0);
  const userNums = userContour.map((v) => v ?? 0);

  // Contour directional correlation (0..1)
  const corr = bestShiftedPearson(refNums, userNums, 2);

  // Expressiveness / pitch variance ratio (penalize robot-flat monotone!)
  const refVar =
    refNums.reduce((acc, v) => acc + v * v, 0) / Math.max(1, refVoicedCount);
  const userVar =
    userNums.reduce((acc, v) => acc + v * v, 0) / Math.max(1, userVoicedCount);
  const expressivenessRatio =
    refVar > 0.005
      ? Math.min(1, Math.sqrt(userVar / refVar))
      : 1;

  // Voiced overlap ratio
  const voicedRatio =
    Math.min(userVoicedCount, refVoicedCount) / Math.max(userVoicedCount, refVoicedCount);

  const raw = (corr * 0.55 + expressivenessRatio * 0.25 + voicedRatio * 0.20) * 105;
  return Math.round(Math.max(0, Math.min(100, raw)));
}

function normalizeJapaneseText(text: string): string {
  // Convert katakana to hiragana & strip punctuation/spaces for fair phonetic comparison
  return text
    .replace(/[\s、。！？…「」『』・,.!?~ー\-]/g, '')
    .replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .toLowerCase();
}

function stripRubyToKanaAndKanji(furiganaHtml: string, rawJapanese: string): {
  kanaTarget: string;
  kanjiTarget: string;
} {
  // Extract <rt> readings + non-ruby plain text to build pure hiragana reading
  const kanaOnly = furiganaHtml
    .replace(/<ruby>[^<]*<rt>([^<]*)<\/rt><\/ruby>/g, '$1')
    .replace(/<[^>]+>/g, '');
  return {
    kanaTarget: normalizeJapaneseText(kanaOnly),
    kanjiTarget: normalizeJapaneseText(rawJapanese),
  };
}

function levenshteinSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  const maxLen = Math.max(m, n);
  return Math.max(0, 1 - dp[m][n] / maxLen);
}

function computeSpeechMatchScore(
  recognizedText: string,
  targetJapanese: string,
  targetFuriganaHtml: string
): number {
  const normHeard = normalizeJapaneseText(recognizedText);
  if (!normHeard) return 0;

  const { kanaTarget, kanjiTarget } = stripRubyToKanaAndKanji(
    targetFuriganaHtml,
    targetJapanese
  );

  const simKanji = levenshteinSimilarity(normHeard, kanjiTarget);
  const simKana = levenshteinSimilarity(normHeard, kanaTarget);
  const bestSim = Math.max(simKanji, simKana);

  // Strict non-linear curve: <25% overlap -> near 0; 90%+ overlap -> 95–100
  if (bestSim < 0.15) return 0;
  return Math.round(Math.max(0, Math.min(100, bestSim * 105)));
}

function getGradeAndVerdict(score: number): {
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  verdict: string;
  feedback: string;
} {
  if (score >= 90) {
    return {
      grade: 'S',
      verdict: 'Seiyuu Sempurna!',
      feedback: 'Luar biasa! Pelafalan, ritme, intonasi, dan timing-mu hampir identik dengan seiyuu aslinya.',
    };
  }
  if (score >= 75) {
    return {
      grade: 'A',
      verdict: 'Akting Sangat Kuat!',
      feedback: 'Sudah sangat mirip! Pertajam sedikit lagi penekanan emosi dan ketepatan jeda napasnya.',
    };
  }
  if (score >= 55) {
    return {
      grade: 'B',
      verdict: 'Cukup Mirip, Bisa Lebih Baik',
      feedback: 'Sebagian ritme atau lafal sudah masuk, tapi dinamika suara masih perlu lebih ekspresif.',
    };
  }
  if (score >= 30) {
    return {
      grade: 'C',
      verdict: 'Kurang Mirip',
      feedback: 'Pelafalan, timing, atau intonasi masih jauh dari klip asli. Dengarkan ulang klip lalu ikuti garis spektrumnya.',
    };
  }
  return {
    grade: 'D',
    verdict: 'Tidak Cocok / Belum Terdeteksi',
    feedback: 'Suara terlalu pelan, jeda meleset jauh, atau ucapan tidak sesuai dialog Jepang pada klip.',
  };
}

export async function extractReferenceWaveform(
  referenceVideoSrc: string,
  numBins = 36
): Promise<number[]> {
  const ctx = getAudioContext();
  try {
    let refBuffer = referenceBufferCache.get(referenceVideoSrc);
    if (!refBuffer) {
      const resp = await fetch(referenceVideoSrc);
      const refArrayBuf = await resp.arrayBuffer();
      refBuffer = await ctx.decodeAudioData(refArrayBuf.slice(0));
      referenceBufferCache.set(referenceVideoSrc, refBuffer);
    }
    const mono = mixToMono(refBuffer);
    const bins = extractRmsBins(mono, numBins);
    const norm = normalizeArray(bins);
    return norm.map((v) => Math.round(Math.pow(v, 0.72) * 100));
  } catch {
    return new Array(numBins).fill(0).map((_, i) =>
      Math.round(25 + Math.abs(Math.sin(i * 0.55)) * 60)
    );
  } finally {
    ctx.close().catch(() => {});
  }
}

export interface AnalyzeMimicOptions {
  leadInSec?: number;
  leadOutSec?: number;
  recognizedText?: string;
  speechRecognitionSupported?: boolean;
  targetJapanese?: string;
  targetFuriganaHtml?: string;
}

export async function analyzeMimicAttempt(
  referenceVideoSrc: string,
  userRecordingBlob: Blob,
  options: AnalyzeMimicOptions = {}
): Promise<MimicScoreResult> {
  const {
    leadInSec = 1.0,
    leadOutSec = 1.0,
    recognizedText = '',
    speechRecognitionSupported = false,
    targetJapanese = '',
    targetFuriganaHtml = '',
  } = options;

  const ctx = getAudioContext();

  try {
    // 1. Decode reference audio from video file (cached)
    let refBuffer = referenceBufferCache.get(referenceVideoSrc);
    if (!refBuffer) {
      const resp = await fetch(referenceVideoSrc);
      const refArrayBuf = await resp.arrayBuffer();
      refBuffer = await ctx.decodeAudioData(refArrayBuf.slice(0));
      referenceBufferCache.set(referenceVideoSrc, refBuffer);
    }

    // 2. Decode user recording blob
    const userArrayBuf = await userRecordingBlob.arrayBuffer();
    const userBuffer = await ctx.decodeAudioData(userArrayBuf.slice(0));

    const refMono = mixToMono(refBuffer);
    const fullUserMono = mixToMono(userBuffer);

    // Slice out the 1s lead-in and 1s lead-out padding
    const sr = userBuffer.sampleRate;
    const padLeadSamples = Math.floor(leadInSec * sr);
    const padTailSamples = Math.floor(leadOutSec * sr);
    let userMono = fullUserMono;
    if (fullUserMono.length > padLeadSamples + padTailSamples + sr * 0.5) {
      userMono = fullUserMono.subarray(padLeadSamples, fullUserMono.length - padTailSamples);
    }

    // Measure peak & RMS for strict silence / noise gate
    let userPeak = 0;
    let sumSq = 0;
    for (let i = 0; i < userMono.length; i++) {
      const abs = Math.abs(userMono[i]);
      if (abs > userPeak) userPeak = abs;
      sumSq += userMono[i] * userMono[i];
    }
    const overallRms = Math.sqrt(sumSq / Math.max(1, userMono.length));

    const refBins = extractRmsBins(refMono, 28);
    const userBins = extractRmsBins(userMono, 28);
    const refWaveform = normalizeArray(refBins);

    // Count genuinely loud speech bins (not ambient room noise)
    const loudBins = userBins.filter((b) => b >= 0.014).length;
    const isSilent = userPeak < 0.022 || overallRms < 0.004 || loudBins < 2;

    if (isSilent) {
      return {
        totalScore: 0,
        rhythmScore: 0,
        pitchScore: 0,
        timingScore: 0,
        speechScore: speechRecognitionSupported ? 0 : null,
        recognizedText: '',
        grade: 'D',
        verdict: 'Tidak Ada Suara (0)',
        feedback: 'Mikrofon tidak menangkap ucapan apa pun. Pastikan izin mic aktif dan ucapkan dialog lebih lantang.',
        refWaveform,
        userWaveform: new Array(28).fill(0.02),
        isTooQuiet: true,
      };
    }

    const userWaveform = normalizeArray(userBins);

    // 3. Rhythm & Dynamics Score (0–100, balanced so genuine matches reach 85–100 while noise stays near 0)
    const envCorr = bestShiftedPearson(refWaveform, userWaveform, 3);
    const rhythmScore = Math.round(Math.max(0, Math.min(100, Math.pow(envCorr, 0.68) * 112)));

    // 4. Timing & Pause Alignment Score (0–100, Speech Activity Mask IoU)
    const maskIoU = speechMaskIoU(refWaveform, userWaveform, 3);
    const timingScore = Math.round(Math.max(0, Math.min(100, Math.pow(maskIoU, 0.78) * 112)));

    // 5. Pitch / Intonation Contour Score (0–100)
    const pitchScore = computeStrictPitchScore(
      refMono,
      refBuffer.sampleRate,
      userMono,
      userBuffer.sampleRate
    );

    // 6. Voice Type / Register & Timbre Similarity (0–100)
    const voiceTypeScore = computeVoiceTypeScore(
      refMono,
      refBuffer.sampleRate,
      userMono,
      userBuffer.sampleRate
    );

    // 7. Japanese Pronunciation Score (when Web Speech API ja-JP is active)
    let speechScore: number | null = null;
    if (speechRecognitionSupported && targetJapanese) {
      speechScore = computeSpeechMatchScore(
        recognizedText,
        targetJapanese,
        targetFuriganaHtml
      );
    }

    // 8. Balanced Final Similarity Score (0 is possible, 100 is possible!)
    let totalScore: number;
    if (speechScore !== null) {
      totalScore = Math.round(
        voiceTypeScore * 0.28 +
        speechScore * 0.28 +
        rhythmScore * 0.20 +
        pitchScore * 0.12 +
        timingScore * 0.12
      );
      // Anti-cheat gate: speaking completely wrong words / gibberish stays low
      if (speechScore === 0 && rhythmScore < 35) {
        totalScore = Math.min(totalScore, 12);
      } else if (speechScore < 20) {
        totalScore = Math.min(totalScore, 38);
      }
    } else {
      totalScore = Math.round(
        voiceTypeScore * 0.34 +
        rhythmScore * 0.28 +
        pitchScore * 0.20 +
        timingScore * 0.18
      );
    }

    // Smooth upper-end curve so truly close impressions can hit 95–100!
    if (totalScore >= 82) {
      totalScore = Math.min(100, Math.round(82 + ((totalScore - 82) / 14) * 18));
    }
    totalScore = Math.max(0, Math.min(100, totalScore));
    const { grade, verdict, feedback } = getGradeAndVerdict(totalScore);

    return {
      totalScore,
      rhythmScore,
      pitchScore,
      timingScore,
      speechScore,
      recognizedText: recognizedText.trim(),
      grade,
      verdict,
      feedback,
      refWaveform,
      userWaveform,
      isTooQuiet: false,
    };
  } catch {
    return {
      totalScore: 0,
      rhythmScore: 0,
      pitchScore: 0,
      timingScore: 0,
      speechScore: speechRecognitionSupported ? 0 : null,
      recognizedText: '',
      grade: 'D',
      verdict: 'Gagal Menganalisis Audio',
      feedback: 'Rekaman audio tidak terbaca atau kosong. Coba rekam ulang dan pastikan mikrofon aktif.',
      refWaveform: new Array(28).fill(0.1),
      userWaveform: new Array(28).fill(0.02),
      isTooQuiet: true,
    };
  } finally {
    ctx.close().catch(() => {});
  }
}
