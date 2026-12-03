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
  CheckCircle2,
  Eye,
  EyeOff,
  ShieldCheck,
  KeyRound,
  UserPlus,
  LogIn,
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

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [selectedRole, setSelectedRole] = useState<UserRole>('siswa');

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Register fields
  const [fullName, setFullName] = useState('');
  const [regNisn, setRegNisn] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regKelas, setRegKelas] = useState('');
  const [senseiCode, setSenseiCode] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isAuthenticated && currentUser) {
      router.replace(currentUser.role === 'sensei' ? '/sensei' : '/siswa');
    }
  }, [isAuthenticated, currentUser, router]);

  const resetMessages = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleModeSwitch = (mode: 'login' | 'register') => {
    setAuthMode(mode);
    resetMessages();
  };

  const handleRoleSwitch = (role: UserRole) => {
    setSelectedRole(role);
    setIdentifier('');
    resetMessages();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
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

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (password !== confirmPassword) {
      setErrorMsg('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: selectedRole,
          fullName,
          email: regEmail,
          nisn: regNisn,
          kelas: regKelas,
          senseiCode,
          password,
        }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.ok) {
        setErrorMsg(payload.error || 'Gagal mendaftarkan akun baru.');
        setLoading(false);
        return;
      }

      if (!payload.needsEmailConfirmation && payload.user) {
        setAuthenticatedProfile(payload.user);
        await hydrateFromSupabase();
        router.replace(selectedRole === 'sensei' ? '/sensei' : '/siswa');
        return;
      }

      setSuccessMsg(
        payload.message ||
          'Akun berhasil dibuat! Silakan cek email untuk verifikasi, lalu masuk.'
      );
      setAuthMode('login');
      setIdentifier(selectedRole === 'siswa' ? regNisn : regEmail);
      setPassword('');
      setConfirmPassword('');
    } catch {
      setErrorMsg('Gagal menghubungi server pendaftaran. Periksa koneksi internet Anda.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md bg-white rounded-3xl border border-sumi-border shadow-2xl p-6 sm:p-8 space-y-5 relative overflow-hidden">
      {/* Decorative Kanji Watermark */}
      <div className="absolute top-0 right-0 -mr-6 -mt-6 text-8xl font-jp font-black text-crimson/5 select-none pointer-events-none">
        勝
      </div>

      {/* Brand Header */}
      <div className="text-center space-y-1.5">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-crimson-tint text-crimson text-[11px] font-bold">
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

      {/* Mode Switcher: Masuk vs Daftar Akun */}
      <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#FAF7F2] rounded-2xl border border-sumi-border">
        <button
          type="button"
          onClick={() => handleModeSwitch('login')}
          className={`py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
            authMode === 'login'
              ? 'bg-sumi text-white shadow-sm'
              : 'text-sumi-charcoal hover:text-sumi'
          }`}
        >
          <LogIn className="w-3.5 h-3.5" />
          <span>Masuk</span>
        </button>
        <button
          type="button"
          onClick={() => handleModeSwitch('register')}
          className={`py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
            authMode === 'register'
              ? 'bg-sumi text-white shadow-sm'
              : 'text-sumi-charcoal hover:text-sumi'
          }`}
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Daftar Akun</span>
        </button>
      </div>

      {/* Role Selector Tabs */}
      <div className="grid grid-cols-2 gap-2 p-1.5 bg-washi rounded-2xl border border-sumi-border">
        <button
          type="button"
          onClick={() => handleRoleSwitch('siswa')}
          className={`py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all ${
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
          className={`py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all ${
            selectedRole === 'sensei'
              ? 'bg-crimson text-white shadow-sm'
              : 'text-sumi-charcoal hover:text-sumi'
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          <span>Sensei (Email)</span>
        </button>
      </div>

      {/* Success / Error Alerts */}
      {successMsg && (
        <div
          role="status"
          className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
          <span className="font-medium leading-relaxed">{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-crimson flex-shrink-0 mt-0.5" />
          <span className="font-medium leading-relaxed">{errorMsg}</span>
        </div>
      )}

      {/* FORM 1: LOGIN */}
      {authMode === 'login' ? (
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
      ) : (
        /* FORM 2: REGISTER */
        <form onSubmit={handleRegister} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-bold text-sumi-charcoal uppercase tracking-wider mb-1">
              Nama Lengkap
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={selectedRole === 'siswa' ? 'Contoh: Budi Santoso' : 'Contoh: Nurul Hidayati, S.Pd.'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-sumi-border text-xs sm:text-sm font-medium focus:outline-none focus:border-crimson"
            />
          </div>

          {selectedRole === 'siswa' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-sumi-charcoal uppercase tracking-wider mb-1">
                  NISN (10 Digit)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  value={regNisn}
                  onChange={(e) => setRegNisn(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="0078129381"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-sumi-border text-xs sm:text-sm font-medium focus:outline-none focus:border-crimson"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-sumi-charcoal uppercase tracking-wider mb-1">
                  Kelas (Opsional)
                </label>
                <input
                  type="text"
                  value={regKelas}
                  onChange={(e) => setRegKelas(e.target.value)}
                  placeholder="XI IPA 1"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-sumi-border text-xs sm:text-sm font-medium focus:outline-none focus:border-crimson"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-sumi-charcoal uppercase tracking-wider mb-1">
              Email Aktif
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-sumi-muted">
                <Mail className="w-4 h-4" />
              </div>
              <input
                type="email"
                required
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-sumi-border text-xs sm:text-sm font-medium focus:outline-none focus:border-crimson"
              />
            </div>
          </div>

          {selectedRole === 'sensei' && (
            <div>
              <label className="block text-[11px] font-bold text-sumi-charcoal uppercase tracking-wider mb-1">
                Kode Akses Pembina
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-sumi-muted">
                  <KeyRound className="w-4 h-4" />
                </div>
                <input
                  type="password"
                  required
                  value={senseiCode}
                  onChange={(e) => setSenseiCode(e.target.value)}
                  placeholder="Masukkan kode pembina MAN 1 Pasuruan"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-sumi-border text-xs sm:text-sm font-medium focus:outline-none focus:border-crimson"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-sumi-charcoal uppercase tracking-wider mb-1">
                Kata Sandi
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 6 karakter"
                className="w-full px-3.5 py-2.5 rounded-xl border border-sumi-border text-xs sm:text-sm font-medium focus:outline-none focus:border-crimson"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-sumi-charcoal uppercase tracking-wider mb-1">
                Ulangi Sandi
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi sandi"
                className="w-full px-3.5 py-2.5 rounded-xl border border-sumi-border text-xs sm:text-sm font-medium focus:outline-none focus:border-crimson"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-crimson hover:bg-crimson-dark disabled:opacity-60 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition-all hover:scale-[1.01] active:scale-[0.98] flex items-center justify-center gap-2 touch-target"
          >
            <UserPlus className="w-4 h-4" />
            <span>
              {loading
                ? 'Mendaftarkan Akun...'
                : selectedRole === 'siswa'
                  ? 'Daftar Akun Siswa'
                  : 'Daftar Akun Sensei'}
            </span>
          </button>
        </form>
      )}
    </div>
  );
}
