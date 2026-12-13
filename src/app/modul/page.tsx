'use client';

import React, { Suspense, useEffect, useRef, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Volume2,
  VolumeX,
  Download,
  Maximize2,
  Minimize2,
  List,
  X,
  ExternalLink,
  BookOpen,
  ZoomIn,
  ZoomOut,
  FileText,
  Columns2,
} from 'lucide-react';
import { PageFlip } from 'page-flip';

const TOTAL_PAGES = 56;

const PAGE_IMAGES = Array.from({ length: TOTAL_PAGES }, (_, i) => {
  const num = String(i + 1).padStart(2, '0');
  return `/modul-pages/page-${num}.jpg?v=4`;
});

interface ChapterDef {
  slug: string;
  tag: string;
  shortLabel: string;
  title: string;
  startPage: number;
  endPage: number;
  practiceHref: string;
  practiceLabel: string;
}

const CHAPTERS: ChapterDef[] = [
  {
    slug: 'kana',
    tag: 'BAB 0',
    shortLabel: 'Kana & N5–N4',
    title: 'Pengantar, Hiragana, Katakana & Tata Bahasa N5–N4',
    startPage: 4,
    endPage: 12,
    practiceHref: '/siswa',
    practiceLabel: 'Buka Portal J-TRAIN',
  },
  {
    slug: 'shodou',
    tag: 'BAB 1',
    shortLabel: 'Shodou',
    title: 'Shodou — Asal-Usul, Teknik Kuas & Kaligrafi Jepang',
    startPage: 13,
    endPage: 18,
    practiceHref: '/siswa/lomba/shodou',
    practiceLabel: 'Latihan Shodou',
  },
  {
    slug: 'kanji',
    tag: 'BAB 2',
    shortLabel: '140 Kanji',
    title: 'Kanji Kompetisi — Bank Lengkap 140 Kanji N5–N4',
    startPage: 19,
    endPage: 29,
    practiceHref: '/siswa/lomba/kanji',
    practiceLabel: 'Latihan Kanji',
  },
  {
    slug: 'kikikakitori',
    tag: 'BAB 3',
    shortLabel: 'Kikikakitori',
    title: 'Kikikakitori — Strategi Menyimak Audio & 6 Jebakan',
    startPage: 30,
    endPage: 35,
    practiceHref: '/siswa/lomba/kikikakitori',
    practiceLabel: 'Latihan Kikikakitori',
  },
  {
    slug: 'seiyu',
    tag: 'BAB 4',
    shortLabel: 'Seiyu',
    title: 'Seiyu — Pernapasan, Pitch Accent, Emosi & Mimic Party',
    startPage: 36,
    endPage: 41,
    practiceHref: '/siswa/lomba/seiyu',
    practiceLabel: 'Studio Seiyu',
  },
  {
    slug: 'rodoku',
    tag: 'BAB 5',
    shortLabel: 'Rodoku',
    title: 'Rodoku — Tempo, Jeda Ma & Naskah Sastra Furigana',
    startPage: 42,
    endPage: 46,
    practiceHref: '/siswa/lomba/rodoku',
    practiceLabel: 'Latihan Rodoku',
  },
  {
    slug: 'cerdas-cermat',
    tag: 'BAB 6',
    shortLabel: 'Budaya',
    title: 'Cerdas Cermat — Geografi, 4 Musim, Etika, Sejarah & Kotowaza',
    startPage: 47,
    endPage: 55,
    practiceHref: '/siswa/lomba/cerdas-cermat',
    practiceLabel: 'Latihan Cerdas Cermat',
  },
];

