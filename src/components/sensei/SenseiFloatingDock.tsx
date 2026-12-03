'use client';

import React, { useState } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import {
  LayoutGrid,
  Inbox,
  Users,
  Layers,
  Sun,
  Moon,
  HelpCircle,
  LogOut,
  User as UserIcon,
} from 'lucide-react';
import { useAppStore } from '@/lib/data/store';
import { QuickGuideModal } from '@/components/common/QuickGuideModal';

export type SenseiTabId = 'ringkasan' | 'inbox' | 'siswa' | 'paket';

export const SenseiFloatingDock: React.FC = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { theme, toggleTheme, submissions, logout } = useAppStore();
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  const pendingCount = submissions.filter((s) => s.status === 'pending').length;

  const activeTab: SenseiTabId = (() => {
    if (pathname.startsWith('/sensei/kelola-paket') || pathname.startsWith('/sensei/manajemen')) {
      return 'paket';
    }
    if (pathname.startsWith('/sensei/siswa')) {
      return 'siswa';
    }
    const q = searchParams.get('tab');
    if (q === 'inbox' || q === 'siswa' || q === 'paket') return q;
    return 'ringkasan';
  })();

  const navigateTab = (tab: SenseiTabId) => {
    if (tab === 'ringkasan') {
      router.push('/sensei');
    } else {
      router.push(`/sensei?tab=${tab}`);
    }
  };

  const handleLogout = () => {
    logout();
    router.replace('/login');
  };

  const navItems: {
    id: SenseiTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'ringkasan', label: 'Ringkasan', icon: LayoutGrid },
    { id: 'inbox', label: 'Inbox Penilaian', icon: Inbox, badge: pendingCount },
    { id: 'siswa', label: 'Matriks Siswa', icon: Users },
    { id: 'paket', label: 'Kelola Paket & Soal', icon: Layers },
  ];

  return (
    <>
      {/* DESKTOP FLOATING VERTICAL PILL DOCK (LEFT EDGE) */}
      <aside
        aria-label="Navigasi Ruang Kerja Sensei"
        className="hidden lg:flex fixed left-4 xl:left-5 top-1/2 -translate-y-1/2 z-40 flex-col items-center gap-3.5"
      >
        {/* Top Pill: Theme Switcher (Light / Dark) */}
        <div className="bg-white/90 backdrop-blur-md border border-sumi-border/90 rounded-full p-1.5 shadow-xl flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={() => {
              if (theme !== 'light') toggleTheme();
            }}
            aria-label="Mode Terang"
            className={`group relative w-10 h-10 rounded-full flex items-center justify-center transition-all ${
              theme === 'light'
                ? 'bg-crimson text-white shadow-sm'
                : 'text-sumi-muted hover:text-sumi hover:bg-washi'
            }`}
          >
            <Sun className="w-4 h-4" />
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 -translate-x-1 group-hover:translate-x-0 transition-all absolute left-full ml-3 px-2.5 py-1 rounded-lg bg-[#111827] border border-white/15 text-white text-[11px] font-bold whitespace-nowrap shadow-lg">
              Mode Terang
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (theme !== 'dark') toggleTheme();
            }}
            aria-label="Mode Malam"
            className={`group relative w-10 h-10 rounded-full flex items-center justify-center transition-all ${
              theme === 'dark'
                ? 'bg-crimson text-white shadow-sm'
                : 'text-sumi-muted hover:text-sumi hover:bg-washi'
            }`}
          >
            <Moon className="w-4 h-4" />
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 -translate-x-1 group-hover:translate-x-0 transition-all absolute left-full ml-3 px-2.5 py-1 rounded-lg bg-[#111827] border border-white/15 text-white text-[11px] font-bold whitespace-nowrap shadow-lg">
              Mode Malam
            </span>
          </button>
        </div>

        {/* Center Main Pill: 4 Unified Sensei Views */}
        <nav className="bg-white/90 backdrop-blur-md border border-sumi-border/90 rounded-full p-1.5 shadow-xl flex flex-col items-center gap-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                className={`group relative w-11 h-11 rounded-full flex items-center justify-center transition-all ${
                  isActive
                    ? 'bg-crimson text-white shadow-float scale-105'
                    : 'text-sumi-charcoal hover:text-crimson hover:bg-washi'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black flex items-center justify-center border-2 border-white ${
                      isActive ? 'bg-amber-400 text-[#111827]' : 'bg-crimson text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
                <span className="pointer-events-none opacity-0 group-hover:opacity-100 -translate-x-1 group-hover:translate-x-0 transition-all absolute left-full ml-3 px-3 py-1.5 rounded-xl bg-[#111827] border border-white/15 text-white text-xs font-bold whitespace-nowrap shadow-lg">
                  {item.label}
                  {item.badge !== undefined && item.badge > 0 ? ` (${item.badge})` : ''}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Utility Pill: Profil, Panduan & Keluar */}
        <div className="bg-white/90 backdrop-blur-md border border-sumi-border/90 rounded-full p-1.5 shadow-xl flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={() => router.push('/profil')}
            aria-label="Profil Sensei"
            className="group relative w-10 h-10 rounded-full flex items-center justify-center text-sumi-charcoal hover:text-crimson hover:bg-washi transition-all"
          >
            <UserIcon className="w-4 h-4" />
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 -translate-x-1 group-hover:translate-x-0 transition-all absolute left-full ml-3 px-2.5 py-1 rounded-lg bg-[#111827] border border-white/15 text-white text-[11px] font-bold whitespace-nowrap shadow-lg">
              Profil Sensei
            </span>
          </button>
          <button
            type="button"
            onClick={() => setIsGuideOpen(true)}
            aria-label="Panduan Guru"
            className="group relative w-10 h-10 rounded-full flex items-center justify-center text-sumi-charcoal hover:text-crimson hover:bg-washi transition-all"
          >
            <HelpCircle className="w-4 h-4" />
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 -translate-x-1 group-hover:translate-x-0 transition-all absolute left-full ml-3 px-2.5 py-1 rounded-lg bg-[#111827] border border-white/15 text-white text-[11px] font-bold whitespace-nowrap shadow-lg">
              Panduan Sensei
            </span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Keluar Akun"
            className="group relative w-10 h-10 rounded-full flex items-center justify-center text-sumi-charcoal hover:text-crimson hover:bg-washi transition-all"
          >
            <LogOut className="w-4 h-4" />
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 -translate-x-1 group-hover:translate-x-0 transition-all absolute left-full ml-3 px-2.5 py-1 rounded-lg bg-[#111827] border border-white/15 text-white text-[11px] font-bold whitespace-nowrap shadow-lg">
              Keluar
            </span>
          </button>
        </div>
      </aside>

      {/* MOBILE / TABLET COMPACT HORIZONTAL TAB BAR (< lg) */}
      <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTab(item.id)}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all border ${
                isActive
                  ? 'bg-crimson text-white border-crimson shadow-sm'
                  : 'bg-white/85 text-sumi-charcoal border-sumi-border hover:text-crimson'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                    isActive ? 'bg-white/25 text-white' : 'bg-crimson text-white'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <QuickGuideModal isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
    </>
  );
};
