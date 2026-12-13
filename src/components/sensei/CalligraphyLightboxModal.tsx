'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, CheckCircle, Check, ExternalLink } from 'lucide-react';
import { HanshiPreview } from './HanshiPreview';

interface CalligraphyLightboxModalProps {
  isOpen: boolean;
  onClose: () => void;
  kanji: string;
  studentName: string;
  title?: string;
  imageUrl?: string;
  checklistSummary?: string;
  onVerify?: () => void;
  isVerified?: boolean;
}

export const CalligraphyLightboxModal: React.FC<CalligraphyLightboxModalProps> = ({
  isOpen,
  onClose,
  kanji = '道',
  studentName = 'Siswa',
  title,
  imageUrl,
  checklistSummary,
  onVerify,
  isVerified = false,
}) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!isOpen || !mounted) return null;

  const modalContent = (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-sumi/65 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Modal Dialog */}
      <div className="relative bg-white rounded-3xl border border-sumi-border shadow-2xl max-w-3xl w-full p-5 sm:p-6 z-[101] overflow-hidden space-y-4 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-sumi-border">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-crimson bg-crimson-tint px-2 py-0.5 rounded-full">
              Pemeriksaan Foto Karya Hanshi Siswa
            </span>
            <h3 className="text-base sm:text-lg font-black text-sumi mt-1">
              {title || `Kaligrafi Mandiri: Karakter 『${kanji}』`} — {studentName}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-sumi-muted hover:text-sumi hover:bg-[#FAF7F2] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content: Real Uploaded Photo (or Hanshi fallback) + Checklist Info */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
          {/* Photo Left (Col 7 when real photo exists, else Col 5) */}
          <div className="sm:col-span-7 flex flex-col items-center gap-2">
            {imageUrl ? (
              <>
                <div className="w-full rounded-2xl overflow-hidden border border-sumi-border bg-[#FAF7F2] shadow-md flex items-center justify-center min-h-[260px] max-h-[460px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageUrl}
                    alt={`Foto Karya Shodou ${kanji} oleh ${studentName}`}
                    className="w-full h-full max-h-[450px] object-contain"
                  />
                </div>
                <a
                  href={imageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-bold text-crimson hover:underline inline-flex items-center gap-1"
                >
                  <span>Buka Foto Ukuran Penuh di Tab Baru</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </>
            ) : (
              <div className="w-48 h-64 sm:w-52 sm:h-72 flex flex-col items-center gap-2">
                <HanshiPreview
                  kanji={kanji}
                  className="w-full h-full shadow-lg"
                  showGrid={true}
                />
                <span className="text-[11px] text-sumi-muted text-center">
                  Siswa belum melampirkan foto fisik pada sesi ini.
                </span>
              </div>
            )}
          </div>

          {/* Evaluation Right (Col 5) */}
          <div className="sm:col-span-5 space-y-3.5 text-xs">
            <div className="bg-[#FAF7F2] p-3.5 rounded-2xl border border-sumi-border space-y-2.5">
              <span className="text-[10px] font-bold text-sumi-muted uppercase block">
                Ringkasan Evaluasi Mandiri Siswa
              </span>

              <div className="bg-white p-3 rounded-xl border border-sumi-border/60 text-sumi font-semibold leading-relaxed">
                {checklistSummary || 'Karya dikirim siswa untuk dinilai Sensei.'}
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="flex items-center gap-1.5 text-[11px] text-sumi-charcoal">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Periksa ketegasan <b>Tome (止)</b>, <b>Hane (跳)</b>, dan <b>Harai (払)</b>.</span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-sumi-charcoal">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Cek keseimbangan ruang putih (<i>Yohaku</i>) dan posisi nama (<i>Rakkan</i>).</span>
                </div>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 rounded-xl border border-sumi-border text-sumi-charcoal font-bold text-xs hover:bg-[#FAF7F2] transition-colors"
              >
                Tutup
              </button>

              <button
                type="button"
                onClick={() => {
                  if (onVerify) onVerify();
                  onClose();
                }}
                className="px-4 py-2 rounded-xl bg-crimson hover:bg-crimson-dark text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all active:scale-98"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isVerified ? 'Sudah Terverifikasi' : 'Verifikasi Karya Ini'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
