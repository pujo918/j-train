-- ============================================================================
-- J-TRAIN (MAN 1 PASURUAN) — PRODUCTION SUPABASE SCHEMA & SECURITY (RLS)
-- Jalankan seluruh script ini di Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

-- 1. EXTENSIONS
create extension if not exists "pgcrypto";

-- 2. TABLES
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nisn text unique,
  email text unique,
  full_name text not null,
  role text not null default 'siswa' check (role in ('siswa', 'sensei')),
  avatar_url text,
  avatar_image text,
  bio text default '',
  kelas text default '',
  focus_category text default 'kanji' check (
    focus_category in ('kanji', 'cerdas_cermat', 'kikikakitori', 'rodoku', 'seiyu', 'shodou')
  ),
  target_jlpt text default 'N4' check (target_jlpt in ('N5', 'N4', 'N3')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.practice_sets (
  id text primary key,
  category text not null check (
    category in ('kanji', 'cerdas_cermat', 'kikikakitori', 'rodoku', 'seiyu', 'shodou')
  ),
  title text not null,
  description text default '',
  difficulty_level text not null default 'Menengah (N4)',
  duration_minutes int not null default 10 check (duration_minutes >= 0),
  audio_reference_url text,
  script_content text,
  is_published boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  questions_count int not null default 0,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.questions (
  id text primary key,
  set_id text not null references public.practice_sets(id) on delete cascade,
  question_text text not null,
  audio_url text,
  image_url text,
  options jsonb not null default '[]'::jsonb,
  correct_key text not null,
  explanation text,
  order_index int not null default 0,
  metadata jsonb default '{}'::jsonb
);

create table if not exists public.practice_results (
  id text primary key default ('res-' || extract(epoch from now())::bigint::text || '-' || substr(md5(random()::text), 1, 6)),
  user_id uuid not null references public.profiles(id) on delete cascade,
  set_id text not null,
  category text not null check (
    category in ('kanji', 'cerdas_cermat', 'kikikakitori', 'rodoku', 'seiyu', 'shodou')
  ),
  score numeric(5,2) check (score is null or (score >= 0 and score <= 100)),
  total_questions int not null default 0 check (total_questions >= 0),
  correct_answers int not null default 0 check (correct_answers >= 0),
  time_spent_seconds int not null default 0 check (time_spent_seconds >= 0),
  is_completed boolean not null default true,
  set_title text,
  completed_at timestamptz not null default now()
);

create table if not exists public.student_submissions (
  id text primary key default ('sub-' || extract(epoch from now())::bigint::text || '-' || substr(md5(random()::text), 1, 6)),
  student_id uuid not null references public.profiles(id) on delete cascade,
  student_name text not null,
  student_avatar text default 'S',
  student_avatar_image text,
  student_nisn text default '-',
  category text not null check (
    category in ('kanji', 'cerdas_cermat', 'kikikakitori', 'rodoku', 'seiyu', 'shodou')
  ),
  category_label text not null,
  type text not null check (type in ('audio', 'photo', 'quiz')),
  title text not null,
  score numeric(5,2) check (score is null or (score >= 0 and score <= 100)),
  duration text,
  audio_data_url text,
  image_data_url text,
  checklist_summary text,
  status text not null default 'pending' check (status in ('pending', 'verified', 'revision')),
  sensei_feedback text,
  reviewed_by text,
  reviewed_at timestamptz,
  submitted_at timestamptz not null default now()
);

create table if not exists public.sensei_notifications (
  id text primary key default ('notif-' || extract(epoch from now())::bigint::text || '-' || substr(md5(random()::text), 1, 6)),
  student_id uuid not null references public.profiles(id) on delete cascade,
  sensei_name text not null,
  category text not null check (
    category in ('kanji', 'cerdas_cermat', 'kikikakitori', 'rodoku', 'seiyu', 'shodou')
  ),
  category_label text not null,
  submission_title text not null,
  status text not null check (status in ('verified', 'revision', 'note')),
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.activity_feed (
  id text primary key default ('act-' || extract(epoch from now())::bigint::text || '-' || substr(md5(random()::text), 1, 6)),
  user_id uuid not null references public.profiles(id) on delete cascade,
  user_name text not null,
  user_avatar text,
  category text not null check (
    category in ('kanji', 'cerdas_cermat', 'kikikakitori', 'rodoku', 'seiyu', 'shodou')
  ),
  title text not null,
  score numeric(5,2),
  type text not null check (type in ('quiz_completed', 'practice_opened', 'voice_practiced')),
  timestamp timestamptz not null default now()
);

create table if not exists public.student_notes (
  student_id uuid primary key references public.profiles(id) on delete cascade,
  note text not null default '',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Indexes for fast queries
create index if not exists idx_results_user on public.practice_results(user_id, completed_at desc);
create index if not exists idx_submissions_student on public.student_submissions(student_id, submitted_at desc);
create index if not exists idx_submissions_status on public.student_submissions(status, submitted_at desc);
create index if not exists idx_notifications_student on public.sensei_notifications(student_id, is_read, created_at desc);
create index if not exists idx_activity_timestamp on public.activity_feed(timestamp desc);

-- 3. SECURITY HELPERS & ANTI-PRIVILEGE-ESCALATION TRIGGERS
-- ----------------------------------------------------------------------------
create or replace function public.is_sensei()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'sensei'
  );
$$;

-- Prevent students from escalating their own role or changing their verified NISN/email
create or replace function public.prevent_profile_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_sensei() and auth.uid() is not null then
    if new.role is distinct from old.role then
      raise exception 'Forbidden: tidak diizinkan mengubah role akun.';
    end if;
    if new.nisn is distinct from old.nisn then
      raise exception 'Forbidden: NISN hanya dapat diubah oleh Sensei/Admin.';
    end if;
    if new.email is distinct from old.email then
      raise exception 'Forbidden: Email akun hanya dapat diubah oleh Sensei/Admin.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_prevent_profile_escalation on public.profiles;
create trigger trg_prevent_profile_escalation
  before update on public.profiles
  for each row execute function public.prevent_profile_privilege_escalation();

-- Auto-create profile row when a new Auth user is created
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role, nisn, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'role', 'siswa'),
    new.raw_user_meta_data->>'nisn',
    upper(substr(coalesce(new.raw_user_meta_data->>'full_name', new.email), 1, 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- 4. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.practice_sets enable row level security;
alter table public.questions enable row level security;
alter table public.practice_results enable row level security;
alter table public.student_submissions enable row level security;
alter table public.sensei_notifications enable row level security;
alter table public.activity_feed enable row level security;
alter table public.student_notes enable row level security;

-- PROFILES
drop policy if exists "profiles_select_self_or_sensei" on public.profiles;
create policy "profiles_select_self_or_sensei" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_sensei());

drop policy if exists "profiles_update_self_or_sensei" on public.profiles;
create policy "profiles_update_self_or_sensei" on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_sensei())
  with check (id = auth.uid() or public.is_sensei());

-- PRACTICE SETS
drop policy if exists "practice_sets_read" on public.practice_sets;
create policy "practice_sets_read" on public.practice_sets
  for select to authenticated
  using (is_published = true or public.is_sensei());

drop policy if exists "practice_sets_sensei_write" on public.practice_sets;
create policy "practice_sets_sensei_write" on public.practice_sets
  for all to authenticated
  using (public.is_sensei())
  with check (public.is_sensei());

-- QUESTIONS
drop policy if exists "questions_read" on public.questions;
create policy "questions_read" on public.questions
  for select to authenticated
  using (
    public.is_sensei() or exists (
      select 1 from public.practice_sets ps
      where ps.id = questions.set_id and ps.is_published = true
    )
  );

drop policy if exists "questions_sensei_write" on public.questions;
create policy "questions_sensei_write" on public.questions
  for all to authenticated
  using (public.is_sensei())
  with check (public.is_sensei());

-- PRACTICE RESULTS (Immutable for students; Sensei can view all)
drop policy if exists "results_select_own_or_sensei" on public.practice_results;
create policy "results_select_own_or_sensei" on public.practice_results
  for select to authenticated
  using (user_id = auth.uid() or public.is_sensei());

drop policy if exists "results_insert_own" on public.practice_results;
create policy "results_insert_own" on public.practice_results
  for insert to authenticated
  with check (user_id = auth.uid());

-- STUDENT SUBMISSIONS (Students can only submit pending; only Sensei can verify/review)
drop policy if exists "submissions_select_own_or_sensei" on public.student_submissions;
create policy "submissions_select_own_or_sensei" on public.student_submissions
  for select to authenticated
  using (student_id = auth.uid() or public.is_sensei());

drop policy if exists "submissions_insert_own" on public.student_submissions;
create policy "submissions_insert_own" on public.student_submissions
  for insert to authenticated
  with check (student_id = auth.uid() and status = 'pending');

drop policy if exists "submissions_sensei_review" on public.student_submissions;
create policy "submissions_sensei_review" on public.student_submissions
  for update to authenticated
  using (public.is_sensei())
  with check (public.is_sensei());

-- SENSEI NOTIFICATIONS (Only Sensei creates; Student reads & marks read own)
drop policy if exists "notifications_select_own_or_sensei" on public.sensei_notifications;
create policy "notifications_select_own_or_sensei" on public.sensei_notifications
  for select to authenticated
  using (student_id = auth.uid() or public.is_sensei());

drop policy if exists "notifications_sensei_insert" on public.sensei_notifications;
create policy "notifications_sensei_insert" on public.sensei_notifications
  for insert to authenticated
  with check (public.is_sensei());

drop policy if exists "notifications_student_mark_read" on public.sensei_notifications;
create policy "notifications_student_mark_read" on public.sensei_notifications
  for update to authenticated
  using (student_id = auth.uid() or public.is_sensei())
  with check (student_id = auth.uid() or public.is_sensei());

-- ACTIVITY FEED
drop policy if exists "activity_select_own_or_sensei" on public.activity_feed;
create policy "activity_select_own_or_sensei" on public.activity_feed
  for select to authenticated
  using (user_id = auth.uid() or public.is_sensei());

drop policy if exists "activity_insert_self" on public.activity_feed;
create policy "activity_insert_self" on public.activity_feed
  for insert to authenticated
  with check (user_id = auth.uid());

-- STUDENT NOTES (Sensei manages coaching notes)
drop policy if exists "notes_sensei_all" on public.student_notes;
create policy "notes_sensei_all" on public.student_notes
  for all to authenticated
  using (public.is_sensei())
  with check (public.is_sensei());

-- 5. STORAGE BUCKETS & POLICIES (Max 2MB avatars, Max 5MB audio/shodou)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('submissions', 'submissions', false, 5242880, array['audio/webm', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read" on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists "avatars_user_upload_own_folder" on storage.objects;
create policy "avatars_user_upload_own_folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_user_update_own_folder" on storage.objects;
create policy "avatars_user_update_own_folder" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "submissions_upload_own_folder" on storage.objects;
create policy "submissions_upload_own_folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'submissions' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "submissions_read_own_or_sensei" on storage.objects;
create policy "submissions_read_own_or_sensei" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'submissions' and (
      (storage.foldername(name))[1] = auth.uid()::text or public.is_sensei()
    )
  );

-- 6. REALTIME PUBLICATION (Live Siswa <-> Sensei Sync)
-- ----------------------------------------------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.student_submissions;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.sensei_notifications;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.practice_results;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.activity_feed;
exception when duplicate_object then null;
end $$;
