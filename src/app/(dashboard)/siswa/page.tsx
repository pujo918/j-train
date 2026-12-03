'use client';

import React from 'react';
import { useAppStore } from '@/lib/data/store';
import { CountdownCard } from '@/components/common/CountdownCard';
import { CompetitionBranchCard } from '@/components/common/CompetitionBranchCard';
import { PerformanceAreaChart } from '@/components/charts/PerformanceAreaChart';
import { TrendLineChart } from '@/components/charts/TrendLineChart';
import { CompetitionCategory } from '@/types';

export default function SiswaDashboardPage() {
  const { currentUser, results, practiceSets } = useAppStore();

  // Real user-specific results only (zero dummy/prototype fallback)
  const userResults = results.filter((r) => r.user_id === currentUser.id);
  const quizResults = userResults.filter((r) => r.score !== null);

  const avgScore: number | null =
    quizResults.length > 0
      ? Math.round(
          (quizResults.reduce((acc, r) => acc + (r.score || 0), 0) / quizResults.length) * 10
        ) / 10
      : null;

  const lastResult = userResults.length > 0 ? userResults[0] : null;

  const areaPoints: number[] = [...quizResults]
    .reverse()
    .map((r) => r.score ?? 0);

  const trendData = [...quizResults].reverse().map((r, i) => ({
    label: `Tes ${i + 1}`,
    score: r.score || 0,
    date: r.completed_at,
  }));

  const getCategoryProgress = (category: CompetitionCategory) => {
    const totalSets =
      practiceSets.filter((s) => s.category === category && s.is_published).length || 1;
    const completed = userResults.filter(
      (r) => r.category === category && r.is_completed
    ).length;
    return {
      total: totalSets,
      completed,
      percent: Math.min(100, Math.round((completed / totalSets) * 100)),
    };
  };

  const categories: CompetitionCategory[] = [
    'shodou',
    'kanji',
    'kikikakitori',
    'seiyu',
    'rodoku',
    'cerdas_cermat',
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-6 sm:space-y-7">
      {/* 1. HERO SECTION & COUNTDOWN CARD */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[30px] font-black text-sumi tracking-tight leading-tight bg-legible-text">
            Halo, {currentUser.full_name}!
          </h1>
          <p className="text-base sm:text-lg font-bold text-sumi/90 mt-0.5 bg-legible-text">
            Siap latihan hari ini?
          </p>
        </div>

        <div className="w-full sm:w-auto sm:min-w-[340px]">
          <CountdownCard />
        </div>
      </section>

      {/* 2. KATALOG 6 RUANG CABANG LOMBA */}
      <section id="katalog-lomba">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-5">
          {categories.map((cat) => {
            const prog = getCategoryProgress(cat);
            return (
              <CompetitionBranchCard
                key={cat}
                category={cat}
                progressPercent={prog.percent}
                totalSets={prog.total}
                completedSets={prog.completed}
              />
            );
          })}
        </div>
      </section>

      {/* 3. SECTION MONITORING: "PERKEMBANGAN SAYA" (100% REAL DATA) */}
      <section className="space-y-3 pt-1">
        <div className="flex items-center gap-3">
          <h2 className="text-[13px] sm:text-[15px] font-black tracking-[1px] text-sumi uppercase bg-legible-text">
            PERKEMBANGAN SAYA
          </h2>
          <div className="h-[1.5px] flex-1 bg-sumi/20 rounded-full" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {/* Card Metrik 1 - RATA-RATA SKOR KUIS */}
          <div className="washi-card-bg rounded-2xl sm:rounded-3xl border border-[#E6DCD0] shadow-[0_6px_20px_rgba(17,24,39,0.08)] p-4 sm:p-5 flex flex-col justify-between space-y-3">
            <div className="text-[12px] sm:text-[13px] font-extrabold tracking-[0.5px] text-sumi uppercase">
              RATA-RATA SKOR LATIHAN: {avgScore !== null ? avgScore : '—'}
            </div>

            <div className="pt-1">
              <PerformanceAreaChart dataPoints={areaPoints} height={85} />
            </div>
          </div>

          {/* Card Metrik 2 - LATIHAN TERAKHIR */}
          <div className="washi-card-bg rounded-2xl sm:rounded-3xl border border-[#E6DCD0] shadow-[0_6px_20px_rgba(17,24,39,0.08)] p-4 sm:p-5 flex flex-col justify-between space-y-3">
            <div className="text-[12px] sm:text-[13px] font-extrabold tracking-[0.5px] text-sumi uppercase truncate">
              {lastResult
                ? `LATIHAN TERAKHIR: ${lastResult.set_title || 'Latihan Mandiri'}${
                    lastResult.score !== null ? ` (Skor: ${lastResult.score})` : ''
                  }`
                : 'LATIHAN TERAKHIR: Belum ada sesi latihan'}
            </div>

            <div className="pt-1">
              <TrendLineChart data={trendData} height={95} />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
