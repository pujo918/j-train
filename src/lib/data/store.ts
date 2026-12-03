import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  Profile,
  PracticeSet,
  Question,
  PracticeResult,
  ActivityFeedItem,
  StudentAnalyticsSummary,
  CompetitionCategory,
  ReadinessStatus,
  StudentSubmission,
  SenseiResponseNotification,
} from '@/types';
import {
  INITIAL_PROFILES,
  INITIAL_PRACTICE_SETS,
  INITIAL_QUESTIONS,
  INITIAL_PRACTICE_RESULTS,
  INITIAL_ACTIVITY_FEED,
} from './mockData';
import {
  fetchAllFromSupabase,
  pushProfileUpdateToSupabase,
  pushPracticeSubmissionToSupabase,
  pushSenseiReviewToSupabase,
  pushSenseiNoteToSupabase,
  pushMarkNotificationReadToSupabase,
  pushMarkAllNotificationsReadToSupabase,
  signOutFromSupabase,
} from '@/lib/supabase/sync';

const CATEGORY_LABELS: Record<CompetitionCategory, string> = {
  kanji: 'Kanji',
  cerdas_cermat: 'Cerdas Cermat',
  kikikakitori: 'Kikikakitori',
  rodoku: 'Rodoku',
  seiyu: 'Seiyu',
  shodou: 'Shodou',
};

export interface AuthResult {
  ok: boolean;
  error?: string;
  user?: Profile;
}

interface AppState {
  isAuthenticated: boolean;
  currentUser: Profile;
  profiles: Profile[];
  practiceSets: PracticeSet[];
  questions: Question[];
  results: PracticeResult[];
  activityFeed: ActivityFeedItem[];
  submissions: StudentSubmission[];
  notifications: SenseiResponseNotification[];
  studentNotes: Record<string, string>;
  targetCompetitionDate: string; // YYYY-MM-DD
  setTargetCompetitionDate: (date: string) => void;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
  toggleTheme: () => void;

  // Auth Actions (Validated NISN for Siswa, Validated Email for Sensei)
  loginWithNisn: (nisn: string, password: string) => AuthResult;
  loginWithSenseiEmail: (email: string, password: string) => AuthResult;
  setAuthenticatedProfile: (profile: Profile) => void;
  hydrateFromSupabase: () => Promise<boolean>;
  logout: () => void;
  switchUser: (userId: string) => void;
  updateCurrentUserProfile: (data: Partial<Profile>) => void;

  // Practice Sets & Questions (Sensei CRUD)
  addPracticeSet: (data: Omit<PracticeSet, 'id' | 'created_at'>) => string;
  updatePracticeSet: (id: string, data: Partial<PracticeSet>) => void;
  togglePublishPracticeSet: (id: string) => void;
  deletePracticeSet: (id: string) => void;

  addQuestion: (data: Omit<Question, 'id'>) => string;
  updateQuestion: (id: string, data: Partial<Question>) => void;
  deleteQuestion: (id: string) => void;
  importQuestionsBatch: (setId: string, items: Omit<Question, 'id'>[]) => number;

  // Live Siswa -> Sensei Submissions & Practice Results
  submitPracticeResult: (data: {
    set_id: string;
    category: CompetitionCategory;
    score: number | null;
    total_questions: number;
    correct_answers: number;
    time_spent_seconds: number;
    set_title: string;
    type?: 'quiz_completed' | 'voice_practiced' | 'practice_opened';
    audio_data_url?: string;
    image_data_url?: string;
    checklist_summary?: string;
  }) => PracticeResult;

  // Live Sensei -> Siswa Review & Coaching Responses
  reviewSubmission: (
    submissionId: string,
    status: 'verified' | 'revision',
    feedbackMessage?: string
  ) => void;
  sendSenseiNoteToStudent: (
    studentId: string,
    message: string,
    category?: CompetitionCategory
  ) => void;
  markNotificationRead: (notifId: string) => void;
  markAllNotificationsRead: (studentId: string) => void;
  resetAllLocalProgress: () => void;

  // Analytics Helpers
  getStudentAnalytics: () => StudentAnalyticsSummary[];
  getStudentById: (userId: string) => Profile | undefined;
  getResultsForUser: (userId: string) => PracticeResult[];
  getRecentResults: (limit?: number) => PracticeResult[];
  getUnreadNotificationsCount: (userId: string) => number;
}

