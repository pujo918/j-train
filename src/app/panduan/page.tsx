'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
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

const TOTAL_PAGES = 22;

const PAGE_IMAGES = Array.from({ length: TOTAL_PAGES }, (_, i) => {
  const num = String(i + 1).padStart(2, '0');
  return `/panduan-pages/page-${num}.jpg?v=3`;
});

const TOC_CHAPTERS = [
  { page: 1, tag: 'Sampul', title: 'Sampul Depan — Buku Panduan J-TRAIN' },
  { page: 2, tag: 'Daftar Isi', title: 'Daftar Isi Panduan Lengkap' },
  { page: 3, tag: 'BAB 1', title: 'Daftar Akun Baru (Siswa NISN & Sensei)' },
  { page: 4, tag: 'BAB 1', title: 'Cara Masuk (Login) Tervalidasi' },
  { page: 5, tag: 'BAB 2', title: 'Beranda Siswa, Countdown & 6 Cabang' },
  { page: 6, tag: 'BAB 2', title: 'Mode Malam (Yozakura) & Mading Madrasah' },
  { page: 7, tag: 'BAB 3', title: 'Cabang 1 — Shodou (Kanvas Hanshi)' },
  { page: 8, tag: 'BAB 3', title: 'Cabang 2 — Kanji Kompetisi' },
  { page: 9, tag: 'BAB 3', title: 'Cabang 3 — Kikikakitori (Menyimak)' },
  { page: 10, tag: 'BAB 3', title: 'Cabang 4A — Studio Seiyu Naskah' },
  { page: 11, tag: 'BAB 3', title: 'Cabang 4B — Mimic Seiyu Party (77 Klip)' },
  { page: 12, tag: 'BAB 3', title: 'Cabang 5 — Rodoku (Membaca Nyaring)' },
  { page: 13, tag: 'BAB 3', title: 'Cabang 6A — Cerdas Cermat Budaya' },
  { page: 14, tag: 'BAB 3', title: 'Cabang 6B — Arena Duel Cerdas Cermat' },
  { page: 15, tag: 'BAB 4', title: 'Histori & Grafik Progres Siswa' },
  { page: 16, tag: 'BAB 4', title: 'Profil Siswa & Respon Live Sensei' },
  { page: 17, tag: 'BAB 5', title: 'Dashboard Sensei & Floating Left Dock' },
  { page: 18, tag: 'BAB 5', title: 'Inbox Penilaian Karya & Kirim Respon' },
  { page: 19, tag: 'BAB 6', title: 'Matriks Siswa & Drawer Detail Personal' },
  { page: 20, tag: 'BAB 6', title: 'Kelola Paket Materi & Bank Soal' },
  { page: 21, tag: 'BAB 6', title: 'Tambah Soal, Import CSV & Profil Sensei' },
  { page: 22, tag: 'QR Code', title: 'Sampul Belakang — QR Buku Digital' },
];

// Soft synthesized paper-rustle sound (zero external audio files needed)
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

