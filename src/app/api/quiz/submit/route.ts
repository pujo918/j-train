import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const ALLOWED_CATEGORIES = new Set([
  'kanji',
  'cerdas_cermat',
  'kikikakitori',
  'rodoku',
  'seiyu',
  'shodou',
]);

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { set_id, category, time_spent_seconds, set_title } = body;

    if (!set_id || typeof set_id !== 'string' || !ALLOWED_CATEGORIES.has(category)) {
      return NextResponse.json(
        { success: false, error: 'Payload latihan tidak valid.' },
        { status: 400 }
      );
    }

    const parsedScore =
      body.score === null || body.score === undefined ? null : Number(body.score);
    if (
      parsedScore !== null &&
      (Number.isNaN(parsedScore) || parsedScore < 0 || parsedScore > 100)
    ) {
      return NextResponse.json(
        { success: false, error: 'Skor harus berada di rentang 0 hingga 100.' },
        { status: 400 }
      );
    }

    const safeTime = Math.max(0, Math.round(Number(time_spent_seconds) || 0));
    const safeTotal = Math.max(0, Math.round(Number(body.total_questions) || 0));
    const safeCorrect = Math.max(0, Math.min(safeTotal, Math.round(Number(body.correct_answers) || 0)));

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const isConfigured = Boolean(
      supabaseUrl &&
        supabaseKey &&
        !supabaseUrl.includes('placeholder') &&
        !supabaseUrl.includes('YOUR_PROJECT_REF')
    );

    if (isConfigured) {
      const supabase = createClient();
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      // Strictly require verified Supabase Auth session (never trust client user_id)
      if (authError || !user) {
        return NextResponse.json(
          { success: false, error: 'Sesi tidak valid. Silakan login kembali.' },
          { status: 401 }
        );
      }

      const { data, error } = await supabase
        .from('practice_results')
        .insert({
          user_id: user.id,
          set_id,
          category,
          score: parsedScore,
          total_questions: safeTotal,
          correct_answers: safeCorrect,
          time_spent_seconds: safeTime,
          is_completed: true,
          set_title: typeof set_title === 'string' ? set_title.slice(0, 160) : null,
        })
        .select()
        .single();

      if (error) {
        console.error('Supabase practice_results insert error:', error.message);
        return NextResponse.json(
          { success: false, error: 'Gagal menyimpan hasil latihan ke database.' },
          { status: 500 }
        );
      }

      return NextResponse.json({ success: true, data });
    }

    // Graceful local acknowledgment when Supabase env vars are not yet configured
    return NextResponse.json({
      success: true,
      message: 'Submission recorded locally (Supabase belum dikonfigurasi)',
      data: {
        id: `res-${Date.now()}`,
        set_id,
        category,
        score: parsedScore,
        time_spent_seconds: safeTime,
        completed_at: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Quiz submission API error:', error);
    return NextResponse.json(
      { success: false, error: 'Terjadi kesalahan saat memproses hasil latihan.' },
      { status: 500 }
    );
  }
}
