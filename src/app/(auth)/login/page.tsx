'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/data/store';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { UserRole } from '@/types';
import {
  Lock,
  Mail,
  User,
  GraduationCap,
  ArrowRight,
  AlertCircle,
  Eye,
  EyeOff,
  ShieldCheck,
} from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const {
    isAuthenticated,
    currentUser,
    loginWithNisn,
    loginWithSenseiEmail,
    setAuthenticatedProfile,
    hydrateFromSupabase,
  } = useAppStore();

  const [selectedRole, setSelectedRole] = useState<UserRole>('siswa');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isAuthenticated && currentUser) {
      router.replace(currentUser.role === 'sensei' ? '/sensei' : '/siswa');
    }
  }, [isAuthenticated, currentUser, router]);

  const handleRoleSwitch = (role: UserRole) => {
    setSelectedRole(role);
    setIdentifier('');
    setPassword('');
    setErrorMsg(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      if (isSupabaseConfigured()) {
        const response = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            role: selectedRole,
            identifier,
            password,
          }),
        });
        const payload = await response.json();

        if (!response.ok || !payload.ok) {
          setErrorMsg(payload.error || 'Gagal masuk. Periksa kembali kredensial Anda.');
          setLoading(false);
          return;
        }

        if (payload.user) {
          setAuthenticatedProfile(payload.user);
        }
        await hydrateFromSupabase();
        router.replace(selectedRole === 'sensei' ? '/sensei' : '/siswa');
        setLoading(false);
        return;
      }

      // Local validated fallback when Supabase env vars are not yet configured
      const res =
        selectedRole === 'siswa'
          ? loginWithNisn(identifier, password)
          : loginWithSenseiEmail(identifier, password);

      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal masuk. Periksa kembali kredensial Anda.');
        setLoading(false);
        return;
      }

      router.replace(selectedRole === 'sensei' ? '/sensei' : '/siswa');
    } catch {
      setErrorMsg('Gagal menghubungi server autentikasi. Periksa koneksi internet Anda.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md bg-white rounded-3xl border border-sumi-border shadow-2xl p-6 sm:p-8 space-y-6 relative overflow-hidden">
      {/* Decorative Kanji Watermark */}
      <div className="absolute top-0 right-0 -mr-6 -mt-6 text-8xl font-jp font-black text-crimson/5 select-none pointer-events-none">
        勝
      </div>

      {/* Brand Header */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-crimson-tint text-crimson text-[11px] font-bold mb-1">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>PORTAL KOMPETISI BAHASA JEPANG</span>
        </div>

        <div className="flex items-center justify-center gap-2">
          <span className="text-3xl font-black tracking-tight text-crimson">J-TRAIN</span>
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="text-sumi"
            aria-hidden="true"
          >
            <path d="M2 5 C8 3 16 3 22 5 L22 7 C16 5 8 5 2 7 Z" fill="currentColor" />
            <rect x="4" y="8" width="16" height="2" fill="currentColor" />
            <rect x="6" y="10" width="2.5" height="12" fill="currentColor" />
            <rect x="15.5" y="10" width="2.5" height="12" fill="currentColor" />
            <rect x="4" y="13" width="16" height="2" fill="currentColor" />
          </svg>
        </div>

        <p className="text-xs font-semibold text-sumi-charcoal uppercase tracking-wider">
          MAN 1 PASURUAN • JAWA TIMUR
        </p>
      </div>

      {/* Role Selector Tabs */}
      <div className="grid grid-cols-2 gap-2 p-1.5 bg-washi rounded-2xl border border-sumi-border">
        <button
          type="button"
          onClick={() => handleRoleSwitch('siswa')}
          className={`py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all ${
            selectedRole === 'siswa'
              ? 'bg-crimson text-white shadow-sm'
              : 'text-sumi-charcoal hover:text-sumi'
          }`}
        >
          <User className="w-4 h-4" />
          <span>Siswa (NISN)</span>
        </button>

        <button
          type="button"
          onClick={() => handleRoleSwitch('sensei')}
          className={`py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all ${
            selectedRole === 'sensei'
              ? 'bg-crimson text-white shadow-sm'
              : 'text-sumi-charcoal hover:text-sumi'
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          <span>Sensei (Email)</span>
        </button>
      </div>

      {/* Error Alert */}
      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-crimson flex-shrink-0 mt-0.5" />
          <span className="font-medium leading-relaxed">{errorMsg}</span>
        </div>
      )}

      {/* Main Validated Login Form */}
      <form onSubmit={handleLogin} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-sumi-charcoal uppercase tracking-wider mb-1.5">
            {selectedRole === 'siswa' ? 'NISN Siswa (10 Digit)' : 'Email Resmi Sensei'}
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-sumi-muted">
              {selectedRole === 'siswa' ? (
                <User className="w-4 h-4" />
              ) : (
                <Mail className="w-4 h-4" />
              )}
            </div>
            <input
              type={selectedRole === 'siswa' ? 'text' : 'email'}
              inputMode={selectedRole === 'siswa' ? 'numeric' : 'email'}
              maxLength={selectedRole === 'siswa' ? 10 : undefined}
              required
              value={identifier}
              onChange={(e) => {
                const val =
                  selectedRole === 'siswa'
                    ? e.target.value.replace(/\D/g, '').slice(0, 10)
                    : e.target.value;
                setIdentifier(val);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder={
                selectedRole === 'siswa'
                  ? 'Masukkan 10 digit NISN terdaftar'
                  : 'Masukkan email Sensei pembina'
              }
              className="w-full pl-10 pr-4 py-3 rounded-xl border border-sumi-border text-xs sm:text-sm font-medium focus:outline-none focus:border-crimson focus:ring-1 focus:ring-crimson transition-colors"
            />
          </div>
          {selectedRole === 'siswa' && (
            <p className="text-[11px] text-sumi-muted mt-1">
              NISN akan divalidasi terhadap data kontingen terdaftar MAN 1 Pasuruan.
            </p>
          )}
        </div>

        <div>
          <label className="block text-xs font-bold text-sumi-charcoal uppercase tracking-wider mb-1.5">
            Kata Sandi
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-sumi-muted">
              <Lock className="w-4 h-4" />
            </div>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={4}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Masukkan kata sandi"
              className="w-full pl-10 pr-11 py-3 rounded-xl border border-sumi-border text-xs sm:text-sm font-medium focus:outline-none focus:border-crimson focus:ring-1 focus:ring-crimson transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-sumi-muted hover:text-sumi"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 bg-crimson hover:bg-crimson-dark disabled:opacity-60 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition-all hover:scale-[1.01] active:scale-[0.98] flex items-center justify-center gap-2 touch-target"
        >
          <span>
            {loading
              ? 'Memverifikasi Akun...'
              : selectedRole === 'siswa'
                ? 'Masuk dengan NISN'
                : 'Masuk sebagai Sensei'}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>

      <div className="pt-3 border-t border-sumi-border text-center">
        <p className="text-[11px] text-sumi-muted leading-relaxed">
          Belum terdaftar atau lupa NISN/email akun? Hubungi <strong>Sensei Pembina Bahasa Jepang</strong> MAN 1 Pasuruan.
        </p>
      </div>
    </div>
  );
}
