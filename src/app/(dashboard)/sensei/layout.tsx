'use client';

import React, { Suspense } from 'react';
import { useAppStore } from '@/lib/data/store';
import { AlertCircle } from 'lucide-react';
import { SenseiFloatingDock } from '@/components/sensei/SenseiFloatingDock';

export default function SenseiLayout({ children }: { children: React.ReactNode }) {
  const { currentUser, switchUser, profiles } = useAppStore();
  const isSensei = currentUser.role === 'sensei';

  return (
    <div className="space-y-4 lg:pl-20 relative">
      {/* Role Notice & Switch Banner if not logged as Sensei */}
      {!isSensei && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <div>
              <span className="font-bold">Mode Tinjauan Guru:</span> Anda saat ini aktif sebagai profil siswa ({currentUser.full_name}).
            </div>
          </div>
          <button
            onClick={() => {
              const sensei = profiles.find((p) => p.role === 'sensei');
              if (sensei) switchUser(sensei.id);
            }}
            className="px-4 py-1.5 bg-crimson hover:bg-crimson-dark text-white font-bold rounded-xl whitespace-nowrap"
          >
            Aktifkan Peran Sensei Nurul
          </button>
        </div>
      )}

      {/* Floating Right Vertical Pill Dock (Desktop) + Compact Horizontal Tabs (Mobile) */}
      <Suspense fallback={null}>
        <SenseiFloatingDock />
      </Suspense>

      {children}
    </div>
  );
}