const TOC_ITEMS = [
  { page: 1, tag: 'Sampul', title: 'Sampul Depan — Modul Pembelajaran J-TRAIN' },
  { page: 2, tag: 'Daftar Isi', title: 'Daftar Isi Modul (Bag. 1: Bab 0–2)' },
  { page: 3, tag: 'Daftar Isi', title: 'Daftar Isi Modul (Bag. 2: Bab 3–6)' },
  { page: 4, tag: 'BAB 0', title: 'Pembuka Bab 0 — Pengantar & Peta Belajar N5–N4' },
  { page: 5, tag: 'BAB 0', title: '0.1 Tabel Lengkap 46 Hiragana Dasar (Gojuon)' },
  { page: 6, tag: 'BAB 0', title: '0.2 Dakuten, Handakuten, Yoon, Sokuon & Bunyi Panjang' },
  { page: 7, tag: 'BAB 0', title: '0.3 Tabel Lengkap 46 Katakana & Bunyi Asing' },
  { page: 8, tag: 'BAB 0', title: '0.4 Pembeda Huruf Mirip (シ/ツ, ソ/ン) & Serapan' },
  { page: 9, tag: 'BAB 0', title: '0.5 Struktur Kalimat S–O–V & 10 Partikel Wajib' },
  { page: 10, tag: 'BAB 0', title: '0.6 Konjugasi Kata Kerja Gol. 1, 2, 3 (5 Bentuk)' },
  { page: 11, tag: 'BAB 0', title: '0.7 Kata Sifat (-い / -な) & 12 Pola Tata Bahasa N4' },
  { page: 12, tag: 'BAB 0', title: '0.8 Evaluasi Bab 0: Latihan Kana & Tata Bahasa' },
  { page: 13, tag: 'BAB 1', title: 'Pembuka Bab 1 — Asal-Usul & Filosofi Shodou' },
  { page: 14, tag: 'BAB 1', title: '1.1 4 Harta Ruang Tulis (Bunbo Shibo) & Meja' },
  { page: 15, tag: 'BAB 1', title: '1.2 Postur Tubuh, Pegangan Kuas & Kontrol Tinta' },
  { page: 16, tag: 'BAB 1', title: '1.3 Teknik Tome–Hane–Harai & 8 Goresan Eiji Happo' },
  { page: 17, tag: 'BAB 1', title: '1.4 7 Aturan Kakijun & Keseimbangan Ruang Hanshi' },
  { page: 18, tag: 'BAB 1', title: '1.5 6 Kanji Kompetisi Shodou & Rubrik Juri' },
  { page: 19, tag: 'BAB 2', title: 'Pembuka Bab 2 — Cara Kerja Kanji & Target N5–N4' },
  { page: 20, tag: 'BAB 2', title: '2.1 Onyomi, Kunyomi & 12 Radikal (Bushu) Kunci' },
  { page: 21, tag: 'BAB 2', title: '2.2 Bank Kanji N5 (1–20): Angka, Waktu & Hari' },
  { page: 22, tag: 'BAB 2', title: '2.3 Bank Kanji N5 (21–40): Alam, Arah & Lokasi' },
  { page: 23, tag: 'BAB 2', title: '2.4 Bank Kanji N5 (41–60): Orang & Sekolah' },
  { page: 24, tag: 'BAB 2', title: '2.5 Bank Kanji N5 (61–80): Aktivitas & Sifat' },
  { page: 25, tag: 'BAB 2', title: '2.6 Bank Kanji N4 (81–100): Pendidikan & Ujian' },
  { page: 26, tag: 'BAB 2', title: '2.7 Bank Kanji N4 (101–120): Transportasi & Kota' },
  { page: 27, tag: 'BAB 2', title: '2.8 Bank Kanji N4 (121–140): Perasaan & Pikiran' },
  { page: 28, tag: 'BAB 2', title: '2.9 12 Pasangan Kanji Mirip & 10 Jukujikun' },
  { page: 29, tag: 'BAB 2', title: '2.10 Simulasi Ujian Kanji Kompetisi (12 Soal)' },
  { page: 30, tag: 'BAB 3', title: 'Pembuka Bab 3 — Mengenal Kikikakitori & Fokus' },
  { page: 31, tag: 'BAB 3', title: '3.1 Teknik Shorthand 5W1H & Mode Ujian Terkunci' },
  { page: 32, tag: 'BAB 3', title: '3.2 Kamus Audio Angka, Jam, Tanggal & Josushi' },
  { page: 33, tag: 'BAB 3', title: '3.3 Ungkapan Kunci Stasiun, Toko & Sekolah' },
  { page: 34, tag: 'BAB 3', title: '3.4 6 Jebakan Klasik Audio N5–N4' },
  { page: 35, tag: 'BAB 3', title: '3.5 Latihan Analisis 4 Transkrip Audio + Kunci' },
  { page: 36, tag: 'BAB 4', title: 'Pembuka Bab 4 — Sejarah Seiyu & Peran Suara' },
  { page: 37, tag: 'BAB 4', title: '4.1 Pernapasan Diafragma, Vokal & Senam Lidah' },
  { page: 38, tag: 'BAB 4', title: '4.2 Panduan 4 Pola Pitch Accent Bahasa Jepang' },
  { page: 39, tag: 'BAB 4', title: '4.3 Matriks 6 Emosi & Warna Suara Karakter' },
  { page: 40, tag: 'BAB 4', title: '4.4 Naskah Dialog Praktik Seiyu (2 Adegan)' },
  { page: 41, tag: 'BAB 4', title: '4.5 Shadowing 77 Klip Mimic Seiyu & Rubrik Juri' },
  { page: 42, tag: 'BAB 5', title: 'Pembuka Bab 5 — Mengenal Rodoku vs Seiyu' },
  { page: 43, tag: 'BAB 5', title: '5.1 Tempo, Jeda (Ma) & 5 Tanda Baca Jepang' },
  { page: 44, tag: 'BAB 5', title: '5.2 Suara Narator vs Tokoh & 4 Persiapan Tampil' },
  { page: 45, tag: 'BAB 5', title: '5.3 Naskah Latihan 1: Dongeng Momotaro' },
  { page: 46, tag: 'BAB 5', title: '5.4 Naskah Latihan 2: Esai Musim Semi & Rubrik' },
  { page: 47, tag: 'BAB 6', title: 'Pembuka Bab 6 — Cakupan Cerdas Cermat & Buzzer' },
  { page: 48, tag: 'BAB 6', title: '6.1 Geografi 4 Pulau Utama & 8 Wilayah Jepang' },
  { page: 49, tag: 'BAB 6', title: '6.2 4 Musim (Shiki) & 8 Festival Besar Jepang' },
  { page: 50, tag: 'BAB 6', title: '6.3 Etika Ojigi (15°–45°) & 5 Pantangan Sumpit' },
  { page: 51, tag: 'BAB 6', title: '6.4 Seni Tradisional & Kuliner Washoku UNESCO' },
  { page: 52, tag: 'BAB 6', title: '6.5 12 Kotowaza & 4 Yojijukugo Wajib Hafal' },
  { page: 53, tag: 'BAB 6', title: '6.6 Sejarah Era Jepang (Jomon hingga Reiwa)' },
  { page: 54, tag: 'BAB 6', title: '6.7 Simulasi Cerdas Cermat Paket A (10 Soal)' },
  { page: 55, tag: 'BAB 6', title: '6.8 Simulasi Cerdas Cermat Paket B (10 Soal)' },
  { page: 56, tag: 'Penutup', title: 'Sampul Belakang — J-TRAIN MAN 1 Pasuruan' },
];

