'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useAppStore } from '@/lib/data/store';
import { MimicPartyArena } from '@/components/seiyu/MimicPartyArena';

export default function SeiyuMimicPartyPage() {
  const { currentUser } = useAppStore();

  return (
    <div className="space-y-3 pb-8 max-w-[1400px] mx-auto">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/siswa/lomba/seiyu"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/80 hover:bg-white border border-sumi-border text-sumi text-xs font-bold transition-colors shadow-2xs"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-crimson" />
          <span>Kembali ke Studio Seiyu</span>
        </Link>
      </div>

      <MimicPartyArena defaultPlayerName={currentUser?.full_name?.split(' ')[0] || 'Pemain 1'} />
    </div>
  );
}
