'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, LayoutGrid, TrendingUp, User } from 'lucide-react';
import { useAppStore } from '@/lib/data/store';

export const BottomNavMobile: React.FC = () => {
  const pathname = usePathname();
  const { currentUser, notifications } = useAppStore();

  const isSensei = currentUser.role === 'sensei';
  const unreadCount = notifications.filter(
    (n) => n.student_id === currentUser.id && !n.is_read
  ).length;

  const navItems = isSensei
    ? [
        { label: 'Ringkasan', href: '/sensei', icon: Home, isActive: pathname === '/sensei', badge: 0 },
        { label: 'Paket Soal', href: '/sensei?tab=paket', icon: LayoutGrid, isActive: pathname.startsWith('/sensei/kelola-paket'), badge: 0 },
        { label: 'Siswa', href: '/sensei?tab=siswa', icon: TrendingUp, isActive: pathname.startsWith('/sensei/siswa'), badge: 0 },
        { label: 'Profil', href: '/profil', icon: User, isActive: pathname === '/profil', badge: 0 },
      ]
    : [
        { label: 'Beranda', href: '/siswa', icon: Home, isActive: pathname === '/siswa', badge: 0 },
        { label: 'Ruang Lomba', href: '/siswa#katalog-lomba', icon: LayoutGrid, isActive: pathname.startsWith('/siswa/lomba'), badge: 0 },
        { label: 'Progres', href: '/siswa/progres', icon: TrendingUp, isActive: pathname === '/siswa/progres', badge: 0 },
        { label: 'Profil', href: '/profil', icon: User, isActive: pathname === '/profil', badge: unreadCount },
      ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-sumi-border shadow-[0_-4px_16px_rgba(0,0,0,0.04)] pb-[env(safe-area-inset-bottom)]">
      <div className="h-16 flex items-center justify-around px-2">
        {navItems.map((item, idx) => {
          const Icon = item.icon;
          const active = item.isActive;
          return (
            <Link
              key={idx}
              href={item.href}
              className="flex flex-col items-center justify-center flex-1 h-full py-1 text-center touch-target transition-all active:scale-95"
            >
              <div className="relative">
                <Icon
                  className={`w-5 h-5 transition-colors ${
                    active ? 'text-crimson' : 'text-[#9CA3AF]'
                  }`}
                />
                {item.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-crimson text-white text-[9px] font-black flex items-center justify-center">
                    {item.badge}
                  </span>
                )}
                {active && (
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-crimson" />
                )}
              </div>
              <span
                className={`text-[11px] font-semibold mt-1 transition-colors ${
                  active ? 'text-crimson font-bold' : 'text-[#9CA3AF]'
                }`}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
