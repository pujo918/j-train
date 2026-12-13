'use client';

import { createClient, isSupabaseConfigured } from './client';
import { resolveSubmissionMediaUrls } from './media';
import type {
  Profile,
  PracticeSet,
  Question,
  PracticeResult,
  ActivityFeedItem,
  StudentSubmission,
  SenseiResponseNotification,
} from '@/types';

export interface HydratedSupabaseData {
  currentUser: Profile | null;
  profiles: Profile[];
  practiceSets: PracticeSet[];
  questions: Question[];
  results: PracticeResult[];
  submissions: StudentSubmission[];
  notifications: SenseiResponseNotification[];
  activityFeed: ActivityFeedItem[];
  studentNotes: Record<string, string>;
}

export async function fetchAllFromSupabase(): Promise<HydratedSupabaseData | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const [
    profileRes,
    allProfilesRes,
    setsRes,
    questionsRes,
    resultsRes,
    submissionsRes,
    notificationsRes,
    activityRes,
    notesRes,
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase.from('profiles').select('*').order('created_at', { ascending: true }),
    supabase.from('practice_sets').select('*').order('created_at', { ascending: false }),
    supabase.from('questions').select('*').order('order_index', { ascending: true }),
    supabase.from('practice_results').select('*').order('completed_at', { ascending: false }).limit(200),
    supabase.from('student_submissions').select('*').order('submitted_at', { ascending: false }).limit(100),
    supabase.from('sensei_notifications').select('*').order('created_at', { ascending: false }).limit(100),
    supabase.from('activity_feed').select('*').order('timestamp', { ascending: false }).limit(50),
    supabase.from('student_notes').select('*'),
  ]);

  const currentUser = (profileRes.data as Profile | null) || null;
  const profiles = (allProfilesRes.data as Profile[] | null) || (currentUser ? [currentUser] : []);
  const practiceSets = (setsRes.data as PracticeSet[] | null) || [];
  const questions = (questionsRes.data as Question[] | null) || [];
  const results = (resultsRes.data as PracticeResult[] | null) || [];
  const rawSubmissions = (submissionsRes.data as StudentSubmission[] | null) || [];
  const submissions = await resolveSubmissionMediaUrls(rawSubmissions);
  const notifications = (notificationsRes.data as SenseiResponseNotification[] | null) || [];
  const activityFeed: ActivityFeedItem[] = ((activityRes.data as Record<string, unknown>[] | null) || []).map(
    (a) => ({
      id: String(a.id),
      user_id: String(a.user_id),
      user_name: String(a.user_name),
      user_avatar: a.user_avatar ? String(a.user_avatar) : undefined,
      category: a.category as ActivityFeedItem['category'],
      title: String(a.title),
      score: a.score === null || a.score === undefined ? null : Number(a.score),
      timestamp: String(a.timestamp),
      time_ago: 'Baru saja',
      type: a.type as ActivityFeedItem['type'],
    })
  );

  const studentNotes: Record<string, string> = {};
  ((notesRes.data as { student_id: string; note: string }[] | null) || []).forEach((n) => {
    studentNotes[n.student_id] = n.note;
  });

  return {
    currentUser,
    profiles,
    practiceSets,
    questions,
    results,
    submissions,
    notifications,
    activityFeed,
    studentNotes,
  };
}

export function subscribeSupabaseRealtime(onChange: () => void): () => void {
  if (!isSupabaseConfigured()) return () => {};

  const supabase = createClient();
  const channel = supabase
    .channel('jtrain-live-sync')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'student_submissions' },
      () => onChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'sensei_notifications' },
      () => onChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'practice_results' },
      () => onChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'activity_feed' },
      () => onChange()
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export async function pushProfileUpdateToSupabase(profile: Profile) {
  if (!isSupabaseConfigured()) return;
  const supabase = createClient();
  await supabase
    .from('profiles')
    .update({
      full_name: profile.full_name,
      avatar_url: profile.avatar_url,
      avatar_image: profile.avatar_image ?? null,
      bio: profile.bio ?? '',
      kelas: profile.kelas ?? '',
      focus_category: profile.focus_category ?? 'kanji',
      target_jlpt: profile.target_jlpt ?? 'N4',
    })
    .eq('id', profile.id);
}