export const STORE_STORAGE_KEY = 'jtrain_app_store_v3_clean';

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      isAuthenticated: false,
      currentUser: INITIAL_PROFILES[0],
      profiles: INITIAL_PROFILES,
      practiceSets: INITIAL_PRACTICE_SETS,
      questions: INITIAL_QUESTIONS,
      results: INITIAL_PRACTICE_RESULTS,
      activityFeed: INITIAL_ACTIVITY_FEED,
      submissions: [],
      notifications: [],
      studentNotes: {},
      targetCompetitionDate: '2026-10-28',
      theme: 'light',

      setTheme: (theme: 'light' | 'dark') => {
        set({ theme });
      },

      toggleTheme: () => {
        set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' }));
      },

      setTargetCompetitionDate: (date: string) => {
        set({ targetCompetitionDate: date });
      },

      loginWithNisn: (rawNisn: string, password: string): AuthResult => {
        const cleanNisn = rawNisn.replace(/\s+/g, '').trim();
        if (!/^\d{10}$/.test(cleanNisn)) {
          return {
            ok: false,
            error: 'Format NISN tidak valid. NISN harus terdiri dari tepat 10 digit angka.',
          };
        }
        if (!password || password.trim().length < 4) {
          return {
            ok: false,
            error: 'Kata sandi minimal 4 karakter.',
          };
        }
        const student = get().profiles.find(
          (p) => p.role === 'siswa' && p.nisn === cleanNisn
        );
        if (!student) {
          return {
            ok: false,
            error: `NISN "${cleanNisn}" tidak terdaftar dalam kontingen MAN 1 Pasuruan. Periksa kembali NISN Anda atau hubungi Sensei Pembina.`,
          };
        }
        set({ currentUser: student, isAuthenticated: true });
        return { ok: true, user: student };
      },

      loginWithSenseiEmail: (rawEmail: string, password: string): AuthResult => {
        const cleanEmail = rawEmail.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          return {
            ok: false,
            error: 'Format email tidak valid. Masukkan alamat email Sensei yang benar.',
          };
        }
        if (!password || password.trim().length < 4) {
          return {
            ok: false,
            error: 'Kata sandi minimal 4 karakter.',
          };
        }
        const sensei = get().profiles.find(
          (p) => p.role === 'sensei' && (p.email || '').toLowerCase() === cleanEmail
        );
        if (!sensei) {
          return {
            ok: false,
            error: `Email "${cleanEmail}" tidak terdaftar sebagai akun Sensei Pembina.`,
          };
        }
        set({ currentUser: sensei, isAuthenticated: true });
        return { ok: true, user: sensei };
      },

      setAuthenticatedProfile: (profile: Profile) => {
        set((state) => {
          const exists = state.profiles.some((p) => p.id === profile.id);
          return {
            currentUser: profile,
            isAuthenticated: true,
            profiles: exists
              ? state.profiles.map((p) => (p.id === profile.id ? profile : p))
              : [...state.profiles, profile],
          };
        });
      },

      hydrateFromSupabase: async () => {
        const data = await fetchAllFromSupabase();
        if (!data || !data.currentUser) return false;
        set((state) => ({
          isAuthenticated: true,
          currentUser: data.currentUser!,
          profiles: data.profiles.length > 0 ? data.profiles : state.profiles,
          practiceSets:
            data.practiceSets.length > 0 ? data.practiceSets : state.practiceSets,
          questions: data.questions.length > 0 ? data.questions : state.questions,
          results: data.results,
          submissions: data.submissions,
          notifications: data.notifications,
          activityFeed: data.activityFeed,
          studentNotes: data.studentNotes,
        }));
        return true;
      },

      logout: () => {
        void signOutFromSupabase();
        set({ isAuthenticated: false });
      },

      switchUser: (userId: string) => {
        const profile = get().profiles.find((p) => p.id === userId);
        if (profile) {
          set({ currentUser: profile, isAuthenticated: true });
        }
      },

      updateCurrentUserProfile: (data: Partial<Profile>) => {
        const { currentUser, profiles, submissions } = get();
        const nextName = data.full_name?.trim() || currentUser.full_name;
        const nextInitial = nextName.charAt(0).toUpperCase() || currentUser.avatar_url || 'U';
        const updatedUser: Profile = {
          ...currentUser,
          ...data,
          full_name: nextName,
          avatar_url: data.avatar_url || nextInitial,
          updated_at: new Date().toISOString(),
        };
        const updatedProfiles = profiles.map((p) =>
          p.id === updatedUser.id ? updatedUser : p
        );
        // Keep student display name & avatar in sync across live submissions
        const updatedSubmissions = submissions.map((s) =>
          s.student_id === updatedUser.id
            ? {
                ...s,
                student_name: updatedUser.full_name,
                student_avatar: updatedUser.avatar_url || nextInitial,
                student_avatar_image: updatedUser.avatar_image,
              }
            : s
        );
        set({
          currentUser: updatedUser,
          profiles: updatedProfiles,
          submissions: updatedSubmissions,
        });
        void pushProfileUpdateToSupabase(updatedUser);
      },

      addPracticeSet: (data) => {
        const newId = `set-${Date.now()}`;
        const newSet: PracticeSet = {
          ...data,
          id: newId,
          created_at: new Date().toISOString(),
          created_by: get().currentUser.id,
          questions_count: 0,
        };
        set((state) => ({
          practiceSets: [newSet, ...state.practiceSets],
          activityFeed: [
            {
              id: `act-${Date.now()}`,
              user_id: get().currentUser.id,
              user_name: get().currentUser.full_name,
              user_avatar: get().currentUser.avatar_url || get().currentUser.full_name[0],
              category: newSet.category,
              title: `Mempublikasikan paket baru: ${newSet.title}`,
              time_ago: 'Baru saja',
              timestamp: new Date().toISOString(),
              type: 'practice_opened',
            },
            ...state.activityFeed.slice(0, 39),
          ],
        }));
        return newId;
      },

      updatePracticeSet: (id, data) => {
        set((state) => ({
          practiceSets: state.practiceSets.map((s) => (s.id === id ? { ...s, ...data } : s)),
        }));
      },

      togglePublishPracticeSet: (id) => {
        set((state) => ({
          practiceSets: state.practiceSets.map((s) =>
            s.id === id ? { ...s, is_published: !s.is_published } : s
          ),
        }));
      },

      deletePracticeSet: (id) => {
        set((state) => ({
          practiceSets: state.practiceSets.filter((s) => s.id !== id),
          questions: state.questions.filter((q) => q.set_id !== id),
        }));
      },

      addQuestion: (data) => {
        const newId = `q-${Date.now()}`;
        const newQ: Question = {
          ...data,
          id: newId,
        };
        set((state) => ({
          questions: [...state.questions, newQ],
          practiceSets: state.practiceSets.map((s) =>
            s.id === data.set_id
              ? { ...s, questions_count: (s.questions_count || 0) + 1 }
              : s
          ),
        }));
        return newId;
      },

      updateQuestion: (id, data) => {
        set((state) => ({
          questions: state.questions.map((q) => (q.id === id ? { ...q, ...data } : q)),
        }));
      },

      deleteQuestion: (id) => {
        const question = get().questions.find((q) => q.id === id);
        if (!question) return;
        set((state) => ({
          questions: state.questions.filter((q) => q.id !== id),
          practiceSets: state.practiceSets.map((s) =>
            s.id === question.set_id
              ? { ...s, questions_count: Math.max(0, (s.questions_count || 1) - 1) }
              : s
          ),
        }));
      },

      importQuestionsBatch: (setId, items) => {
        if (!items.length) return 0;
        const newQuestions: Question[] = items.map((item, idx) => ({
          ...item,
          id: `q-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
          set_id: setId,
        }));

        set((state) => ({
          questions: [...state.questions, ...newQuestions],
          practiceSets: state.practiceSets.map((s) =>
            s.id === setId
              ? { ...s, questions_count: (s.questions_count || 0) + newQuestions.length }
              : s
          ),
        }));

        return newQuestions.length;
      },

      submitPracticeResult: ({
        set_id,
        category,
        score,
        total_questions,
        correct_answers,
        time_spent_seconds,
        set_title,
        type = 'quiz_completed',
        audio_data_url,
        image_data_url,
        checklist_summary,
      }) => {
        const { currentUser } = get();
        const nowIso = new Date().toISOString();
        const newResult: PracticeResult = {
          id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          user_id: currentUser.id,
          set_id,
          category,
          score,
          total_questions,
          correct_answers,
          time_spent_seconds,
          is_completed: true,
          completed_at: nowIso,
          set_title,
        };

        const newFeedItem: ActivityFeedItem = {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          user_id: currentUser.id,
          user_name: currentUser.full_name,
          user_avatar: currentUser.avatar_url || currentUser.full_name[0],
          category,
          title: set_title,
          score,
          timestamp: nowIso,
          time_ago: 'Baru saja',
          type,
        };

        // Create a live Sensei Inbox submission for performance/work categories (Rodoku, Seiyu, Shodou)
        const shouldCreateSubmission =
          currentUser.role === 'siswa' &&
          (category === 'rodoku' ||
            category === 'seiyu' ||
            category === 'shodou' ||
            Boolean(audio_data_url) ||
            Boolean(image_data_url));

        const mins = Math.floor((time_spent_seconds || 0) / 60);
        const secs = Math.round((time_spent_seconds || 0) % 60);
        const durationFormatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

        const newSubmission: StudentSubmission | null = shouldCreateSubmission
          ? {
              id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              student_id: currentUser.id,
              student_name: currentUser.full_name,
              student_avatar: currentUser.avatar_url || currentUser.full_name[0],
              student_avatar_image: currentUser.avatar_image,
              student_nisn: currentUser.nisn || '-',
              category,
              category_label: CATEGORY_LABELS[category] || category,
              type: category === 'shodou' ? 'photo' : 'audio',
              title: set_title,
              score,
              duration: durationFormatted,
              audio_data_url,
              image_data_url,
              checklist_summary,
              submitted_at: nowIso,
              status: 'pending',
            }
          : null;

        set((state) => ({
          results: [newResult, ...state.results],
          activityFeed: [newFeedItem, ...state.activityFeed.slice(0, 39)],
          submissions: newSubmission
            ? [newSubmission, ...state.submissions]
            : state.submissions,
        }));

        void pushPracticeSubmissionToSupabase({
          result: newResult,
          feed: newFeedItem,
          submission: newSubmission,
        });

        return newResult;
      },

      reviewSubmission: (submissionId, status, feedbackMessage) => {
        const { currentUser, submissions } = get();
        const target = submissions.find((s) => s.id === submissionId);
        if (!target) return;

        const nowIso = new Date().toISOString();
        const defaultMsg =
          status === 'verified'
            ? 'Karya dan latihanmu sudah diverifikasi Sensei. Bagus, pertahankan dan lanjut ke materi berikutnya!'
            : 'Perlu sedikit perbaikan. Cek kembali pelafalan, tempo, atau kerapian karya lalu kirim ulang ya.';
        const finalMessage = feedbackMessage?.trim() || defaultMsg;

        const newNotif: SenseiResponseNotification = {
          id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          student_id: target.student_id,
          sensei_name: currentUser.full_name,
          category: target.category,
          category_label: target.category_label,
          submission_title: target.title,
          status,
          message: finalMessage,
          created_at: nowIso,
          is_read: false,
        };

        const reviewFeedItem: ActivityFeedItem = {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          user_id: currentUser.id,
          user_name: currentUser.full_name,
          user_avatar: currentUser.avatar_url || 'N',
          category: target.category,
          title:
            status === 'verified'
              ? `Menyetujui karya ${target.student_name}: ${target.title}`
              : `Memberi catatan revisi untuk ${target.student_name}: ${target.title}`,
          score: null,
          timestamp: nowIso,
          time_ago: 'Baru saja',
          type: 'practice_opened',
        };

        set((state) => ({
          submissions: state.submissions.map((s) =>
            s.id === submissionId
              ? {
                  ...s,
                  status,
                  sensei_feedback: finalMessage,
                  reviewed_at: nowIso,
                  reviewed_by: currentUser.full_name,
                }
              : s
          ),
          notifications: [newNotif, ...state.notifications],
          activityFeed: [reviewFeedItem, ...state.activityFeed.slice(0, 39)],
        }));

        void pushSenseiReviewToSupabase({
          submissionId,
          status,
          feedback: finalMessage,
          reviewedBy: currentUser.full_name,
          reviewedAt: nowIso,
          notification: newNotif,
          feed: reviewFeedItem,
        });
      },

      sendSenseiNoteToStudent: (studentId, message, category = 'kanji') => {
        const { currentUser } = get();
        const trimmed = message.trim();
        if (!trimmed) return;
        const nowIso = new Date().toISOString();

        const newNotif: SenseiResponseNotification = {
          id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          student_id: studentId,
          sensei_name: currentUser.full_name,
          category,
          category_label: CATEGORY_LABELS[category] || 'Pembinaan',
          submission_title: 'Catatan Pembinaan Personal',
          status: 'note',
          message: trimmed,
          created_at: nowIso,
          is_read: false,
        };

        set((state) => ({
          studentNotes: {
            ...state.studentNotes,
            [studentId]: trimmed,
          },
          notifications: [newNotif, ...state.notifications],
        }));

        void pushSenseiNoteToSupabase({
          studentId,
          note: trimmed,
          updatedBy: currentUser.id,
          notification: newNotif,
        });
      },

      markNotificationRead: (notifId) => {
        set((state) => ({
          notifications: state.notifications.map((n) =>
            n.id === notifId ? { ...n, is_read: true } : n
          ),
        }));
        void pushMarkNotificationReadToSupabase(notifId);
      },

      markAllNotificationsRead: (studentId) => {
        set((state) => ({
          notifications: state.notifications.map((n) =>
            n.student_id === studentId ? { ...n, is_read: true } : n
          ),
        }));
        void pushMarkAllNotificationsReadToSupabase(studentId);
      },

      resetAllLocalProgress: () => {
        set({
          results: [],
          activityFeed: [],
          submissions: [],
          notifications: [],
          studentNotes: {},
        });
      },

      getStudentAnalytics: () => {
        const { profiles, results } = get();
        const students = profiles.filter((p) => p.role === 'siswa');

        return students.map((student) => {
          const studentResults = results.filter((r) => r.user_id === student.id);
          const scoredResults = studentResults.filter((r) => r.score !== null);

          const totalSessions = studentResults.length;
          const avgScore =
            scoredResults.length > 0
              ? Math.round(
                  (scoredResults.reduce((sum, r) => sum + (r.score || 0), 0) /
                    scoredResults.length) *
                    10
                ) / 10
              : null;

          const catCount: Record<string, number> = {};
          studentResults.forEach((r) => {
            catCount[r.category] = (catCount[r.category] || 0) + 1;
          });
          let primaryCat: CompetitionCategory = student.focus_category || 'kanji';
          let maxCount = 0;
          for (const [cat, count] of Object.entries(catCount)) {
            if (count > maxCount) {
              maxCount = count;
              primaryCat = cat as CompetitionCategory;
            }
          }

          let readiness: ReadinessStatus = 'Berkembang';
          if (avgScore !== null) {
            if (avgScore >= 80) readiness = 'Siap Lomba';
            else if (avgScore >= 65) readiness = 'Berkembang';
            else readiness = 'Butuh Bimbingan';
          }

          const sortedResults = [...studentResults].sort(
            (a, b) =>
              new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime()
          );

          const lastActive =
            sortedResults.length > 0 ? sortedResults[0].completed_at : student.created_at;

          return {
            user_id: student.id,
            full_name: student.full_name,
            nisn: student.nisn || '-',
            avatar_url: student.avatar_url,
            total_sessions_completed: totalSessions,
            average_score: avgScore,
            last_active_at: lastActive,
            primary_focus_category: primaryCat,
            readiness_status: readiness,
          };
        });
      },

      getStudentById: (userId: string) => {
        return get().profiles.find((p) => p.id === userId);
      },

      getResultsForUser: (userId: string) => {
        return get()
          .results.filter((r) => r.user_id === userId)
          .sort(
            (a, b) =>
              new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime()
          );
      },

      getRecentResults: (limit = 10) => {
        return [...get().results]
          .sort(
            (a, b) =>
              new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime()
          )
          .slice(0, limit);
      },

      getUnreadNotificationsCount: (userId: string) => {
        return get().notifications.filter(
          (n) => n.student_id === userId && !n.is_read
        ).length;
      },
    }),
    {
      name: STORE_STORAGE_KEY,
    }
  )
);

// Cross-tab live synchronization so Siswa <-> Sensei responses appear instantly across open browser tabs!
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === STORE_STORAGE_KEY && e.newValue) {
      useAppStore.persist.rehydrate();
    }
  });
}