function resolveInitialPage(babParam: string | null, pageParam: string | null): number {
  if (babParam) {
    const normalized = babParam.toLowerCase().trim();
    const aliases: Record<string, string> = {
      pengantar: 'kana',
      hiragana: 'kana',
      katakana: 'kana',
      shoudou: 'shodou',
      shoudoku: 'shodou',
      shodo: 'shodou',
      kaligrafi: 'shodou',
      choukai: 'kikikakitori',
      chokai: 'kikikakitori',
      menyimak: 'kikikakitori',
      seiyuu: 'seiyu',
      dubbing: 'seiyu',
      roudoku: 'rodoku',
      budaya: 'cerdas-cermat',
      cc: 'cerdas-cermat',
    };
    const targetSlug = aliases[normalized] ?? normalized;
    const found = CHAPTERS.find((c) => c.slug === targetSlug);
    if (found) return found.startPage;
  }
  if (pageParam) {
    const parsed = parseInt(pageParam, 10);
    if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= TOTAL_PAGES) {
      return parsed;
    }
  }
  return 1;
}

function playPageFlipSound() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const duration = 0.14;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.16;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400;
    filter.Q.value = 0.8;
    src.connect(filter);
    filter.connect(ctx.destination);
    src.start();
    setTimeout(() => ctx.close().catch(() => {}), 260);
  } catch {
    // Ignore autoplay restrictions
  }
}

