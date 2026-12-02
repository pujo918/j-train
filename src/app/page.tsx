'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/data/store';

export default function RootPage() {
  const router = useRouter();
  const { currentUser } = useAppStore();

  useEffect(() => {
    if (currentUser?.role === 'sensei') {
      router.replace('/sensei');
    } else {
      router.replace('/siswa');
    }
  }, [currentUser, router]);

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#FFFFFF' }} />
  );
}