export default function PanduanFlipbookPage() {
  const stageRef = useRef<HTMLDivElement>(null);
  const bookContainerRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<PageFlip | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const isMobileRef = useRef(false);

  const [currentPage, setCurrentPage] = useState(1); // 1-based
  const [isPortrait, setIsPortrait] = useState(false);
  const [singlePageMode, setSinglePageMode] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isTocOpen, setIsTocOpen] = useState(false);
  const [isReady, setIsReady] = useState(false);

  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const currentPageRef = useRef(currentPage);
  currentPageRef.current = currentPage;

  // Initialize & responsively size StPageFlip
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

      // A4 aspect ratio: 794 / 1123 = 0.707
      const ratio = 794 / 1123;
      const padX = mobile ? 14 : useSingle ? 80 : 72;
      const padY = 14;
      const availW = Math.max(260, stageW - padX);
      const availH = Math.max(360, stageH - padY);

      let pageH = availH;
      let pageW = Math.round(pageH * ratio);

      if (useSingle) {
        if (pageW > availW) {
          pageW = availW;
          pageH = Math.round(pageW / ratio);
        }
      } else {
        // 2-page spread width = 2 * pageW
        if (pageW * 2 > availW) {
          pageW = Math.floor(availW / 2);
          pageH = Math.round(pageW / ratio);
        }
      }

      const bookEl = document.createElement('div');
      bookEl.className = 'jtrain-flipbook';

      PAGE_IMAGES.forEach((src, idx) => {
        const pageDiv = document.createElement('div');
        pageDiv.className = 'jtrain-page';
        pageDiv.setAttribute('data-density', idx === 0 || idx === TOTAL_PAGES - 1 ? 'hard' : 'soft');
        pageDiv.style.background = '#FFFFFF';
        pageDiv.style.overflow = 'hidden';

        const img = document.createElement('img');
        img.src = src;
        img.alt = `Halaman ${idx + 1} Buku Panduan J-TRAIN`;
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
        flippingTime: 650,
        usePortrait: useSingle,
        startZIndex: 0,
        autoSize: false,
        maxShadowOpacity: 0.48,
        showCover: true,
        mobileScrollSupport: true,
        useMouseEvents: !mobile,
      });

      pf.loadFromHTML(bookEl.querySelectorAll('.jtrain-page'));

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
        }, 80);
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
  }, [singlePageMode]);

  const flipPrev = useCallback(() => {
    flipRef.current?.flipPrev();
  }, []);

  const flipNext = useCallback(() => {
    flipRef.current?.flipNext();
  }, []);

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

      if (Math.abs(dx) >= 32 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        if (dx < 0) flipNext();
        else flipPrev();
        return;
      }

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

  // Keyboard arrow navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') flipNext();
      else if (e.key === 'ArrowLeft') flipPrev();
      else if (e.key === 'Escape') setIsTocOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flipNext, flipPrev]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const pageLabel = (() => {
    if (currentPage === 1) return 'Sampul Depan • 1 / 22';
    if (currentPage === TOTAL_PAGES) return `Sampul Belakang • ${TOTAL_PAGES} / ${TOTAL_PAGES}`;
    if (!isPortrait && currentPage % 2 === 0 && currentPage < TOTAL_PAGES) {
      return `Hal. ${currentPage}–${currentPage + 1} / ${TOTAL_PAGES}`;
    }
    return `Hal. ${currentPage} / ${TOTAL_PAGES}`;
  })();

  return (
    <div className="fixed inset-0 flex flex-col bg-[#0d0a09] text-[#f3ecdc] select-none overflow-hidden">
      {/* Subtle warm reading spotlight backdrop */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(185, 28, 28, 0.14) 0%, rgba(28, 20, 18, 0.55) 45%, rgba(11, 9, 8, 0.98) 100%)',
        }}
      />

      {/* TOP BAR */}
      <header className="relative z-20 h-14 px-3 sm:px-6 flex items-center justify-between border-b border-white/10 bg-[#0d0a09]/85 backdrop-blur-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#B91C1C] text-white flex items-center justify-center shrink-0 shadow-md">
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xs sm:text-sm font-extrabold tracking-tight text-white truncate">
              Buku Panduan Lengkap J-TRAIN
            </h1>
            <p className="text-[10px] sm:text-[11px] text-[#c7bdb1] truncate">
              MAN 1 Pasuruan • Versi Buku Digital Interaktif (Flipbook 3D)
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
              className="px-1.5 h-7 text-[11px] font-bold text-[#fde68a] hover:bg-white/10 rounded-md min-w-[44px] text-center"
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

          {/* 1-Page / 2-Page Spread Toggle (Desktop) */}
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
                <span>1 Hal (Besar)</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsTocOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
            title="Buka Daftar Isi"
          >
            <List className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Daftar Isi</span>
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
              soundEnabled
                ? 'bg-white/12 hover:bg-white/20 text-[#fde68a]'
                : 'bg-white/5 hover:bg-white/15 text-white/50'
            }`}
            aria-label="Suara balik halaman"
            title={soundEnabled ? 'Matikan suara halaman' : 'Aktifkan suara halaman'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <a
            href="/docs/Buku_Panduan_Lengkap_J-TRAIN_MAN1_Pasuruan.pdf"
            download="Buku_Panduan_Lengkap_J-TRAIN_MAN1_Pasuruan.pdf"
            className="w-8 h-8 sm:w-auto sm:px-2.5 sm:py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            title="Unduh Versi PDF"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Unduh PDF</span>
          </a>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
            aria-label="Layar penuh"
            title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <Link
            href="/login"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold shadow-sm transition-colors"
          >
            <span>Buka J-TRAIN</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </header>

      {/* MAIN 3D FLIPBOOK STAGE */}
      <main
        ref={stageRef}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`relative z-10 flex-1 flex justify-center px-2 py-2 ${
          zoom > 1 ? 'overflow-auto items-start' : 'overflow-hidden items-center'
        }`}
      >
        {/* Left Edge Button */}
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

        {/* Right Edge Button */}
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

      {/* BOTTOM SCRUBBER & PAGE NAVIGATION BAR */}
      <footer className="relative z-20 h-14 px-3 sm:px-6 flex items-center justify-center gap-2 sm:gap-3 border-t border-white/10 bg-[#0d0a09]/90 backdrop-blur-md">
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

        <div className="flex items-center gap-3 flex-1 max-w-md px-2">
          <input
            type="range"
            min={1}
            max={TOTAL_PAGES}
            value={currentPage}
            onChange={(e) => jumpToPage(Number(e.target.value))}
            aria-label="Pilih halaman"
            className="w-full accent-[#DC2626] cursor-pointer"
          />
          <span className="text-[11px] sm:text-xs font-bold text-[#f3ecdc] whitespace-nowrap min-w-[110px] text-right">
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
                <h2 className="text-sm font-extrabold text-white">Daftar Isi Cepat</h2>
                <p className="text-[11px] text-[#c7bdb1]">Klik bab untuk langsung melompat ke halaman</p>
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
              {TOC_CHAPTERS.map((item) => {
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
