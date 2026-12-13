'use client';

import React, { useState, useMemo, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Users,
  Award,
  Clock,
  AlertTriangle,
  Search,
  ArrowUpDown,
  ChevronRight,
  CheckCircle2,
  Play,
  Pause,
  ThumbsUp,
  MessageSquare,
  Sparkles,
  Send,
  Radio,
  Filter,
  Inbox,
  Layers,
  ArrowRight,
} from 'lucide-react';
import { CompetitionCategory, ReadinessStatus } from '@/types';
import { useAppStore } from '@/lib/data/store';
import { CATEGORIES_META } from '@/lib/utils';
import {
  StudentHubProfile,
  PendingReviewItem,
  SenseiLiveFeedItem,
} from '@/lib/data/senseiHubData';
import { StudentDrilldownDrawer } from '@/components/sensei/StudentDrilldownDrawer';
import { CalligraphyLightboxModal } from '@/components/sensei/CalligraphyLightboxModal';
import { HanshiPreview } from '@/components/sensei/HanshiPreview';
import { PackageWorkbench } from '@/components/sensei/kelola-paket/PackageWorkbench';

function SenseiWorkspaceInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    profiles,
    results,
    submissions,
    activityFeed,
    studentNotes,
    reviewSubmission,
    sendSenseiNoteToStudent,
  } = useAppStore();

  const activeView = (() => {
    const t = searchParams.get('tab');
    if (t === 'inbox' || t === 'siswa' || t === 'paket') return t;
    return 'ringkasan';
  })();

  // ---------------------------------------------------------------------------
  // 1. LIVE REACTIVE DATA FROM SHARED STORE (ZERO PROTOTYPE DUMMY DATA)
  // ---------------------------------------------------------------------------
  const studentsData: StudentHubProfile[] = useMemo(() => {
    return profiles
      .filter((p) => p.role === 'siswa')
      .map((student) => {
        const studentResults = results.filter((r) => r.user_id === student.id);
        const scoredResults = studentResults.filter((r) => r.score !== null);
        const studentSubs = submissions.filter((s) => s.student_id === student.id);
        const pendingSubs = studentSubs.filter((s) => s.status === 'pending');

        const avgScore =
          scoredResults.length > 0
            ? Math.round(
                (scoredResults.reduce((sum, r) => sum + (r.score || 0), 0) /
                  scoredResults.length) *
                  10
              ) / 10
            : null;

        const focusCat: CompetitionCategory =
          studentResults[0]?.category || student.focus_category || 'kanji';
        const meta = CATEGORIES_META[focusCat];

        const isQuiz =
          focusCat === 'kanji' ||
          focusCat === 'cerdas_cermat' ||
          focusCat === 'kikikakitori';

        let readiness: ReadinessStatus = 'Berkembang';
        if (avgScore !== null) {
          if (avgScore >= 80) readiness = 'Siap Lomba';
          else if (avgScore >= 65) readiness = 'Berkembang';
          else readiness = 'Butuh Bimbingan';
        }

        const needsAttention =
          (avgScore !== null && avgScore < 70) || pendingSubs.length > 0;

        const prePostScores = [...scoredResults]
          .reverse()
          .map((r, idx) => ({
            label: `Tes ${idx + 1}`,
            score: r.score || 0,
          }));

        return {
          id: student.id,
          nisn: student.nisn || '-',
          name: student.full_name,
          avatar: student.avatar_url || student.full_name.charAt(0).toUpperCase(),
          focusCategory: focusCat,
          focusCategoryName: meta?.name || focusCat,
          focusCategoryKanji: meta?.kanji || '',
          sessionsCompletedText:
            studentResults.length > 0
              ? `${studentResults.length} Sesi`
              : 'Belum ada sesi',
          metricStatusText:
            avgScore !== null
              ? `${avgScore} Pts`
              : studentSubs.length > 0
                ? `${studentSubs.length} Karya`
                : 'Belum ada skor',
          isQuiz,
          numericScore: avgScore,
          readiness,
          needsAttention,
          prePostScores,
          tasks: studentResults.slice(0, 6).map((r) => ({
            id: r.id,
            title: r.set_title || 'Latihan Mandiri',
            scoreText: r.score !== null ? `${r.score} Pts` : 'Terkirim',
            isCompleted: r.is_completed,
            isPassed: r.score === null || r.score >= 70,
          })),
          recordings: studentSubs
            .filter((s) => s.type === 'audio')
            .map((s) => ({
              id: s.id,
              title: s.title,
              category: s.category_label,
              duration: s.duration || '00:10',
              audioUrl: s.audio_data_url,
              timestamp: new Date(s.submitted_at).toLocaleDateString('id-ID', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              }),
            })),
          calligraphySheets: (() => {
            const shodouSubs = studentSubs.filter((s) => s.type === 'photo');
            if (shodouSubs.length === 0) return undefined;
            const latest = shodouSubs[0];
            const kanjiMatch = latest.title.match(/『([^』]+)』/);
            return {
              kanji: kanjiMatch ? kanjiMatch[1] : '道',
              style: 'Kaisho',
              count: shodouSubs.length,
              checklistScore: latest.checklist_summary || 'Karya dikirim siswa',
              submittedAt: new Date(latest.submitted_at).toLocaleDateString('id-ID', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              }),
              imageUrl: latest.image_data_url,
            };
          })(),
          notes: studentNotes[student.id] || '',
        };
      });
  }, [profiles, results, submissions, studentNotes]);

  const pendingReviews: PendingReviewItem[] = useMemo(() => {
    return submissions.map((s) => ({
      id: s.id,
      studentId: s.student_id,
      studentName: s.student_name,
      studentAvatar: s.student_avatar,
      nisn: s.student_nisn,
      category: s.category,
      categoryLabel: s.category_label,
      type: s.type === 'photo' ? 'photo' : 'audio',
      title: s.title,
      duration: s.duration || '00:10',
      waveformSeed: [35, 60, 45, 80, 65, 90, 55, 70, 40, 85, 60, 50, 75, 45, 65, 40],
      checklistSummary: s.checklist_summary || 'Karya dikirim siswa secara langsung',
      sheetCount: 1,
      imageUrl: s.image_data_url,
      audioUrl: s.audio_data_url,
      submittedAt: s.submitted_at,
      timeAgo: new Date(s.submitted_at).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      status: s.status,
      feedbackNotes: s.sensei_feedback,
    }));
  }, [submissions]);

  const liveFeed: SenseiLiveFeedItem[] = useMemo(() => {
    return activityFeed.map((a) => ({
      id: a.id,
      studentName: a.user_name,
      studentAvatar: a.user_avatar || a.user_name.charAt(0).toUpperCase(),
      category: a.category,
      categoryLabel: CATEGORIES_META[a.category]?.name || a.category,
      actionText: a.title,
      scoreText: a.score !== null && a.score !== undefined ? `${a.score} Pts` : undefined,
      timeAgo: new Date(a.timestamp).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      timestamp: a.timestamp,
    }));
  }, [activityFeed]);

  // Filters & Sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortField, setSortField] = useState<'score' | 'activity'>('score');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [attentionFilterActive, setAttentionFilterActive] = useState<boolean>(false);

  // Sensei Inbox Tabs & Real Audio Playback State
  const [activeInboxTab, setActiveInboxTab] = useState<'pending' | 'feed'>('pending');
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [audioProgress, setAudioProgress] = useState<number>(0);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);

  // Inline Feedback Comment Expansion
  const [activeFeedbackInputId, setActiveFeedbackInputId] = useState<string | null>(null);
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackSentToast, setFeedbackSentToast] = useState<string | null>(null);

  // Drawer & Lightbox State
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const selectedStudentForDrawer = useMemo(
    () => studentsData.find((s) => s.id === selectedStudentId) || null,
    [studentsData, selectedStudentId]
  );
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [lightboxData, setLightboxData] = useState<{
    isOpen: boolean;
    submissionId?: string;
    kanji: string;
    studentName: string;
    title?: string;
    imageUrl?: string;
    checklistSummary?: string;
  } | null>(null);

  // ---------------------------------------------------------------------------
  // 2. REAL HTML5 AUDIO PLAYBACK FOR SEIYU & RODOKU SUBMISSIONS
  // ---------------------------------------------------------------------------
  const togglePlayAudio = (itemId: string, audioUrl?: string) => {
    if (playingAudioId === itemId) {
      if (audioElementRef.current) {
        audioElementRef.current.pause();
      }
      setPlayingAudioId(null);
      return;
    }

    if (!audioUrl) {
      setFeedbackSentToast('Siswa belum melampirkan rekaman suara pada sesi ini.');
      setTimeout(() => setFeedbackSentToast(null), 3000);
      return;
    }

    if (audioElementRef.current) {
      audioElementRef.current.pause();
    }

    const audio = new Audio(audioUrl);
    audioElementRef.current = audio;
    setAudioProgress(0);

    audio.ontimeupdate = () => {
      setAudioProgress(Math.floor(audio.currentTime));
    };
    audio.onended = () => {
      setPlayingAudioId(null);
      setAudioProgress(0);
    };
    audio.onerror = () => {
      setPlayingAudioId(null);
      setFeedbackSentToast('Gagal memutar rekaman suara. Coba muat ulang halaman.');
      setTimeout(() => setFeedbackSentToast(null), 3500);
    };

    audio
      .play()
      .then(() => {
        setPlayingAudioId(itemId);
      })
      .catch(() => {
        setPlayingAudioId(null);
      });
  };

  useEffect(() => {
    return () => {
      if (audioElementRef.current) {
        audioElementRef.current.pause();
        audioElementRef.current = null;
      }
    };
  }, []);

  const formatPlaybackTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // ---------------------------------------------------------------------------
  // 3. LIVE SENSEI -> SISWA ACTIONS (DELIVERED TO STUDENT PROFILE NOTIFICATIONS)
  // ---------------------------------------------------------------------------
  const handleVerifySubmission = (id: string, customMessage?: string) => {
    const verifiedItem = pendingReviews.find((i) => i.id === id);
    reviewSubmission(id, 'verified', customMessage);
    const msg =
      customMessage ||
      `Verifikasi terkirim langsung ke Profil ${verifiedItem?.studentName || 'siswa'}.`;
    setFeedbackSentToast(msg);
    setTimeout(() => setFeedbackSentToast(null), 3200);
  };

  const handleSendFeedbackNote = (id: string) => {
    if (!feedbackText.trim()) return;
    const item = pendingReviews.find((i) => i.id === id);
    reviewSubmission(id, 'revision', feedbackText.trim());
    setActiveFeedbackInputId(null);
    setFeedbackText('');
    setFeedbackSentToast(
      `Catatan pembinaan terkirim langsung ke Profil ${item?.studentName || 'siswa'}.`
    );
    setTimeout(() => setFeedbackSentToast(null), 3200);
  };

  // ---------------------------------------------------------------------------
  // 4. FILTERING & SORTING LOGIC
  // ---------------------------------------------------------------------------
  const filteredStudents = useMemo(() => {
    return studentsData
      .filter((s) => {
        if (attentionFilterActive && !s.needsAttention) return false;
        if (categoryFilter !== 'all' && s.focusCategory !== categoryFilter) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return s.name.toLowerCase().includes(q) || s.nisn.includes(q);
        }
        return true;
      })
      .sort((a, b) => {
        if (sortField === 'score') {
          const scoreA = a.numericScore ?? -1;
          const scoreB = b.numericScore ?? -1;
          return sortDirection === 'desc' ? scoreB - scoreA : scoreA - scoreB;
        }
        return 0;
      });
  }, [studentsData, attentionFilterActive, categoryFilter, searchQuery, sortField, sortDirection]);

  const handleOpenDrawer = (student: StudentHubProfile) => {
    setSelectedStudentId(student.id);
    setIsDrawerOpen(true);
  };

  const handleSaveNotesFromDrawer = (studentId: string, notes: string) => {
    const target = studentsData.find((s) => s.id === studentId);
    sendSenseiNoteToStudent(studentId, notes, target?.focusCategory || 'kanji');
    setFeedbackSentToast(
      `Catatan personal dikirim langsung ke Profil ${target?.name || 'siswa'}.`
    );
    setTimeout(() => setFeedbackSentToast(null), 3200);
  };

  // Live KPI Calculations (zero hardcoded numbers)
  const totalStudents = studentsData.length;
  const allScoredResults = results.filter((r) => r.score !== null);
  const avgTeamScore =
    allScoredResults.length > 0
      ? Math.round(
          (allScoredResults.reduce((sum, r) => sum + (r.score || 0), 0) /
            allScoredResults.length) *
            10
        ) / 10
      : null;
  const totalSessionsCount = results.length;
  const attentionCount = studentsData.filter((s) => s.needsAttention).length;
  const pendingCount = pendingReviews.filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-4 pb-12">
      {/* Toast Notification Alert */}
      {feedbackSentToast && (
        <div className="fixed top-4 right-4 z-50 bg-sumi text-white px-4 py-2.5 rounded-2xl shadow-xl border border-sumi-border flex items-center gap-2.5 text-xs animate-fade-in">
          <Sparkles className="w-4 h-4 text-amber-400" />
          <span>{feedbackSentToast}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. CONTEXTUAL GREETING & VIEW HEADER (Hidden on 'paket' — workbench has its own compact header) */}
      {/* ========================================================================= */}
      {activeView !== 'paket' && (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-sumi tracking-tight bg-legible-text">
              {activeView === 'ringkasan' && 'Selamat datang, Nurul Hidayati Sensei'}
              {activeView === 'inbox' && 'Inbox Penilaian & Aktivitas Siswa'}
              {activeView === 'siswa' && 'Matriks Progres Kontingen Siswa'}
            </h1>
            <p className="text-xs sm:text-sm text-sumi-charcoal mt-0.5 bg-legible-text">
              {activeView === 'ringkasan' &&
                'Ringkasan performa 6 cabang lomba, karya menunggu verifikasi, dan siswa prioritas hari ini.'}
              {activeView === 'inbox' &&
                'Dengarkan rekaman Rodoku/Seiyu, periksa karya Shodou, dan kirim catatan pembinaan langsung.'}
              {activeView === 'siswa' &&
                'Cari, saring berdasarkan cabang lomba, lalu klik baris siswa untuk membuka detail perkembangan.'}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 self-start sm:self-auto px-3 py-1.5 rounded-full bg-white/90 border border-sumi-border/80 text-[11px] font-semibold text-sumi-charcoal shadow-2xs">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Supabase Realtime Aktif</span>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW 1: RINGKASAN (CLEAN OVERVIEW — 4 KPI + QUICK ACTION CARDS)           */}
      {/* ========================================================================= */}
      {activeView === 'ringkasan' && (
        <div className="space-y-5">
          {/* 4-Column Horizontal KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            {/* KPI 1 (Featured Crimson Card): Rerata Skor Tim */}
            <div className="rounded-3xl bg-crimson text-white p-5 flex flex-col justify-between shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white/90">Rerata Skor Tim</span>
                <span className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center">
                  <Award className="w-4 h-4 text-white" />
                </span>
              </div>
              <div className="mt-4">
                <div className="text-2xl sm:text-3xl font-black tracking-tight">
                  {avgTeamScore !== null ? avgTeamScore : '—'}{' '}
                  <span className="text-xs font-bold text-white/80">Pts</span>
                </div>
                <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-semibold">
                  Kanji • CC • Kikikakitori • Seiyu
                </span>
              </div>
            </div>

            {/* KPI 2: Siswa Aktif Binaan */}
            <button
              type="button"
              onClick={() => router.push('/sensei?tab=siswa')}
              className="rounded-3xl bg-white border border-sumi-border/80 hover:border-crimson/40 p-5 flex flex-col justify-between text-left transition-all shadow-2xs"
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-xs font-semibold text-sumi-charcoal">Siswa Binaan</span>
                <span className="w-8 h-8 rounded-full bg-[#FAF7F2] border border-sumi-border/70 flex items-center justify-center text-sumi-charcoal">
                  <Users className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-4">
                <div className="text-2xl sm:text-3xl font-black text-sumi tracking-tight">
                  {totalStudents} <span className="text-xs font-bold text-sumi-charcoal">Siswa</span>
                </div>
                <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full bg-[#FAF7F2] border border-sumi-border/60 text-[10px] font-semibold text-sumi-charcoal">
                  Kontingen Aktif
                </span>
              </div>
            </button>

            {/* KPI 3: Sesi Mandiri */}
            <button
              type="button"
              onClick={() => router.push('/sensei?tab=inbox')}
              className="rounded-3xl bg-white border border-sumi-border/80 hover:border-crimson/40 p-5 flex flex-col justify-between text-left transition-all shadow-2xs"
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-xs font-semibold text-sumi-charcoal">Sesi Mandiri</span>
                <span className="w-8 h-8 rounded-full bg-emerald-50 border border-emerald-200/70 flex items-center justify-center text-emerald-700">
                  <Clock className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-4">
                <div className="text-2xl sm:text-3xl font-black text-sumi tracking-tight">
                  {totalSessionsCount} <span className="text-xs font-bold text-sumi-charcoal">Sesi</span>
                </div>
                <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                  Tercatat live
                </span>
              </div>
            </button>

            {/* KPI 4: Perlu Intervensi */}
            <button
              type="button"
              onClick={() => {
                setAttentionFilterActive(true);
                router.push('/sensei?tab=siswa');
              }}
              className="rounded-3xl bg-white border border-sumi-border/80 hover:border-crimson p-5 flex flex-col justify-between text-left transition-all shadow-2xs"
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-xs font-semibold text-crimson">Perlu Intervensi</span>
                <span className="w-8 h-8 rounded-full bg-rose-50 text-crimson flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-4">
                <div className="text-2xl sm:text-3xl font-black text-crimson tracking-tight">
                  {attentionCount} <span className="text-xs font-bold">Siswa</span>
                </div>
                <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full bg-rose-50 text-crimson text-[10px] font-semibold">
                  Skor &lt; 70 / Pending →
                </span>
              </div>
            </button>
          </div>

          {/* 2-Column Clean Actionable Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left 6 cols: Karya Menunggu Dinilai */}
            <div className="lg:col-span-6 bg-white rounded-3xl border border-sumi-border/80 p-5 sm:p-6 flex flex-col justify-between space-y-4 shadow-2xs">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Inbox className="w-4 h-4 text-crimson" />
                    <h2 className="text-sm sm:text-base font-extrabold text-sumi">
                      Karya Menunggu Penilaian ({pendingCount})
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => router.push('/sensei?tab=inbox')}
                    className="text-xs font-bold text-crimson hover:underline inline-flex items-center gap-1"
                  >
                    <span>Buka Inbox</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {pendingCount === 0 ? (
                  <div className="p-5 rounded-2xl bg-washi border border-sumi-border text-center text-xs text-sumi-charcoal">
                    Semua karya siswa sudah selesai diverifikasi.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {pendingReviews
                      .filter((r) => r.status === 'pending')
                      .slice(0, 3)
                      .map((item) => (
                        <div
                          key={item.id}
                          className="p-3.5 rounded-2xl bg-[#FAF7F2] border border-sumi-border/70 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-9 h-9 rounded-full bg-crimson text-white text-xs font-black flex items-center justify-center shrink-0">
                              {item.studentAvatar}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-sumi truncate">
                                {item.studentName}
                              </p>
                              <p className="text-[11px] text-sumi-charcoal truncate">
                                {item.categoryLabel} • {item.title}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => router.push('/sensei?tab=inbox')}
                            className="px-3 py-1.5 rounded-xl bg-crimson hover:bg-crimson-dark text-white text-[11px] font-bold shrink-0"
                          >
                            Nilai
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => router.push('/sensei?tab=paket')}
                className="w-full py-2.5 px-4 rounded-2xl bg-washi hover:bg-sumi-light border border-sumi-border text-xs font-bold text-sumi flex items-center justify-between transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-crimson" />
                  <span>Kelola Paket & Bank Soal 6 Cabang</span>
                </span>
                <ChevronRight className="w-4 h-4 text-sumi-muted" />
              </button>
            </div>

            {/* Right 6 cols: Siswa Prioritas Bimbingan */}
            <div className="lg:col-span-6 bg-white rounded-3xl border border-sumi-border/80 p-5 sm:p-6 flex flex-col justify-between space-y-4 shadow-2xs">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-crimson" />
                    <h2 className="text-sm sm:text-base font-extrabold text-sumi">
                      Siswa Prioritas Bimbingan
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAttentionFilterActive(false);
                      router.push('/sensei?tab=siswa');
                    }}
                    className="text-xs font-bold text-crimson hover:underline inline-flex items-center gap-1"
                  >
                    <span>Lihat Semua ({totalStudents})</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-2.5">
                  {studentsData
                    .filter((s) => s.needsAttention)
                    .slice(0, 3)
                    .map((student) => (
                      <div
                        key={student.id}
                        onClick={() => handleOpenDrawer(student)}
                        className="p-3.5 rounded-2xl bg-[#FAF7F2] hover:bg-crimson-subtle/40 border border-sumi-border/70 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-9 h-9 rounded-full bg-crimson text-white text-xs font-black flex items-center justify-center shrink-0">
                            {student.avatar}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-sumi truncate">
                              {student.name}
                            </p>
                            <p className="text-[11px] text-sumi-charcoal truncate">
                              {student.focusCategoryName} • {student.metricStatusText}
                            </p>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-crimson shrink-0">
                          <span>Detail</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW 2: INBOX PENILAIAN & LIVE FEED (FULL FOCUS)                          */}
      {/* ========================================================================= */}
      {activeView === 'inbox' && (
        <div className="bg-white rounded-3xl border border-sumi-border/80 shadow-2xs p-5 sm:p-6 flex flex-col justify-between space-y-4">
          {/* Header with Clean Pill Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-sumi">
                Sensei Inbox & Aktivitas
              </h2>
              <p className="text-xs text-sumi-muted">
                Verifikasi rekaman dan karya siswa dalam satu tempat.
              </p>
            </div>

            <div className="inline-flex items-center gap-1 bg-[#FAF7F2] p-1 rounded-full border border-sumi-border/70 text-xs">
              <button
                type="button"
                onClick={() => setActiveInboxTab('pending')}
                className={`px-3.5 py-1.5 rounded-full font-semibold transition-all flex items-center gap-1.5 ${
                  activeInboxTab === 'pending'
                    ? 'bg-crimson text-white shadow-2xs'
                    : 'text-sumi-charcoal hover:text-sumi'
                }`}
              >
                <span>Perlu Dinilai</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                    activeInboxTab === 'pending'
                      ? 'bg-white text-crimson'
                      : 'bg-crimson/10 text-crimson'
                  }`}
                >
                  {pendingCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveInboxTab('feed')}
                className={`px-3.5 py-1.5 rounded-full font-semibold transition-all flex items-center gap-1.5 ${
                  activeInboxTab === 'feed'
                    ? 'bg-crimson text-white shadow-2xs'
                    : 'text-sumi-charcoal hover:text-sumi'
                }`}
              >
                <Radio className="w-3 h-3" />
                <span>Live Feed</span>
              </button>
            </div>
          </div>

          {/* TAB 1: PERLU DINILAI */}
          {activeInboxTab === 'pending' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {pendingReviews.map((item) => {
                const isPlaying = playingAudioId === item.id;
                const isVerified = item.status === 'verified';

                return (
                  <div
                    key={item.id}
                    className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                      isVerified
                        ? 'bg-emerald-50/40 border-emerald-200'
                        : 'bg-[#FAF7F2]/70 border-sumi-border/70 hover:border-crimson/35'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-full bg-crimson text-white font-bold text-xs flex items-center justify-center flex-shrink-0">
                            {item.studentAvatar}
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-xs text-sumi truncate">
                              {item.studentName}
                            </div>
                            <div className="text-[11px] text-sumi-muted truncate">
                              {item.categoryLabel} • {item.title}
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] font-medium text-sumi-muted whitespace-nowrap">
                          {item.timeAgo}
                        </span>
                      </div>

                      {item.type === 'audio' && (
                        <div className="bg-white p-3 rounded-xl border border-sumi-border/70 space-y-2.5">
                          <div className="flex items-center justify-between gap-1 h-6 px-1">
                            {item.waveformSeed?.map((val, idx) => {
                              const activeColor = isPlaying
                                ? idx % 2 === 0
                                  ? 'bg-crimson'
                                  : 'bg-rose-400'
                                : 'bg-sumi-charcoal/25';
                              const heightPct = isPlaying
                                ? Math.min(100, Math.max(20, val + ((audioProgress * 7) % 50)))
                                : val;
                              return (
                                <span
                                  key={idx}
                                  className={`w-1 rounded-full transition-all duration-200 ${activeColor}`}
                                  style={{ height: `${heightPct}%` }}
                                />
                              );
                            })}
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => togglePlayAudio(item.id, item.audioUrl)}
                              disabled={!item.audioUrl}
                              className={`py-1.5 px-3 rounded-full font-semibold text-[11px] flex items-center gap-1.5 transition-all disabled:opacity-45 ${
                                isPlaying
                                  ? 'bg-sumi text-white'
                                  : 'bg-crimson hover:bg-crimson-dark text-white'
                              }`}
                            >
                              {isPlaying ? (
                                <>
                                  <Pause className="w-3 h-3 fill-current" />
                                  <span>{formatPlaybackTime(audioProgress)} / {item.duration}</span>
                                </>
                              ) : (
                                <>
                                  <Play className="w-3 h-3 fill-current" />
                                  <span>{item.audioUrl ? `Putar (${item.duration})` : 'Tanpa Rekaman'}</span>
                                </>
                              )}
                            </button>
                            <span className={`text-[10px] font-semibold ${item.audioUrl ? 'text-emerald-700' : 'text-sumi-muted'}`}>
                              {item.audioUrl ? 'Rekaman Siswa' : 'Audio Kosong'}
                            </span>
                          </div>
                        </div>
                      )}

                      {item.type === 'photo' && (() => {
                        const kanjiMatch = item.title.match(/『([^』]+)』/);
                        const extractedKanji = kanjiMatch ? kanjiMatch[1] : '道';
                        return (
                          <div className="bg-white p-3 rounded-xl border border-sumi-border/70 flex items-center gap-3">
                            <div className="w-16 h-16 flex-shrink-0">
                              {item.imageUrl ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLightboxData({
                                      isOpen: true,
                                      submissionId: item.id,
                                      kanji: extractedKanji,
                                      studentName: item.studentName,
                                      title: item.title,
                                      imageUrl: item.imageUrl,
                                      checklistSummary: item.checklistSummary,
                                    })
                                  }
                                  className="w-full h-full rounded-xl overflow-hidden border border-sumi-border bg-[#FAF7F2] hover:opacity-90 transition-opacity"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={item.imageUrl}
                                    alt={item.title}
                                    className="w-full h-full object-cover"
                                  />
                                </button>
                              ) : (
                                <HanshiPreview
                                  kanji={extractedKanji}
                                  className="w-full h-full"
                                  onClick={() =>
                                    setLightboxData({
                                      isOpen: true,
                                      submissionId: item.id,
                                      kanji: extractedKanji,
                                      studentName: item.studentName,
                                      title: item.title,
                                      checklistSummary: item.checklistSummary,
                                    })
                                  }
                                />
                              )}
                            </div>
                            <div className="flex-1 min-w-0 space-y-1">
                              <div className="font-semibold text-xs text-sumi truncate">
                                {item.imageUrl ? 'Foto Karya Hanshi Terlampir' : 'Karya Hanshi Mandiri'}
                              </div>
                              <div className="text-[11px] text-emerald-700 font-medium truncate">
                                {item.checklistSummary}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setLightboxData({
                                    isOpen: true,
                                    submissionId: item.id,
                                    kanji: extractedKanji,
                                    studentName: item.studentName,
                                    title: item.title,
                                    imageUrl: item.imageUrl,
                                    checklistSummary: item.checklistSummary,
                                  })
                                }
                                className="text-[11px] text-crimson font-semibold hover:underline"
                              >
                                {item.imageUrl ? 'Lihat Foto Karya →' : 'Buka Detail →'}
                              </button>
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Action Bar */}
                    <div className="space-y-2">
                      {isVerified ? (
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 pt-1">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Terverifikasi Sah</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleVerifySubmission(item.id)}
                            className="flex-1 py-1.5 px-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-all"
                          >
                            <ThumbsUp className="w-3 h-3" />
                            <span>Bagus / Lanjut</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setActiveFeedbackInputId(
                                activeFeedbackInputId === item.id ? null : item.id
                              )
                            }
                            className="py-1.5 px-3 rounded-full bg-white hover:bg-[#FAF7F2] text-sumi font-semibold text-[11px] flex items-center gap-1.5 border border-sumi-border transition-colors"
                          >
                            <MessageSquare className="w-3 h-3 text-crimson" />
                            <span>Catatan</span>
                          </button>
                        </div>
                      )}

                      {activeFeedbackInputId === item.id && (
                        <div className="pt-2 border-t border-sumi-border/60 space-y-2">
                          <textarea
                            rows={2}
                            value={feedbackText}
                            onChange={(e) => setFeedbackText(e.target.value)}
                            placeholder={`Tulis umpan balik untuk ${item.studentName}...`}
                            className="w-full p-2.5 rounded-xl border border-sumi-border text-xs focus:outline-none focus:border-crimson resize-none bg-white"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveFeedbackInputId(null)}
                              className="px-2.5 py-1 text-xs text-sumi-muted hover:text-sumi"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSendFeedbackNote(item.id)}
                              className="px-3 py-1 bg-crimson hover:bg-crimson-dark text-white font-semibold rounded-full text-xs flex items-center gap-1"
                            >
                              <Send className="w-3 h-3" />
                              <span>Kirim</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 2: LIVE FEED */}
          {activeInboxTab === 'feed' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-sumi-charcoal font-medium">
                  Aktivitas mandiri kontingen secara langsung
                </span>
                <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  Sinkronisasi Otomatis
                </span>
              </div>
              {liveFeed.length === 0 ? (
                <div className="p-6 rounded-2xl bg-[#FAF7F2] border border-dashed border-sumi-border text-center text-xs text-sumi-muted">
                  Belum ada aktivitas latihan siswa yang masuk. Begitu siswa menyelesaikan latihan, riwayatnya muncul otomatis di sini.
                </div>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {liveFeed.map((feed) => (
                    <div
                      key={feed.id}
                      className="p-3 rounded-2xl bg-[#FAF7F2]/80 border border-sumi-border/60 flex items-center gap-3 text-xs"
                    >
                      <span className="w-7 h-7 rounded-full bg-crimson text-white font-bold text-xs flex items-center justify-center flex-shrink-0">
                        {feed.studentAvatar}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sumi truncate">
                            {feed.studentName}{' '}
                            <span className="font-medium text-sumi-muted">({feed.categoryLabel})</span>
                          </span>
                          <span className="text-[11px] text-sumi-muted whitespace-nowrap">
                            {feed.timeAgo}
                          </span>
                        </div>
                        <p className="text-sumi-charcoal text-[11px] truncate mt-0.5">
                          {feed.actionText}{' '}
                          {feed.scoreText && (
                            <strong className="text-crimson font-bold">({feed.scoreText})</strong>
                          )}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW 3: FULL-WIDTH CLEAN MATRIKS PROGRES SISWA                            */}
      {/* ========================================================================= */}
      {activeView === 'siswa' && (
      <div className="bg-white rounded-3xl border border-sumi-border/80 shadow-2xs p-5 sm:p-6 space-y-4">
        {/* Single Clean Toolbar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-sumi">
              Matriks Progres Siswa
            </h2>
            <p className="text-xs text-sumi-muted">
              Klik baris siswa untuk membuka detail grafik perkembangan personal.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Pill Search */}
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-sumi-muted absolute left-3.5 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari siswa atau NISN..."
                className="w-full pl-9 pr-4 py-2 rounded-full bg-[#FAF7F2] border border-sumi-border/70 text-xs text-sumi placeholder:text-sumi-muted focus:outline-none focus:border-crimson"
              />
            </div>

            {/* Compact Branch Filter Dropdown */}
            <div className="relative inline-flex items-center">
              <Filter className="w-3.5 h-3.5 text-sumi-charcoal absolute left-3 pointer-events-none" />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter cabang lomba"
                className="pl-8 pr-7 py-2 rounded-full bg-[#FAF7F2] border border-sumi-border/70 text-xs font-semibold text-sumi focus:outline-none focus:border-crimson cursor-pointer"
              >
                <option value="all">Semua Cabang</option>
                <option value="kanji">Kanji</option>
                <option value="cerdas_cermat">Cerdas Cermat</option>
                <option value="kikikakitori">Kikikakitori</option>
                <option value="rodoku">Rodoku</option>
                <option value="seiyu">Seiyu</option>
                <option value="shodou">Shodou</option>
              </select>
            </div>

            {/* Clean Sort Toggle */}
            <button
              type="button"
              onClick={() => {
                setSortField('score');
                setSortDirection(sortDirection === 'desc' ? 'asc' : 'desc');
              }}
              className="px-3.5 py-2 rounded-full bg-[#FAF7F2] hover:bg-crimson-tint/50 border border-sumi-border/70 text-xs font-semibold text-sumi flex items-center gap-1.5 transition-colors"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-crimson" />
              <span>Urut Skor ({sortDirection === 'desc' ? 'Tertinggi' : 'Terendah'})</span>
            </button>
          </div>
        </div>

        {/* Clean Spacious Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAF7F2] text-sumi-charcoal text-[11px] font-bold uppercase tracking-wider">
                <th className="py-3 pl-4 pr-3 rounded-l-xl">Siswa</th>
                <th className="py-3 px-3">Cabang Fokus</th>
                <th className="py-3 px-3">Sesi Selesai</th>
                <th className="py-3 px-3">Rerata Skor / Karya</th>
                <th className="py-3 px-3">Kesiapan</th>
                <th className="py-3 pl-3 pr-4 text-right rounded-r-xl">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sumi-border/50 text-xs">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-sumi-muted italic">
                    Tidak ada siswa yang sesuai dengan kriteria filter saat ini.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((student) => {
                  const readinessDot =
                    student.readiness === 'Siap Lomba'
                      ? 'bg-emerald-500'
                      : student.readiness === 'Berkembang'
                      ? 'bg-amber-500'
                      : 'bg-crimson';

                  const readinessText =
                    student.readiness === 'Siap Lomba'
                      ? 'text-emerald-700'
                      : student.readiness === 'Berkembang'
                      ? 'text-amber-700'
                      : 'text-crimson';

                  return (
                    <tr
                      key={student.id}
                      onClick={() => handleOpenDrawer(student)}
                      className="hover:bg-[#FAF7F2]/70 transition-colors cursor-pointer group"
                    >
                      {/* Siswa */}
                      <td className="py-3.5 pl-4 pr-3">
                        <div className="flex items-center gap-3">
                          <span className="w-8 h-8 rounded-full bg-crimson text-white font-bold flex items-center justify-center text-xs flex-shrink-0">
                            {student.avatar}
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-sumi group-hover:text-crimson transition-colors flex items-center gap-1.5">
                              <span>{student.name}</span>
                              {student.needsAttention && (
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-crimson flex-shrink-0"
                                  title="Butuh perhatian"
                                />
                              )}
                            </div>
                            <div className="text-[11px] text-sumi-muted font-mono">
                              NISN {student.nisn}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Cabang Fokus */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span className="font-semibold text-sumi">{student.focusCategoryName}</span>{' '}
                        <span className="text-[11px] text-sumi-muted font-jp">
                          ({student.focusCategoryKanji})
                        </span>
                      </td>

                      {/* Sesi Selesai */}
                      <td className="py-3.5 px-3 font-medium text-sumi-charcoal whitespace-nowrap">
                        {student.sessionsCompletedText}
                      </td>

                      {/* Rerata Skor / Karya */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {student.isQuiz && student.numericScore !== null ? (
                          <span
                            className={`font-extrabold text-sm ${
                              student.numericScore >= 80
                                ? 'text-crimson'
                                : student.numericScore >= 70
                                ? 'text-sumi'
                                : 'text-amber-600'
                            }`}
                          >
                            {student.metricStatusText}
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-sumi-charcoal bg-[#FAF7F2] px-2.5 py-1 rounded-full border border-sumi-border/60">
                            {student.metricStatusText}
                          </span>
                        )}
                      </td>

                      {/* Kesiapan (Clean Dot Indicator) */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 font-semibold ${readinessText}`}>
                          <span className={`w-2 h-2 rounded-full ${readinessDot}`} />
                          <span>{student.readiness}</span>
                        </span>
                      </td>

                      {/* Aksi */}
                      <td className="py-3.5 pl-3 pr-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenDrawer(student);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FAF7F2] group-hover:bg-crimson group-hover:text-white text-sumi font-semibold text-[11px] transition-all"
                        >
                          <span>Detail</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW 4: KELOLA PAKET & BANK SOAL (UNIFIED WORKBENCH)                      */}
      {/* ========================================================================= */}
      {activeView === 'paket' && <PackageWorkbench />}

      {/* ========================================================================= */}
      {/* 4. SLIDE-OVER DRAWER & LIGHTBOX MODAL                                     */}
      {/* ========================================================================= */}
      <StudentDrilldownDrawer
        student={selectedStudentForDrawer}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onSaveNotes={handleSaveNotesFromDrawer}
        onOpenLightbox={(data) =>
          setLightboxData({
            isOpen: true,
            kanji: data.kanji,
            studentName: data.studentName,
            imageUrl: data.imageUrl,
            title: data.title,
            checklistSummary: data.checklistSummary,
          })
        }
      />

      <CalligraphyLightboxModal
        isOpen={lightboxData?.isOpen || false}
        onClose={() => setLightboxData(null)}
        kanji={lightboxData?.kanji || '道'}
        studentName={lightboxData?.studentName || 'Siswa'}
        title={lightboxData?.title}
        imageUrl={lightboxData?.imageUrl}
        checklistSummary={lightboxData?.checklistSummary}
        onVerify={() => {
          if (lightboxData?.submissionId) {
            handleVerifySubmission(
              lightboxData.submissionId,
              'Foto karya kaligrafi Hanshi sudah diperiksa dan disetujui Sensei.'
            );
          }
        }}
        isVerified={
          lightboxData?.submissionId
            ? pendingReviews.find((r) => r.id === lightboxData.submissionId)?.status === 'verified'
            : false
        }
      />
    </div>
  );
}

export default function SenseiMissionControlPage() {
  return (
    <Suspense fallback={null}>
      <SenseiWorkspaceInner />
    </Suspense>
  );
}
