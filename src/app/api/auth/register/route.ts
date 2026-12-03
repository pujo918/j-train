import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const SENSEI_INVITE_CODE = process.env.SENSEI_INVITE_CODE || 'MAN1-SENSEI-2026';

// Per-IP registration rate limit (max 10 registrations per 10 minutes)
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_ATTEMPTS = 10;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(ip);
  if (!entry || entry.resetAt < now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX_ATTEMPTS) return false;
  entry.count += 1;
  return true;
}

export async function POST(request: NextRequest) {
  try {
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      'unknown';

    if (!checkRateLimit(ip)) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Terlalu banyak percobaan pendaftaran. Silakan tunggu beberapa menit.',
        },
        { status: 429 }
      );
    }

    const body = await request.json();
    const role = body?.role === 'sensei' ? 'sensei' : 'siswa';
    const fullName = String(body?.fullName || '').trim();
    const email = String(body?.email || '').trim().toLowerCase();
    const nisn = String(body?.nisn || '').replace(/\s+/g, '').trim();
    const kelas = String(body?.kelas || '').trim().slice(0, 32);
    const password = String(body?.password || '');
    const senseiCode = String(body?.senseiCode || '').trim();

    if (fullName.length < 2) {
      return NextResponse.json(
        { ok: false, error: 'Nama lengkap minimal 2 karakter.' },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { ok: false, error: 'Masukkan alamat email aktif yang valid.' },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { ok: false, error: 'Kata sandi minimal 6 karakter demi keamanan akun.' },
        { status: 400 }
      );
    }

    if (role === 'siswa') {
      if (!/^\d{10}$/.test(nisn)) {
        return NextResponse.json(
          { ok: false, error: 'NISN wajib terdiri dari tepat 10 digit angka.' },
          { status: 400 }
        );
      }
    } else {
      if (senseiCode !== SENSEI_INVITE_CODE) {
        return NextResponse.json(
          {
            ok: false,
            error: 'Kode Akses Pembina tidak valid. Hanya guru pembina resmi yang dapat mendaftar sebagai Sensei.',
          },
          { status: 403 }
        );
      }
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (
      !supabaseUrl ||
      !supabaseAnon ||
      supabaseUrl.includes('placeholder') ||
      supabaseUrl.includes('YOUR_PROJECT_REF')
    ) {
      return NextResponse.json(
        { ok: false, error: 'Supabase belum dikonfigurasi di server.' },
        { status: 503 }
      );
    }

    const supabase = createClient();

    // Prevent duplicate NISN registration
    if (role === 'siswa') {
      const { data: existingEmail } = await supabase.rpc('resolve_student_email_by_nisn', {
        p_nisn: nisn,
      });
      if (typeof existingEmail === 'string' && existingEmail.length > 0) {
        return NextResponse.json(
          {
            ok: false,
            error: `NISN "${nisn}" sudah terdaftar. Silakan langsung masuk melalui tab Masuk.`,
          },
          { status: 409 }
        );
      }
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${request.nextUrl.origin}/login`,
        data: {
          full_name: fullName,
          role,
          nisn: role === 'siswa' ? nisn : null,
          kelas: role === 'siswa' ? kelas : '',
          sensei_code: role === 'sensei' ? senseiCode : undefined,
        },
      },
    });

    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes('already registered') || msg.includes('already exists')) {
        return NextResponse.json(
          { ok: false, error: 'Email ini sudah terdaftar. Gunakan email lain atau langsung masuk.' },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { ok: false, error: error.message || 'Gagal membuat akun baru.' },
        { status: 400 }
      );
    }

    // Detect Supabase silent repeated signup (existing email returns 200 with empty identities[])
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: `Email "${email}" sudah terdaftar sebelumnya di akun lain. Gunakan alamat email baru untuk mendaftar akun ini, atau langsung masuk lewat tab Masuk.`,
        },
        { status: 409 }
      );
    }

    const needsEmailConfirmation = !data.session;
    let profile = null;

    if (data.user && data.session) {
      const { data: fetchedProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .maybeSingle();
      profile = fetchedProfile;
    }

    return NextResponse.json({
      ok: true,
      needsEmailConfirmation,
      user: profile,
      message: needsEmailConfirmation
        ? role === 'siswa'
          ? 'Akun berhasil dibuat! Cek email Anda untuk verifikasi, lalu masuk menggunakan 10 digit NISN Anda.'
          : 'Akun Sensei berhasil dibuat! Cek email Anda untuk verifikasi, lalu masuk dengan email tersebut.'
        : 'Akun berhasil dibuat dan langsung aktif!',
    });
  } catch (err) {
    console.error('Register API error:', err);
    return NextResponse.json(
      { ok: false, error: 'Terjadi kesalahan pada server pendaftaran.' },
      { status: 500 }
    );
  }
}
