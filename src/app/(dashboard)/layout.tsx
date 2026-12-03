'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { HeaderDesktop } from '@/components/common/HeaderDesktop';
import { BottomNavMobile } from '@/components/common/BottomNavMobile';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { useAppStore } from '@/lib/data/store';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { subscribeSupabaseRealtime } from '@/lib/supabase/sync';
import { Download, X } from 'lucide-react';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { isInstallable, installApp } = usePWAInstall();
  const { theme, isAuthenticated, currentUser, hydrateFromSupabase } = useAppStore();
  const [hideBanner, setHideBanner] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      if (isSupabaseConfigured()) {
        await hydrateFromSupabase();
      }
      if (active) setHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, [hydrateFromSupabase]);

  // Subscribe to live Supabase Realtime updates across Siswa <-> Sensei
  useEffect(() => {
    if (!hydrated || !isAuthenticated || !isSupabaseConfigured()) return;
    const unsubscribe = subscribeSupabaseRealtime(() => {
      void hydrateFromSupabase();
    });
    return () => unsubscribe();
  }, [hydrated, isAuthenticated, hydrateFromSupabase]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    if (!hydrated) return;
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }
    // Enforce clean role separation (shared /profil allowed for both)
    if (pathname.startsWith('/sensei') && currentUser.role !== 'sensei') {
      router.replace('/siswa');
    } else if (pathname.startsWith('/siswa') && currentUser.role === 'sensei') {
      router.replace('/sensei');
    }
  }, [hydrated, isAuthenticated, currentUser, pathname, router]);

  if (!hydrated || !isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-transparent">
        <div className="w-8 h-8 rounded-full border-2 border-crimson border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-transparent relative">
      {/* Header Desktop (76px) and Mobile Top Bar (56px) */}
      <HeaderDesktop />

      {/* PWA Floating Install Prompt Bar for Mobile */}
      {isInstallable && !hideBanner && (
        <div className="bg-crimson text-white px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-3 shadow-md md:hidden sticky top-14 z-30">
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 animate-bounce" />
            <span>Pasang J-TRAIN di Layar Utama HP Anda</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={installApp}
              className="bg-white text-crimson px-3 py-1 rounded-lg font-bold text-[11px] shadow-sm"
            >
              Install
            </button>
            <button
              onClick={() => setHideBanner(true)}
              className="p-1 text-white/80 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 md:py-6 pb-24 md:pb-12 relative z-10">
        {children}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (<768px): 64px */}
      <BottomNavMobile />
    </div>
  );
}