export async function pushPracticeSubmissionToSupabase(params: {
  result: PracticeResult;
  feed: ActivityFeedItem;
  submission: StudentSubmission | null;
}) {
  if (!isSupabaseConfigured()) return;
  const supabase = createClient();

  await Promise.allSettled([
    supabase.from('practice_results').insert({
      id: params.result.id,
      user_id: params.result.user_id,
      set_id: params.result.set_id,
      category: params.result.category,
      score: params.result.score,
      total_questions: params.result.total_questions,
      correct_answers: params.result.correct_answers,
      time_spent_seconds: params.result.time_spent_seconds,
      is_completed: params.result.is_completed,
      set_title: params.result.set_title,
      completed_at: params.result.completed_at,
    }),
    supabase.from('activity_feed').insert({
      id: params.feed.id,
      user_id: params.feed.user_id,
      user_name: params.feed.user_name,
      user_avatar: params.feed.user_avatar,
      category: params.feed.category,
      title: params.feed.title,
      score: params.feed.score,
      type: params.feed.type,
      timestamp: params.feed.timestamp,
    }),
    params.submission
      ? supabase.from('student_submissions').insert({
          id: params.submission.id,
          student_id: params.submission.student_id,
          student_name: params.submission.student_name,
          student_avatar: params.submission.student_avatar,
          student_avatar_image: params.submission.student_avatar_image ?? null,
          student_nisn: params.submission.student_nisn,
          category: params.submission.category,
          category_label: params.submission.category_label,
          type: params.submission.type,
          title: params.submission.title,
          score: params.submission.score ?? null,
          duration: params.submission.duration ?? null,
          audio_data_url: params.submission.audio_data_url ?? null,
          image_data_url: params.submission.image_data_url ?? null,
          checklist_summary: params.submission.checklist_summary ?? null,
          status: 'pending',
          submitted_at: params.submission.submitted_at,
        })
      : Promise.resolve(),
  ]);
}

export async function pushSenseiReviewToSupabase(params: {
  submissionId: string;
  status: 'verified' | 'revision';
  feedback: string;
  reviewedBy: string;
  reviewedAt: string;
  notification: SenseiResponseNotification;
  feed: ActivityFeedItem;
}) {
  if (!isSupabaseConfigured()) return;
  const supabase = createClient();

  await Promise.allSettled([
    supabase
      .from('student_submissions')
      .update({
        status: params.status,
        sensei_feedback: params.feedback,
        reviewed_by: params.reviewedBy,
        reviewed_at: params.reviewedAt,
      })
      .eq('id', params.submissionId),
    supabase.from('sensei_notifications').insert({
      id: params.notification.id,
      student_id: params.notification.student_id,
      sensei_name: params.notification.sensei_name,
      category: params.notification.category,
      category_label: params.notification.category_label,
      submission_title: params.notification.submission_title,
      status: params.notification.status,
      message: params.notification.message,
      is_read: false,
      created_at: params.notification.created_at,
    }),
    supabase.from('activity_feed').insert({
      id: params.feed.id,
      user_id: params.feed.user_id,
      user_name: params.feed.user_name,
      user_avatar: params.feed.user_avatar,
      category: params.feed.category,
      title: params.feed.title,
      score: null,
      type: params.feed.type,
      timestamp: params.feed.timestamp,
    }),
  ]);
}

export async function pushSenseiNoteToSupabase(params: {
  studentId: string;
  note: string;
  updatedBy: string;
  notification: SenseiResponseNotification;
}) {
  if (!isSupabaseConfigured()) return;
  const supabase = createClient();

  await Promise.allSettled([
    supabase.from('student_notes').upsert({
      student_id: params.studentId,
      note: params.note,
      updated_by: params.updatedBy,
      updated_at: new Date().toISOString(),
    }),
    supabase.from('sensei_notifications').insert({
      id: params.notification.id,
      student_id: params.notification.student_id,
      sensei_name: params.notification.sensei_name,
      category: params.notification.category,
      category_label: params.notification.category_label,
      submission_title: params.notification.submission_title,
      status: params.notification.status,
      message: params.notification.message,
      is_read: false,
      created_at: params.notification.created_at,
    }),
  ]);
}

export async function pushMarkNotificationReadToSupabase(notifId: string) {
  if (!isSupabaseConfigured()) return;
  const supabase = createClient();
  await supabase.from('sensei_notifications').update({ is_read: true }).eq('id', notifId);
}

export async function pushMarkAllNotificationsReadToSupabase(studentId: string) {
  if (!isSupabaseConfigured()) return;
  const supabase = createClient();
  await supabase
    .from('sensei_notifications')
    .update({ is_read: true })
    .eq('student_id', studentId)
    .eq('is_read', false);
}

export async function signOutFromSupabase() {
  if (!isSupabaseConfigured()) return;
  const supabase = createClient();
  await supabase.auth.signOut();
}