function ModulFlipbookInner() {
  const searchParams = useSearchParams();
  const babParam = searchParams.get('bab');
  const pageParam = searchParams.get('page');

  const initialPage = useMemo(
    () => resolveInitialPage(babParam, pageParam),
    [babParam, pageParam]
  );

  const stageRef = useRef<HTMLDivElement>(null);
  const bookContainerRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<PageFlip | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const isMobileRef = useRef(false);

  const [currentPage, setCurrentPage] = useState(initialPage);
  const [isPortrait, setIsPortrait] = useState(false);
  const [singlePageMode, setSinglePageMode] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [isTocOpen, setIsTocOpen] = useState(false);
  const [isReady, setIsReady] = useState(false);

  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const currentPageRef = useRef(currentPage);
  currentPageRef.current = currentPage;

  // Sync if URL query ?bab= or ?page= changes dynamically
  useEffect(() => {
    setCurrentPage(initialPage);
    if (flipRef.current) {
      try {
        flipRef.current.turnToPage(initialPage - 1);
      } catch {
        // ignore
      }
    }
  }, [initialPage]);

  // Initialize & responsively size StPageFlip (Laptop 2-page + Mobile 1-page portrait)
  useEffect(() => {
    const container = bookContainerRef.current;
    const stage = stageRef.current;
    if (!container || !stage) return;

    const initBook = (restorePageIdx = 0) => {
      if (flipRef.current) {
        try {
          flipRef.current.destroy();
        } catch {
          // ignore
        }
        flipRef.current = null;
      }
      container.innerHTML = '';

      const stageW = stage.clientWidth;
      const stageH = stage.clientHeight;
      const mobile = stageW < 768;
      isMobileRef.current = mobile;
      const useSingle = mobile || singlePageMode;
      setIsPortrait(useSingle);

      const ratio = 794 / 1123;
      const padX = mobile ? 14 : useSingle ? 80 : 72;
      const padY = 12;
      const availW = Math.max(250, stageW - padX);
      const availH = Math.max(340, stageH - padY);

      let pageH = availH;
      let pageW = Math.round(pageH * ratio);

      if (useSingle) {
        if (pageW > availW) {
          pageW = availW;
          pageH = Math.round(pageW / ratio);
        }
      } else {
        if (pageW * 2 > availW) {
          pageW = Math.floor(availW / 2);
          pageH = Math.round(pageW / ratio);
        }
      }

      const bookEl = document.createElement('div');
      bookEl.className = 'jtrain-modul-flipbook';

      PAGE_IMAGES.forEach((src, idx) => {
        const pageDiv = document.createElement('div');
        pageDiv.className = 'jtrain-modul-page';
        pageDiv.setAttribute('data-density', idx === 0 || idx === TOTAL_PAGES - 1 ? 'hard' : 'soft');
        pageDiv.style.background = '#FFFFFF';
        pageDiv.style.overflow = 'hidden';

        const img = document.createElement('img');
        img.src = src;
        img.alt = `Halaman ${idx + 1} Modul Pembelajaran J-TRAIN`;
        img.draggable = false;
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.objectFit = 'contain';
        img.style.display = 'block';
        img.style.userSelect = 'none';

        pageDiv.appendChild(img);
        bookEl.appendChild(pageDiv);
      });

      container.appendChild(bookEl);

      const pf = new PageFlip(bookEl, {
        width: pageW,
        height: pageH,
        size: 'fixed',
        minWidth: 240,
        maxWidth: 900,
        minHeight: 340,
        maxHeight: 1200,
        drawShadow: true,
        flippingTime: 620,
        usePortrait: useSingle,
        startZIndex: 0,
        autoSize: false,
        maxShadowOpacity: 0.48,
        showCover: true,
        mobileScrollSupport: true,
        useMouseEvents: !mobile,
      });

      pf.loadFromHTML(bookEl.querySelectorAll('.jtrain-modul-page'));

      pf.on('flip', (e) => {
        const nextIdx = typeof e.data === 'number' ? e.data : 0;
        setCurrentPage(nextIdx + 1);
        if (soundRef.current) playPageFlipSound();
      });

      flipRef.current = pf;
      setIsReady(true);

      if (restorePageIdx > 0) {
        setTimeout(() => {
          try {
            pf.turnToPage(restorePageIdx);
          } catch {
            // ignore
          }
        }, 90);
      }
    };

    initBook(Math.max(0, currentPageRef.current - 1));

    let resizeTimer: ReturnType<typeof setTimeout>;
    const handleResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const savedPage = flipRef.current ? flipRef.current.getCurrentPageIndex() : 0;
        initBook(savedPage);
      }, 260);
    };

    window.addEventListener('resize', handleResize);
    return () => {
      clearTimeout(resizeTimer);
      window.removeEventListener('resize', handleResize);
      if (flipRef.current) {
        try {
          flipRef.current.destroy();
        } catch {
          // ignore
        }
        flipRef.current = null;
      }
    };
  }, [singlePageMode, zenMode]);

  const flipPrev = useCallback(() => {
    flipRef.current?.flipPrev();
  }, []);

  const flipNext = useCallback(() => {
    flipRef.current?.flipNext();
  }, []);

  // Deterministic mobile swipe & tap handler (fixes StPageFlip portrait left-half accidental prev flip)
  const handleTouchStart = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (!isMobileRef.current || zoom > 1 || e.touches.length !== 1) {
        touchStartRef.current = null;
        return;
      }
      const t = e.touches[0];
      touchStartRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
    },
    [zoom]
  );

  const handleTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (!isMobileRef.current || zoom > 1 || !touchStartRef.current || e.changedTouches.length !== 1) {
        touchStartRef.current = null;
        return;
      }
      const start = touchStartRef.current;
      touchStartRef.current = null;
      const t = e.changedTouches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      const elapsed = Date.now() - start.time;

      // Horizontal swipe: left -> next, right -> prev
      if (Math.abs(dx) >= 32 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        if (dx < 0) flipNext();
        else flipPrev();
        return;
      }

      // Clean quick tap on book stage: left 32% -> prev, right 68% -> next
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12 && elapsed < 350) {
        const targetEl = e.target as HTMLElement | null;
        if (targetEl?.closest('button, a, input')) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const relX = (t.clientX - rect.left) / Math.max(1, rect.width);
        if (relX < 0.32) flipPrev();
        else flipNext();
      }
    },
    [zoom, flipNext, flipPrev]
  );

  const jumpToPage = useCallback((pageOneBased: number) => {
    const targetIdx = Math.max(0, Math.min(TOTAL_PAGES - 1, pageOneBased - 1));
    flipRef.current?.turnToPage(targetIdx);
    setCurrentPage(targetIdx + 1);
    setIsTocOpen(false);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') flipNext();
      else if (e.key === 'ArrowLeft') flipPrev();
      else if (e.key === 'Escape') {
        setIsTocOpen(false);
        setZenMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flipNext, flipPrev]);

  useEffect(() => {
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (!active) setZenMode(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    const nextZen = !zenMode && !isFullscreen;
    if (nextZen) {
      setZenMode(true);
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {
          // iOS Safari fallback: zenMode alone hides top/bottom chrome for true fullscreen reading
        });
      }
    } else {
      setZenMode(false);
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    }
  };

  const activeChapter = useMemo(() => {
    return (
      CHAPTERS.find((c) => currentPage >= c.startPage && currentPage <= c.endPage) ?? null
    );
  }, [currentPage]);

  const pageLabel = (() => {
    if (currentPage === 1) return `Sampul • 1 / ${TOTAL_PAGES}`;
    if (currentPage === TOTAL_PAGES) return `Penutup • ${TOTAL_PAGES} / ${TOTAL_PAGES}`;
    if (!isPortrait && currentPage % 2 === 0 && currentPage < TOTAL_PAGES) {
      return `Hal. ${currentPage}–${currentPage + 1} / ${TOTAL_PAGES}`;
    }
    return `Hal. ${currentPage} / ${TOTAL_PAGES}`;
  })();

  return (
    <div className="fixed inset-0 flex flex-col bg-[#0f0c0a] text-[#f3ecdc] select-none overflow-hidden">
      {/* Subtle warm editorial reading spotlight */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(185, 28, 28, 0.13) 0%, rgba(24, 24, 34, 0.52) 48%, rgba(12, 10, 9, 0.98) 100%)',
        }}
      />

      {/* TOP BAR (Hidden in Fullscreen/Zen reading mode) */}
      {!zenMode && (
        <header className="relative z-20 h-13 px-2.5 sm:px-5 flex items-center justify-between gap-2 border-b border-white/10 bg-[#0f0c0a]/90 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#B91C1C] text-white flex items-center justify-center shrink-0 shadow-md">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="hidden sm:block min-w-0">
              <h1 className="text-sm font-extrabold tracking-tight text-white truncate">
                Modul Pembelajaran J-TRAIN (JLPT N5–N4)
              </h1>
              <p className="text-[11px] text-[#c7bdb1] truncate">
                {activeChapter
                  ? `${activeChapter.tag}: ${activeChapter.title}`
                  : 'MAN 1 Pasuruan • Buku Modul Digital Interaktif'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Zoom Controls */}
            <div className="flex items-center rounded-lg bg-white/10 p-0.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
                disabled={zoom <= 1}
                className="w-7 h-7 rounded-md hover:bg-white/15 disabled:opacity-35 text-white flex items-center justify-center transition-colors"
                aria-label="Perkecil halaman"
                title="Perkecil (Zoom Out)"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="px-1.5 h-7 text-[11px] font-bold text-[#fde68a] hover:bg-white/10 rounded-md min-w-[40px] text-center"
                title="Reset ukuran ke 100%"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2, Number((z + 0.25).toFixed(2))))}
                disabled={zoom >= 2}
                className="w-7 h-7 rounded-md hover:bg-white/15 disabled:opacity-35 text-white flex items-center justify-center transition-colors"
                aria-label="Perbesar halaman"
                title="Perbesar (Zoom In)"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 1-Page / 2-Page Toggle (Desktop) */}
            <button
              type="button"
              onClick={() => setSinglePageMode((m) => !m)}
              className={`hidden md:flex px-2.5 py-1.5 rounded-lg text-xs font-bold items-center gap-1.5 transition-colors ${
                singlePageMode
                  ? 'bg-[#B91C1C] text-white'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
              title={
                singlePageMode
                  ? 'Beralih ke tampilan 2 halaman terbuka'
                  : 'Perbesar dengan tampilan 1 halaman penuh'
              }
            >
              {singlePageMode ? (
                <>
                  <Columns2 className="w-3.5 h-3.5" />
                  <span>2 Hal</span>
                </>
              ) : (
                <>
                  <FileText className="w-3.5 h-3.5" />
                  <span>1 Hal</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsTocOpen(true)}
              className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
              title="Buka Daftar Isi"
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Daftar Isi</span>
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className={`hidden sm:flex w-8 h-8 rounded-lg items-center justify-center transition-colors ${
                soundEnabled
                  ? 'bg-white/12 hover:bg-white/20 text-[#fde68a]'
                  : 'bg-white/5 hover:bg-white/15 text-white/50'
              }`}
              aria-label="Suara balik halaman"
              title={soundEnabled ? 'Matikan suara halaman' : 'Aktifkan suara halaman'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {/* Download PDF — Always visible on Mobile & Desktop */}
            <a
              href="/docs/Modul_Pembelajaran_Lengkap_J-TRAIN_N5_N4.pdf"
              download="Modul_Pembelajaran_Lengkap_J-TRAIN_N5_N4.pdf"
              className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
              aria-label="Unduh PDF Modul"
              title="Unduh PDF Modul Lengkap (56 Halaman)"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Unduh PDF</span>
            </a>

            {/* Fullscreen / Zen Mode — Always visible on Mobile & Desktop */}
            <button
              type="button"
              onClick={toggleFullscreen}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
              aria-label="Layar penuh"
              title={isFullscreen || zenMode ? 'Keluar layar penuh' : 'Mode Layar Penuh'}
            >
              {isFullscreen || zenMode ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>

            <Link
              href={activeChapter ? activeChapter.practiceHref : '/siswa'}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold shadow-sm transition-colors"
            >
              <span>{activeChapter ? activeChapter.practiceLabel : 'Portal J-TRAIN'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </header>
      )}

      {/* Floating Exit Fullscreen Pill (Visible in Fullscreen/Zen Mode on Mobile & Desktop) */}
      {zenMode && (
        <div className="fixed top-3 right-3 z-40 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => (z >= 1.5 ? 1 : Number((z + 0.25).toFixed(2))))}
            className="h-9 px-2.5 rounded-full bg-black/70 hover:bg-black/85 text-[#fde68a] border border-white/15 backdrop-blur-md text-xs font-bold flex items-center gap-1 shadow-lg"
            title="Perbesar / Reset Zoom"
          >
            <ZoomIn className="w-3.5 h-3.5" />
            <span>{Math.round(zoom * 100)}%</span>
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="h-9 px-3 rounded-full bg-[#B91C1C]/90 hover:bg-[#991B1B] text-white border border-white/15 backdrop-blur-md text-xs font-bold flex items-center gap-1.5 shadow-lg"
            aria-label="Keluar layar penuh"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      )}

      {/* MAIN 3D FLIPBOOK STAGE */}
      <main
        ref={stageRef}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`relative z-10 flex-1 flex justify-center px-2 py-2 ${
          zoom > 1 ? 'overflow-auto items-start' : 'overflow-hidden items-center'
        }`}
      >
        {/* Left Edge Arrow */}
        <button
          type="button"
          onClick={flipPrev}
          disabled={currentPage <= 1}
          aria-label="Halaman sebelumnya"
          className="hidden sm:flex fixed left-3 lg:left-6 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full bg-white/10 hover:bg-[#B91C1C] disabled:opacity-25 disabled:hover:bg-white/10 text-white items-center justify-center backdrop-blur-md border border-white/15 transition-all shadow-lg"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        {/* Book Mount Container */}
        <div
          ref={bookContainerRef}
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: zoom > 1 ? 'top center' : 'center center',
            transition: 'transform 180ms ease-out',
            paddingBottom: zoom > 1 ? `${Math.round((zoom - 1) * 520)}px` : undefined,
          }}
          className={`flex items-center justify-center transition-opacity duration-300 ${
            isReady ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Right Edge Arrow */}
        <button
          type="button"
          onClick={flipNext}
          disabled={currentPage >= TOTAL_PAGES}
          aria-label="Halaman berikutnya"
          className="hidden sm:flex fixed right-3 lg:right-6 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full bg-white/10 hover:bg-[#B91C1C] disabled:opacity-25 disabled:hover:bg-white/10 text-white items-center justify-center backdrop-blur-md border border-white/15 transition-all shadow-lg"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </main>

      {/* BOTTOM SCRUBBER & PAGE NAVIGATION BAR (Hidden in Fullscreen/Zen Mode) */}
      {!zenMode && (
      <footer className="relative z-20 h-13 px-3 sm:px-6 flex items-center justify-center gap-2 sm:gap-3 border-t border-white/10 bg-[#0f0c0a]/95 backdrop-blur-md">
        <button
          type="button"
          onClick={() => jumpToPage(1)}
          disabled={currentPage <= 1}
          aria-label="Halaman pertama"
          className="hidden sm:flex w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 text-white items-center justify-center"
        >
          <ChevronsLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={flipPrev}
          disabled={currentPage <= 1}
          aria-label="Sebelumnya"
          className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 text-white flex items-center justify-center"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 flex-1 max-w-md px-1">
          <input
            type="range"
            min={1}
            max={TOTAL_PAGES}
            value={currentPage}
            onChange={(e) => jumpToPage(Number(e.target.value))}
            aria-label="Pilih halaman modul"
            className="w-full accent-[#DC2626] cursor-pointer"
          />
          <span className="text-[11px] sm:text-xs font-bold text-[#f3ecdc] whitespace-nowrap min-w-[106px] text-right">
            {pageLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={flipNext}
          disabled={currentPage >= TOTAL_PAGES}
          aria-label="Berikutnya"
          className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 text-white flex items-center justify-center"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => jumpToPage(TOTAL_PAGES)}
          disabled={currentPage >= TOTAL_PAGES}
          aria-label="Halaman terakhir"
          className="hidden sm:flex w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 text-white items-center justify-center"
        >
          <ChevronsRight className="w-4 h-4" />
        </button>
      </footer>
      )}

      {/* SLIDE-OUT TABLE OF CONTENTS DRAWER */}
      {isTocOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex justify-end"
          onClick={() => setIsTocOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-[#161210] border-l border-white/10 h-full flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-white">Daftar Isi Modul</h2>
                <p className="text-[11px] text-[#c7bdb1]">Klik bab untuk melompat ke halaman</p>
              </div>
              <button
                type="button"
                onClick={() => setIsTocOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {TOC_ITEMS.map((item) => {
                const isActive = currentPage === item.page;
                return (
                  <button
                    key={item.page}
                    type="button"
                    onClick={() => jumpToPage(item.page)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-xs transition-colors ${
                      isActive
                        ? 'bg-[#B91C1C] text-white font-bold'
                        : 'bg-white/5 hover:bg-white/12 text-[#f3ecdc]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 ${
                          isActive ? 'bg-white/20 text-white' : 'bg-[#B91C1C]/30 text-[#fca5a5]'
                        }`}
                      >
                        {item.tag}
                      </span>
                      <span className="truncate">{item.title}</span>
                    </div>
                    <span className="text-[10px] opacity-75 shrink-0">Hal. {item.page}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ModulFlipbookPage() {
  return (
    <Suspense
      fallback={
        <div className="fixed inset-0 bg-[#0f0c0a] flex items-center justify-center text-[#f3ecdc] text-sm font-bold">
          Memuat Modul Pembelajaran J-TRAIN...
        </div>
      }
    >
      <ModulFlipbookInner />
    </Suspense>
  );
}
