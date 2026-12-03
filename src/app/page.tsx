'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/data/store';

export default function RootPage() {
  const router = useRouter();
  const { isAuthenticated, currentUser } = useAppStore();
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }
    if (currentUser?.role === 'sensei') {
      router.replace('/sensei');
    } else {
      router.replace('/siswa');
    }
  }, [hydrated, isAuthenticated, currentUser, router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-transparent" />
  );
}
