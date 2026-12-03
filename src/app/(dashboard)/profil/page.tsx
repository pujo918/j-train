'use client';

import React, { useState, useRef, useMemo } from 'react';
import Link from 'next/link';
import { useAppStore } from '@/lib/data/store';
import { CompetitionCategory } from '@/types';
import {
  ArrowLeft,
  Camera,
  Trash2,
  Save,
  CheckCircle2,
  MessageSquare,
  CheckCheck,
  AlertCircle,
  Sparkles,
  ShieldCheck,
  Inbox,
  Users,
  Layers,
} from 'lucide-react';

const CATEGORY_OPTIONS: { value: CompetitionCategory; label: string }[] = [
  { value: 'kanji', label: 'Kanji' },
  { value: 'cerdas_cermat', label: 'Cerdas Cermat' },
  { value: 'kikikakitori', label: 'Kikikakitori' },
  { value: 'rodoku', label: 'Rodoku' },
  { value: 'seiyu', label: 'Seiyu' },
  { value: 'shodou', label: 'Shodou' },
];

export default function ProfilPage() {
  const {
    currentUser,
    updateCurrentUserProfile,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    profiles,
    submissions,
    practiceSets,
  } = useAppStore();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState(currentUser.full_name);
  const [bio, setBio] = useState(currentUser.bio || '');
  const [kelas, setKelas] = useState(currentUser.kelas || '');
  const [focusCategory, setFocusCategory] = useState<CompetitionCategory>(
    currentUser.focus_category || 'kanji'
  );
  const [targetJlpt, setTargetJlpt] = useState<'N5' | 'N4' | 'N3'>(
    currentUser.target_jlpt || 'N4'
  );
  const [avatarImage, setAvatarImage] = useState<string | undefined>(
    currentUser.avatar_image
  );
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread' | 'verified' | 'revision'>('all');

  const isSensei = currentUser.role === 'sensei';

  const myNotifications = useMemo(() => {
    const mine = notifications.filter((n) => n.student_id === currentUser.id);
    if (notifFilter === 'unread') return mine.filter((n) => !n.is_read);
    if (notifFilter === 'verified') return mine.filter((n) => n.status === 'verified');
    if (notifFilter === 'revision')
      return mine.filter((n) => n.status === 'revision' || n.status === 'note');
    return mine;
  }, [notifications, currentUser.id, notifFilter]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => n.student_id === currentUser.id && !n.is_read).length,
    [notifications, currentUser.id]
  );

  const showToast = (msg: string) => {
    setSavedToast(msg);
    setTimeout(() => setSavedToast(null), 3000);
  };

  // Compress uploaded photo to 256x256 JPEG data URL (lightweight & Supabase Storage ready)
  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Pilih file gambar (JPG, PNG, atau WebP).');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Center crop square
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        const compressed = canvas.toDataURL('image/jpeg', 0.82);
        setAvatarImage(compressed);
        updateCurrentUserProfile({ avatar_image: compressed });
        showToast('Foto profil berhasil diperbarui!');
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = () => {
    setAvatarImage(undefined);
    updateCurrentUserProfile({ avatar_image: undefined });
    showToast('Foto profil dihapus.');
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    updateCurrentUserProfile({
      full_name: fullName.trim(),
      bio: bio.trim(),
      kelas: isSensei ? undefined : kelas.trim(),
      focus_category: isSensei ? undefined : focusCategory,
      target_jlpt: isSensei ? undefined : targetJlpt,
      avatar_image: avatarImage,
    });
    showToast('Perubahan profil berhasil disimpan!');
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-12">
      {/* Toast Feedback */}
      {savedToast && (
        <div className="fixed top-5 right-5 z-50 bg-sumi text-white px-4 py-2.5 rounded-2xl shadow-xl border border-sumi-border flex items-center gap-2 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{savedToast}</span>
        </div>
      )}

      {/* Top Back Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={isSensei ? '/sensei' : '/siswa'}
            className="p-2.5 rounded-xl border border-sumi-border bg-white hover:bg-sumi-light text-sumi transition-colors"
            aria-label="Kembali ke Dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-sumi tracking-tight bg-legible-text">
              {isSensei ? 'Profil Sensei Pembina' : 'Profil Saya & Respon Sensei'}
            </h1>
            <p className="text-xs sm:text-sm text-sumi-charcoal bg-legible-text">
              {isSensei
                ? 'Kelola identitas pembina, foto profil, dan bio akun Anda.'
                : 'Ubah biodata & foto profil, serta pantau umpan balik langsung dari Sensei Pembina.'}
            </p>
          </div>
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: PROFILE EDITOR */}
        <div className="lg:col-span-5 bg-white rounded-3xl border border-sumi-border/80 shadow-2xs p-5 sm:p-6 space-y-5">
          {/* Avatar Upload Header */}
          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="w-20 h-20 rounded-full bg-crimson text-white font-black text-2xl flex items-center justify-center shadow-md overflow-hidden border-2 border-white">
                {avatarImage ? (
                  <img
                    src={avatarImage}
                    alt={fullName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  fullName.charAt(0).toUpperCase() || 'U'
                )}
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Unggah Foto Profil"
                className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-sumi hover:bg-crimson text-white flex items-center justify-center shadow-md border-2 border-white transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarUpload}
                className="hidden"
              />
            </div>

            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-crimson-subtle text-crimson text-[10px] font-bold uppercase tracking-wider">
                <ShieldCheck className="w-3 h-3" />
                {isSensei ? 'Sensei Terverifikasi' : 'Kontingen MAN 1 Pasuruan'}
              </span>
              <h2 className="text-base font-extrabold text-sumi truncate mt-1">
                {currentUser.full_name}
              </h2>
              <p className="text-xs text-sumi-muted truncate">
                {isSensei
                  ? currentUser.email || `NIP: ${currentUser.nisn}`
                  : `NISN: ${currentUser.nisn}`}
              </p>
              <div className="flex items-center gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[11px] font-bold text-crimson hover:underline"
                >
                  Ganti Foto
                </button>
                {avatarImage && (
                  <>
                    <span className="text-sumi-muted">•</span>
                    <button
                      type="button"
                      onClick={handleRemoveAvatar}
                      className="text-[11px] font-semibold text-sumi-muted hover:text-crimson inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Profile Form */}
          <form onSubmit={handleSaveProfile} className="space-y-3.5 pt-2 border-t border-sumi-border/60">
            <div>
              <label className="block text-[11px] font-bold text-sumi-charcoal uppercase tracking-wider mb-1">
                Nama Lengkap
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-sumi-border bg-[#FAF7F2] text-xs sm:text-sm font-medium text-sumi focus:outline-none focus:border-crimson"
              />
            </div>

            {!isSensei && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-sumi-charcoal uppercase tracking-wider mb-1">
                    Kelas
                  </label>
                  <input
                    type="text"
                    value={kelas}
                    onChange={(e) => setKelas(e.target.value)}
                    placeholder="Contoh: XI IPA 1"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-sumi-border bg-[#FAF7F2] text-xs font-medium text-sumi focus:outline-none focus:border-crimson"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-sumi-charcoal uppercase tracking-wider mb-1">
                    Target JLPT
                  </label>
                  <select
                    value={targetJlpt}
                    onChange={(e) => setTargetJlpt(e.target.value as 'N5' | 'N4' | 'N3')}
                    className="w-full px-3 py-2.5 rounded-xl border border-sumi-border bg-[#FAF7F2] text-xs font-semibold text-sumi focus:outline-none focus:border-crimson"
                  >
                    <option value="N5">JLPT N5 (Dasar)</option>
                    <option value="N4">JLPT N4 (Menengah)</option>
                    <option value="N3">JLPT N3 (Mahir)</option>
                  </select>
                </div>
              </div>
            )}

            {!isSensei && (
              <div>
                <label className="block text-[11px] font-bold text-sumi-charcoal uppercase tracking-wider mb-1">
                  Cabang Lomba Fokus
                </label>
                <select
                  value={focusCategory}
                  onChange={(e) => setFocusCategory(e.target.value as CompetitionCategory)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-sumi-border bg-[#FAF7F2] text-xs font-semibold text-sumi focus:outline-none focus:border-crimson"
                >
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-sumi-charcoal uppercase tracking-wider mb-1">
                Bio / Catatan Singkat
              </label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tulis target latihan atau moto belajar Bahasa Jepangmu..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-sumi-border bg-[#FAF7F2] text-xs text-sumi focus:outline-none focus:border-crimson resize-none"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-crimson hover:bg-crimson-dark text-white rounded-xl text-xs font-bold shadow-sm flex items-center justify-center gap-2 transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>Simpan Perubahan Profil</span>
            </button>
          </form>
        </div>

        {/* RIGHT COLUMN: LIVE SENSEI RESPONSES (SISWA) OR SUMMARY (SENSEI) */}
        <div className="lg:col-span-7 bg-white rounded-3xl border border-sumi-border/80 shadow-2xs p-5 sm:p-6 space-y-4">
          {!isSensei ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-extrabold text-sumi">
                      Respon &amp; Catatan Sensei
                    </h2>
                    {unreadCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-crimson text-white text-[10px] font-black">
                        {unreadCount} Baru
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-sumi-muted mt-0.5">
                    Umpan balik langsung dari Sensei atas karya Rodoku, Seiyu, Shodou, dan catatan pembinaanmu.
                  </p>
                </div>

                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => markAllNotificationsRead(currentUser.id)}
                    className="self-start sm:self-auto px-3 py-1.5 rounded-xl bg-[#FAF7F2] hover:bg-crimson-subtle/50 border border-sumi-border text-[11px] font-bold text-sumi-charcoal hover:text-crimson flex items-center gap-1.5 transition-colors"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Tandai Semua Dibaca</span>
                  </button>
                )}
              </div>

              {/* Filter Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'unread', label: `Belum Dibaca (${unreadCount})` },
                    { id: 'verified', label: 'Disetujui' },
                    { id: 'revision', label: 'Revisi & Catatan' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setNotifFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors ${
                      notifFilter === tab.id
                        ? 'bg-crimson text-white'
                        : 'bg-[#FAF7F2] text-sumi-charcoal hover:bg-sumi-light border border-sumi-border/60'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Notifications List */}
              {myNotifications.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[#FAF7F2] border border-dashed border-sumi-border text-center space-y-2">
                  <div className="w-10 h-10 rounded-full bg-crimson-subtle text-crimson flex items-center justify-center mx-auto">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-bold text-sumi">
                    Belum ada respon Sensei pada filter ini
                  </p>
                  <p className="text-[11px] text-sumi-muted max-w-sm mx-auto">
                    Saat kamu mengirim rekaman Rodoku/Seiyu atau lembar Shodou dan Sensei memeriksanya, umpan balik langsung muncul di sini.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                  {myNotifications.map((notif) => (
                    <div
                      key={notif.id}
                      className={`p-4 rounded-2xl border transition-all space-y-2 ${
                        !notif.is_read
                          ? 'bg-crimson-subtle/30 border-crimson/35 shadow-2xs'
                          : 'bg-[#FAF7F2] border-sumi-border/70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              notif.status === 'verified'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : notif.status === 'revision'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-blue-50 text-blue-800 border-blue-200'
                            }`}
                          >
                            {notif.status === 'verified' ? (
                              <>
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Disetujui / Bagus</span>
                              </>
                            ) : notif.status === 'revision' ? (
                              <>
                                <AlertCircle className="w-3 h-3" />
                                <span>Perlu Revisi</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3 h-3" />
                                <span>Catatan Pembinaan</span>
                              </>
                            )}
                          </span>

                          <span className="px-2 py-0.5 rounded-full bg-white border border-sumi-border text-[10px] font-bold text-sumi-charcoal">
                            {notif.category_label}
                          </span>
                        </div>

                        <span className="text-[10px] text-sumi-muted whitespace-nowrap">
                          {new Date(notif.created_at).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      <div>
                        <p className="text-xs font-extrabold text-sumi">
                          {notif.submission_title}
                        </p>
                        <p className="text-xs text-sumi-charcoal mt-1 leading-relaxed">
                          &ldquo;{notif.message}&rdquo;
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] font-semibold text-sumi-muted">
                          Dari: {notif.sensei_name}
                        </span>
                        {!notif.is_read && (
                          <button
                            type="button"
                            onClick={() => markNotificationRead(notif.id)}
                            className="text-[11px] font-bold text-crimson hover:underline"
                          >
                            Tandai Sudah Dibaca
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-extrabold text-sumi">
                  Ringkasan Ruang Kerja Sensei
                </h2>
                <p className="text-xs text-sumi-muted mt-0.5">
                  Status kontingen MAN 1 Pasuruan secara langsung dari sistem.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-sumi-border/70">
                  <div className="flex items-center justify-between text-xs font-bold text-sumi-charcoal">
                    <span>Siswa Terdaftar</span>
                    <Users className="w-4 h-4 text-crimson" />
                  </div>
                  <div className="text-2xl font-black text-sumi mt-2">
                    {profiles.filter((p) => p.role === 'siswa').length}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-sumi-border/70">
                  <div className="flex items-center justify-between text-xs font-bold text-sumi-charcoal">
                    <span>Menunggu Dinilai</span>
                    <Inbox className="w-4 h-4 text-amber-600" />
                  </div>
                  <div className="text-2xl font-black text-crimson mt-2">
                    {submissions.filter((s) => s.status === 'pending').length}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-sumi-border/70">
                  <div className="flex items-center justify-between text-xs font-bold text-sumi-charcoal">
                    <span>Paket Materi</span>
                    <Layers className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-2xl font-black text-sumi mt-2">
                    {practiceSets.length}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-crimson-subtle/40 border border-crimson/20 text-xs text-sumi-charcoal leading-relaxed">
                Setiap verifikasi karya atau catatan pembinaan yang Anda kirim dari Dashboard Sensei akan otomatis masuk sebagai notifikasi di halaman <strong>Profil Siswa</strong> yang bersangkutan.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
