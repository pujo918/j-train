import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

// Simple per-IP rate limiter (max 15 login attempts per 5 minutes)
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX_ATTEMPTS = 15;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(ip);
  if (!entry || entry.resetAt < now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX_ATTEMPTS) {
    return false;
  }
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
          error: 'Terlalu banyak percobaan login. Silakan tunggu beberapa menit lalu coba lagi.',
        },
        { status: 429 }
      );
    }

    const body = await request.json();
    const role = body?.role === 'sensei' ? 'sensei' : 'siswa';
    const identifier = String(body?.identifier || '').trim();
    const password = String(body?.password || '');

    if (!password || password.length < 4) {
      return NextResponse.json(
        { ok: false, error: 'Kata sandi minimal 4 karakter.' },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (
      !supabaseUrl ||
      !supabaseAnon ||
      supabaseUrl.includes('YOUR_PROJECT_REF') ||
      supabaseUrl.includes('placeholder')
    ) {
      return NextResponse.json(
        { ok: false, fallbackLocal: true, error: 'Supabase belum dikonfigurasi.' },
        { status: 503 }
      );
    }

    const supabase = createClient();
    const admin = createAdminClient();

    let loginEmail = '';

    if (role === 'siswa') {
      const cleanNisn = identifier.replace(/\s+/g, '');
      if (!/^\d{10}$/.test(cleanNisn)) {
        return NextResponse.json(
          { ok: false, error: 'Format NISN tidak valid. NISN harus 10 digit angka.' },
          { status: 400 }
        );
      }

      // Resolve NISN -> student email securely via SECURITY DEFINER RPC (no service key needed!)
      let resolvedEmail: string | null = null;
      const { data: rpcEmail, error: rpcErr } = await supabase.rpc(
        'resolve_student_email_by_nisn',
        { p_nisn: cleanNisn }
      );

      if (!rpcErr && typeof rpcEmail === 'string' && rpcEmail.length > 0) {
        resolvedEmail = rpcEmail;
      } else if (admin) {
        const { data: studentProfile } = await admin
          .from('profiles')
          .select('email')
          .eq('nisn', cleanNisn)
          .eq('role', 'siswa')
          .maybeSingle();
        resolvedEmail = studentProfile?.email || null;
      }

      if (!resolvedEmail) {
        return NextResponse.json(
          {
            ok: false,
            error: `NISN "${cleanNisn}" tidak terdaftar dalam kontingen MAN 1 Pasuruan.`,
          },
          { status: 401 }
        );
      }

      loginEmail = resolvedEmail;
    } else {
      const cleanEmail = identifier.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return NextResponse.json(
          { ok: false, error: 'Format email Sensei tidak valid.' },
          { status: 400 }
        );
      }
      loginEmail = cleanEmail;
    }

    const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password,
    });

    if (authErr || !authData.user) {
      const errMsg = (authErr?.message || '').toLowerCase();
      if (errMsg.includes('email not confirmed')) {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Email akun Anda belum diverifikasi. Silakan buka kotak masuk (atau folder Spam) email Anda dan klik tautan verifikasi terlebih dahulu.',
          },
          { status: 401 }
        );
      }
      return NextResponse.json(
        { ok: false, error: 'Kredensial tidak valid. Periksa kembali NISN/Email dan kata sandi Anda.' },
        { status: 401 }
      );
    }

    // Fetch verified profile (using admin or authenticated client)
    const { data: profile, error: profErr } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authData.user.id)
      .single();

    if (profErr || !profile) {
      await supabase.auth.signOut();
      return NextResponse.json(
        { ok: false, error: 'Profil akun tidak ditemukan. Hubungi Sensei Pembina.' },
        { status: 403 }
      );
    }

    // Enforce strict role match with selected portal tab
    if (profile.role !== role) {
      await supabase.auth.signOut();
      return NextResponse.json(
        {
          ok: false,
          error:
            role === 'sensei'
              ? 'Akun ini bukan akun Sensei Pembina.'
              : 'Akun ini bukan akun Siswa Kontingen.',
        },
        { status: 403 }
      );
    }

    return NextResponse.json({
      ok: true,
      user: profile,
    });
  } catch (err) {
    console.error('Login API error:', err);
    return NextResponse.json(
      { ok: false, error: 'Terjadi kesalahan pada server autentikasi.' },
      { status: 500 }
    );
  }
}
