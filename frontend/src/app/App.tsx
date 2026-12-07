import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { FeedbackHost } from '@/features/feedback/FeedbackDialog';
import { PlanContactHost } from '@/features/plans/PlanContact';
import { ReturnNudgeHost } from '@/features/nudges/components/ReturnNudgeHost';
import { onOpenPlans } from '@/features/plans/lib/plans';
import { askConfirm, ConfirmHost } from '@/shared/components/ConfirmDialog';
import { PREVIEW_TARGET, hasChosenGoal, shownGoal } from '@/features/today/lib/goalSetup';
import { logAppOpen, logMilestone } from '@/shared/analytics/milestones';
import { hasSeenWelcome } from '@/features/today/lib/welcome';
import { FirstVisit } from '@/features/entry/components/FirstVisit';
import { firstVisitEnabled, isNewVisitor, takeDemoParam } from '@/features/entry/lib/entry';
import { generateUUID } from '@/shared/domain/uuid';
import { RdSidebar } from '@/app/components/RdSidebar';
import { TodayPage } from '@/features/today/components/TodayPage';
import { dueWords, rateWord, withWordInfo, type ReviewWord } from '@/features/mistakes/lib/vocabReview';
import { answerTwin } from '@/features/twins/lib/twins';
import { buildSessionQueue, type SessionItem } from '@/features/twins/lib/session';
import { useTwinFiller } from '@/features/twins/hooks/useTwinFiller';
import { emptyInfo, fetchWordInfo } from '@/features/mistakes/services/wordInfo';
import { apiAvailable } from '@/shared/api/api';
import { computeBadges } from '@/features/awards/lib/badges';
import { badgeValues, computeTierBadges, loadBest, unseenTiers } from '@/features/awards/lib/badgeTiers';
import { socLook } from '@/features/awards/lib/outfit';
import { MISTAKE_BATCH_CAP, todayReviewPlan, type TodayTask } from '@/features/today/lib/todayTasks';
import { extraStudyDates } from '@/features/today/lib/habits';
import { addSuggestion } from '@/features/today/lib/suggestedTasks';
import { deriveStreakWithExtras } from '@/shared/domain/streakWeek';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { PhoneNav, PhoneShellContext } from '@/app/components/phone';
import { TodayPhone } from '@/features/today/components/TodayPhone';
import { StreakCelebration } from '@/app/components/StreakChip';
import { actualStudyDates } from '@/shared/domain/streak';
import { describeSync } from '@/features/account/lib/syncStatus';
import { clearTimer, readTimer } from '@/features/pacing/services/pacingStorage';
import { PRESETS, supportedMode } from '@/features/pacing/lib/pacingModel';
import { useCloudAccount } from '@/features/account/hooks/useCloudAccount';
import { useRouteTab } from '@/app/routing/useRouteTab';
import { takeSignInParam } from '@/app/routing/routes';
import { getActiveAccountId, OWNER_CHANGED_WRITE_EVENT, readDataBundle, StorageWriteError } from '@/shared/data/dataBundle';
import { ConnectionBanner } from '@/app/components/ConnectionBanner';
import { AiQueueToast } from '@/app/components/AiQueueToast';
import { hasPersonalData } from '@/shared/data/syncMerge';
import { PageScrollCue } from '@/shared/components/ScrollCue';
import { lazyPage, preloadPagesWhenIdle, PageSuspense, QuietSuspense, useEverTrue, mountClosed } from '@/app/lazyPage';

import { 
  loadUserProfile, 
  saveUserProfile, 
  loadStudySessions,
  loadPacingRuns,
  updateStudySessions,
  triggerCelebrationConfetti,
  loadMistakes,
  updateMistakes,
  loadDemoData, 
  resetToCleanSlate,
  loadVocabLog,
  upsertVocabLog,
  recordDailyActivity,
  getTodayDateString 
} from '@/shared/data/storage';
import { StudySession, MistakeEntry, PacingRun, UserProfile, ReadingPartType, SuggestedTask } from '@/shared/types';
import { getDueMistakes, canReview, compareReviewPriority } from '@/features/mistakes/lib/spacedRepetition';
import type { ReviewAnswer } from '@/features/mistakes/lib/spacedRepetition';
import { commitMistakeBatch } from '@/features/mistakes/lib/persistMistakeBatch';
import { applyDraftSync } from '@/features/mistakes/lib/mistakeDrafts';
import { MISTAKES_CHANGED_EVENT } from '@/features/mistakes/services/explanationQueue';
import { gradeLatestMistake, mergeMistakeEdit } from '@/features/mistakes/lib/mistakeUpdates';
import { persistSessionResult } from '@/features/study-sessions/lib/persistSessionResult';
import { undoMistakeDeletion, undoMistakeGrade } from '@/features/mistakes/lib/persistMistakeUndo';
import { AI_SIGN_IN_EVENT } from '@/shared/lib/aiSignIn';
import { GuideContext } from '@/features/guide/GuideContext';
import { adviceEnabled } from '@/features/journey/services/adviceTransport';
import { SocCoatContext } from '@/shared/ui/soc/Soc';
import { socIdentity } from '@/shared/ui/soc/socIdentity';
import { useLeague } from '@/features/league/hooks/useLeague';
import { chipLabel, sidebarLabel } from '@/features/league/lib/league';
// Last, so the capture dialog's styles keep their place after Sổ tay's (D2 opens it on Hôm nay).
import { TodayCapture } from '@/features/today/components/TodayCapture';
import { FullTestIntro } from '@/features/today/components/FullTestIntro';

// Pages and dialogs the first screen does not need load on demand (and are fetched quietly once it is idle).
// Sổ tay and the score form first: "Chụp câu sai" and "Ghi" open them from anywhere (final audit C1).
const NotebookPhone = lazyPage(() => import('@/features/mistakes/components/NotebookPhone').then(m => ({ default: m.NotebookPhone })));
const MistakeNotebookView = lazyPage(() => import('@/features/mistakes/components/MistakeNotebookView').then(m => ({ default: m.MistakeNotebookView })));
const SessionLoggerModal = lazyPage(() => import('@/features/study-sessions/components/SessionLoggerModal').then(m => ({ default: mountClosed(m.SessionLoggerModal) })));
const PlansPage = lazyPage(() => import('@/features/plans/PlansPage').then(m => ({ default: m.PlansPage })));
const JourneyPage = lazyPage(() => import('@/features/journey/components/JourneyPage').then(m => ({ default: m.JourneyPage })));
const PracticePage = lazyPage(() => import('@/features/pacing/components/PracticePage').then(m => ({ default: m.PracticePage })));
const ReviewSession = lazyPage(() => import('@/features/mistakes/components/ReviewSession').then(m => ({ default: m.ReviewSession })));
const TrapSession = lazyPage(() => import('@/features/twins/components/TrapSession').then(m => ({ default: m.TrapSession })));
const WordReviewSession = lazyPage(() => import('@/features/mistakes/components/WordReviewSession').then(m => ({ default: m.WordReviewSession })));
const ProfilePage = lazyPage(() => import('@/features/awards/components/ProfilePage').then(m => ({ default: m.ProfilePage })));
const JourneyPhone = lazyPage(() => import('@/features/journey/components/JourneyPhone').then(m => ({ default: m.JourneyPhone })));
const PracticePhone = lazyPage(() => import('@/features/pacing/components/PracticePhone').then(m => ({ default: m.PracticePhone })));
const ConvertPhone = lazyPage(() => import('@/features/resources/components/ConvertPhone').then(m => ({ default: m.ConvertPhone })));
const ConvertPage = lazyPage(() => import('@/features/resources/components/ConvertPage').then(m => ({ default: m.ConvertPage })));
const SessionResultScreen = lazyPage(() => import('@/features/study-sessions/components/SessionResultScreen').then(m => ({ default: m.SessionResultScreen })));
const SettingsModal = lazyPage(() => import('@/features/account/components/SettingsModal').then(m => ({ default: mountClosed(m.SettingsModal) })));
const TransferChoiceDialog = lazyPage(() => import('@/features/account/components/TransferChoiceDialog').then(m => ({ default: m.TransferChoiceDialog })));
const SignOutWarningDialog = lazyPage(() => import('@/features/account/components/SignOutWarningDialog').then(m => ({ default: m.SignOutWarningDialog })));
const ReviewModal = lazyPage(() => import('@/features/mistakes/components/ReviewModal').then(m => ({ default: m.ReviewModal })));
const AccountPanel = lazyPage(() => import('@/features/account/components/AccountPanel').then(m => ({ default: m.AccountPanel })));
const PacingResultEditor = lazyPage(() => import('@/features/pacing/components/PacingResultEditor').then(m => ({ default: m.PacingResultEditor })));
const AISignInPrompt = lazyPage(() => import('@/features/account/components/AISignInPrompt').then(m => ({ default: m.AISignInPrompt })));
const GuidePage = lazyPage(() => import('@/features/guide/GuidePage').then(m => ({ default: m.GuidePage })));
const RankPage = lazyPage(() => import('@/features/league/components/RankPage').then(m => ({ default: m.RankPage })));

// Read once per page load (before StrictMode re-runs effects): /?dang-nhap asks to open Cài đặt on sign-in.
const OPEN_SIGN_IN = typeof window !== 'undefined' && takeSignInParam();
// /?xem-thu (linked from Giới thiệu) opens the first-visit page straight on the sample cards.
const OPEN_DEMO = typeof window !== 'undefined' && takeDemoParam();

export const App: React.FC = () => {
  // Khởi tạo lazy: đọc bộ nhớ một lần khi mount, không phải ở mỗi lần render
  const isPhone = useMediaQuery('(max-width: 767px)');
  const [profile, setProfile] = useState<UserProfile>(loadUserProfile);
  const [sessions, setSessions] = useState<StudySession[]>(loadStudySessions);
  const [mistakes, setMistakes] = useState<MistakeEntry[]>(loadMistakes);
  const [vocabLog, setVocabLog] = useState(loadVocabLog);
  const [dataVersion, setDataVersion] = useState(0);

  const refreshFromStorage = useCallback(() => {
    setProfile(loadUserProfile());
    setSessions(loadStudySessions());
    setMistakes(loadMistakes());
    setVocabLog(loadVocabLog());
    setDataVersion(value => value + 1);
  }, []);
  const account = useCloudAccount(refreshFromStorage);
  const syncDetail = { waking: account.waking, syncedAt: account.syncedAt, now: account.now };
  const syncView = describeSync(account.available, account.status, syncDetail);
  // "Đã lưu và đồng bộ" shows for two seconds after a save that reached the server.
  const [savedFlash, setSavedFlash] = useState(false);
  useEffect(() => {
    if (!account.savedAt) return;
    setSavedFlash(true);
    const timer = setTimeout(() => setSavedFlash(false), 2200);
    return () => clearTimeout(timer);
  }, [account.savedAt]);
  // Guests who reach for AI get one sign-in prompt; it only appears when signing in is possible.
  const isGuest = account.available && !account.hasAccountSession;
  // Xếp hạng needs a permanent account; guests see the join card asking them to sign in.
  const signedIn = account.hasAccountSession && Boolean(account.email);
  const [aiSignInOpen, setAISignInOpen] = useState(false);
  useEffect(() => {
    if (!isGuest) { setAISignInOpen(false); return; }
    const open = () => setAISignInOpen(true);
    window.addEventListener(AI_SIGN_IN_EVENT, open);
    return () => window.removeEventListener(AI_SIGN_IN_EVENT, open);
  }, [isGuest]);

  // Saves throw StorageWriteError when the account is not connected or storage is full.
  // Handlers do not each catch it, so surface it here instead of failing silently.
  const [writeNotice, setWriteNotice] = useState('');
  useEffect(() => {
    const show = (event: ErrorEvent | PromiseRejectionEvent) => {
      const reason = event instanceof ErrorEvent ? event.error : event.reason;
      if (!(reason instanceof StorageWriteError)) return;
      event.preventDefault();
      setWriteNotice(reason.message);
    };
    window.addEventListener('error', show);
    window.addEventListener('unhandledrejection', show);
    return () => {
      window.removeEventListener('error', show);
      window.removeEventListener('unhandledrejection', show);
    };
  }, []);
  useEffect(() => { if (account.status === 'synced') setWriteNotice(''); }, [account.status]);
  // A form opened for an account that another tab signed out of tried to save: nothing was written.
  // Say so and show what is stored now. The form stays open with what was typed (its own alert explains).
  useEffect(() => {
    const refused = (event: Event) => {
      setWriteNotice((event as CustomEvent<{ message: string }>).detail.message);
      refreshFromStorage();
    };
    window.addEventListener(OWNER_CHANGED_WRITE_EVENT, refused);
    return () => window.removeEventListener(OWNER_CHANGED_WRITE_EVENT, refused);
  }, [refreshFromStorage]);

  const [activeTab, setActiveTab, goBack] = useRouteTab();
  // "Xem gói" on the out-of-uses screen inside a capture opens Gói & lượt Sóc.
  useEffect(() => onOpenPlans(() => setActiveTab('plans')), [setActiveTab]);
  const [notebookSourceFilter, setNotebookSourceFilter] = useState<{ owner: string | null; names?: string[]; part?: number } | null>(null);
  const [sessionMistakeRequest, setSessionMistakeRequest] = useState<{ id: string; owner: string | null; sourceName?: string; sessionId?: string; detailSessionId?: string; manual?: boolean } | null>(null);
  // "Chụp một câu sai" from Hôm nay opens over Hôm nay (design/previews/group-d-2026-12-07 D2).
  const [todayCaptureOpen, setTodayCaptureOpen] = useState(false);
  // "Làm 1 đề full" explains first, the score form comes after (design/previews/group-d-2026-12-07 D1).
  const [fullTestIntro, setFullTestIntro] = useState(false);
  useEffect(() => { if (activeTab !== 'dashboard') setTodayCaptureOpen(false); }, [activeTab]);
  useEffect(() => { if (activeTab !== 'mistakes') { setNotebookSourceFilter(null); setSessionMistakeRequest(null); } }, [activeTab]);

  // Mẻ tự do (the old Pomodoro, the old /phong-thi link) is no longer offered: those links open Part 5.
  const [pacingInitialPart, setPacingInitialPart] = useState<ReadingPartType>('PART_5');
  const [practiceFocus, setPracticeFocus] = useState(false);
  useEffect(() => { if (activeTab !== 'exam-mode') setPacingInitialPart(part => part === 'POMODORO' ? 'PART_5' : part); }, [activeTab]);
  const navigateToPacing = async (part: ReadingPartType) => {
    const owner = getActiveAccountId(), draft = readTimer(owner), target = supportedMode(part);
    if (draft && (draft.mode !== target || target === 'POMODORO' && draft.phase !== 'WORK')) {
      const currentName = PRESETS[draft.mode]?.name ?? 'Luyện tập';
      const targetName = PRESETS[target]?.name ?? 'Luyện tập';
      if (draft.status !== 'ready' && !await askConfirm({
        title: `Chuyển sang ${targetName}?`,
        message: `Phiên ${currentName} đang được giữ trên máy. Làm mới để luyện ${targetName}?`,
        confirmLabel: 'Làm mới',
        destructive: true
      })) return;
      clearTimer(owner, draft.id);
    }
    setPacingInitialPart(supportedMode(part)); setActiveTab('exam-mode');
  };
  const [isSessionModalOpen, setIsSessionModalOpen] = useState(false);
  // Giá trị điền sẵn khi form Nhập Điểm được mở từ Bộ đếm nhịp hoặc trang Phân tích (SPEC 4.3)
  const [sessionPrefill, setSessionPrefill] = useState<{ durationMinutes?: number; sessionType?: 'FULL_TEST' | 'PART_PRACTICE'; partNumber?: number; markWrong?: boolean; initialFiles?: File[] } | undefined>(undefined);
  // Có giá trị = form Nhập Điểm đang ở chế độ sửa bản ghi này
  const [editingSession, setEditingSession] = useState<StudySession | null>(null);
  const [editingPacing, setEditingPacing] = useState<{ run: PacingRun; owner: string | null } | null>(null);
  const closePacingEditor = useCallback(() => setEditingPacing(null), []);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [reviewCards, setReviewCards] = useState<MistakeEntry[] | null>(null);
  const [wordReview, setWordReview] = useState<ReviewWord[] | null>(null);
  const [trapSession, setTrapSession] = useState<SessionItem[] | null>(null);
  const [savedTest, setSavedTest] = useState<StudySession | null>(null);
  const closeSavedTest = useCallback(() => setSavedTest(null), []);
  // "Nhờ Sóc xem đề này" on the result screen opens that test in Hành trình with the advice block in view.
  const [journeyOpen, setJourneyOpen] = useState<{ id: string; nonce: number; owner: string | null; advice?: boolean } | null>(null);
  useEffect(() => { if (activeTab !== 'history' && activeTab !== 'analytics') setJourneyOpen(null); }, [activeTab]);
  const activeOwner = getActiveAccountId();
  // First visit of a brand-new guest: a page before the goal step (see features/entry). Never for anyone with data, a goal, or an account.
  // Mốc đo: first open and returns once per app start; data milestones as soon as they are true (sent once per device).
  useEffect(() => { logAppOpen(); }, []);
  useEffect(() => {
    if (hasChosenGoal(profile)) logMilestone('goal_set');
    if (sessions.length > 0) logMilestone('test_logged');
    if (mistakes.length > 0) logMilestone('first_card');
    if (activeOwner) logMilestone('signed_in');
  }, [profile, sessions.length, mistakes.length, activeOwner]);
  const newVisitor = firstVisitEnabled() && isNewVisitor({ owner: activeOwner ?? null, hasTests: sessions.length > 0, chosenGoal: hasChosenGoal(profile), hasMistakes: mistakes.length > 0, hasWords: vocabLog.length > 0, welcomeSeen: hasSeenWelcome(activeOwner ?? null) });
  const [entry, setEntry] = useState<'home' | 'demo' | null>(() => (activeTab === 'dashboard' && newVisitor ? (OPEN_DEMO ? 'demo' : 'home') : null));
  const entryOn = entry !== null && activeTab === 'dashboard' && newVisitor;
  useEffect(() => { if (entry !== null && !entryOn) setEntry(null); }, [entry, entryOn]);
  const league = useLeague({ enabled: signedIn, owner: activeOwner, synced: account.status === 'synced', pageOpen: activeTab === 'league', coat: socIdentity(profile).coat });
  const leagueChip = chipLabel(league.state);
  const leagueShell = { label: sidebarLabel(league.state), chip: leagueChip.text, chipShort: leagueChip.short, chipAria: leagueChip.aria };
  // The score form stays open across an owner change (another tab signed out or switched account) so
  // what was typed is not wiped silently: it keeps the owner it opened for and its save is refused with a notice.
  useEffect(() => { setSavedTest(null); setReviewCards(null); setTrapSession(null); setNotebookSourceFilter(null); setSessionMistakeRequest(null); setEditingPacing(null); setIsSettingsModalOpen(false); }, [activeOwner]);
  // "Đã có tài khoản? Đăng nhập" on the public pages links to /?dang-nhap: open Cài đặt (sign-in) once. Runs after the reset above.
  useEffect(() => { if (OPEN_SIGN_IN) setIsSettingsModalOpen(true); }, []);
  const sessionLoggerSeen = useEverTrue(isSessionModalOpen);
  const settingsSeen = useEverTrue(isSettingsModalOpen);
  useEffect(() => preloadPagesWhenIdle(), []);
  const sessionModalOwner = useRef(activeOwner);
  if (!isSessionModalOpen) sessionModalOwner.current = activeOwner;

  // Light only for now: the redesigned pages have no dark styles yet. Clear any dark class or saved choice from older versions.
  useEffect(() => {
    document.documentElement.classList.remove('dark');
    try { localStorage.removeItem('toeic_theme_v1'); } catch { /* ignore */ }
  }, []);

  // Phím tắt toàn cục: Nhấn phím 'n' để mở nhanh Ghi nhận kết quả thi
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable
      ) {
        return;
      }
      if (isSessionModalOpen || isSettingsModalOpen || editingPacing || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;

      if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        openSessionLogger();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSessionModalOpen, isSettingsModalOpen, editingPacing]);

  // Dán ảnh kết quả (Ctrl+V) trên Desktop ở các trang chính để mở thẳng form đọc ảnh.
  useEffect(() => {
    if (isPhone) return;
    const handlePaste = (e: ClipboardEvent) => {
      if (activeTab !== 'dashboard' && activeTab !== 'history' && activeTab !== 'analytics') return;
      if (isSessionModalOpen || isSettingsModalOpen || editingPacing || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      const target = e.target as HTMLElement | null;
      if (target && (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target.isContentEditable)) return;
      const files = Array.from(e.clipboardData?.files ?? []).filter(f => f.type.startsWith('image/'));
      if (!files.length) return;
      e.preventDefault();
      openSessionLogger({ sessionType: 'FULL_TEST', initialFiles: files });
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isPhone, activeTab, isSessionModalOpen, isSettingsModalOpen, editingPacing]);

  // Mở form Nhập Điểm, kèm giá trị điền sẵn nếu nơi gọi có cung cấp
  const openSessionLogger = (prefill?: { durationMinutes?: number; sessionType?: 'FULL_TEST' | 'PART_PRACTICE'; partNumber?: number; initialFiles?: File[] }) => {
    setEditingSession(null);
    setSessionPrefill(prefill);
    setIsSessionModalOpen(true);
  };

  // Mở cùng form Nhập Điểm ở chế độ sửa một bản ghi có sẵn
  const openSessionEditor = (session: StudySession) => {
    const pair = session.id.startsWith('pacing-v2-') ? loadPacingRuns().find(run => run.id === session.id) : undefined;
    if (pair) { setEditingPacing({ run: pair, owner: getActiveAccountId() }); return; }
    setSessionPrefill(undefined);
    setEditingSession(session);
    setIsSessionModalOpen(true);
  };

  const closeSessionLogger = () => {
    setIsSessionModalOpen(false);
    setSessionPrefill(undefined);
    setEditingSession(null);
  };

  const openSessionMistake = (session: StudySession) => {
    const owner = getActiveAccountId();
    setNotebookSourceFilter({ owner, names: [session.testName] });
    setSessionMistakeRequest({ id: generateUUID(), owner, sourceName: session.testName, sessionId: session.id });
    setActiveTab('mistakes');
  };

  // Sau khi ghi đề bằng câu sai: mở Sổ tay đúng đề đó để ghi chi tiết các thẻ vừa tạo.
  // Màn kết quả: đề chưa có danh sách câu sai thì mở lại đúng đề đó ở lưới số câu.
  const markSessionWrong = (session: StudySession) => {
    setSavedTest(null);
    setSessionPrefill({ markWrong: true });
    // The stored copy carries the save's updatedAt, which the editor checks before overwriting.
    setEditingSession(loadStudySessions().find(stored => stored.id === session.id && !stored.deletedAt) ?? session);
    setIsSessionModalOpen(true);
  };

  const openSessionDrafts = (session: StudySession) => {
    const owner = getActiveAccountId();
    setNotebookSourceFilter({ owner, names: [session.testName] });
    setSessionMistakeRequest({ id: generateUUID(), owner, detailSessionId: session.id });
    setActiveTab('mistakes');
  };

  // Nút + trên điện thoại: mở form thêm lỗi trống ở Sổ tay, không lọc theo đề nào.
  const openNewMistake = () => {
    const owner = getActiveAccountId();
    setNotebookSourceFilter(null);
    setSessionMistakeRequest({ id: generateUUID(), owner });
    setActiveTab('mistakes');
  };

  // Lưu và cập nhật session
  const handleSaveSession = (session: StudySession, newMistakes?: MistakeEntry[]) => {
    const result = persistSessionResult(session, { newMistakes, expectedOwner: activeOwner });
    setSessions(result.sessions);
    setProfile(result.profile);
    setMistakes(result.mistakes);
    // Cosmetic follow-ups must not turn an already committed result into a failed save.
    if (result.isRecord) { try { triggerCelebrationConfetti(); } catch { /* Optional animation. */ } }
  };

  // Phòng Thi tự ghi buổi học vào bộ nhớ; đọc lại để state không bị cũ
  // Explanations written in the background update stored cards; show them.
  useEffect(() => {
    const reload = () => setMistakes(loadMistakes());
    window.addEventListener(MISTAKES_CHANGED_EVENT, reload);
    return () => window.removeEventListener(MISTAKES_CHANGED_EVENT, reload);
  }, []);

  const handleSessionsChangedElsewhere = useCallback(() => {
    setSessions(loadStudySessions());
    setMistakes(loadMistakes());
    setProfile(loadUserProfile());
  }, []);

  /**
   * Thay thế một buổi học đã có. KHÔNG đi qua addStudySession: sửa số liệu
   * một buổi cũ không phải là hoạt động học hôm nay, nên streak và pháo giấy
   * kỷ lục không được kích hoạt.
   */
  const handleUpdateSession = (session: StudySession, original: StudySession, newMistakes?: MistakeEntry[]) => {
    const result = persistSessionResult(session, { original, newMistakes, expectedOwner: activeOwner });
    setSessions(result.sessions);
    setProfile(result.profile);
    setMistakes(result.mistakes);
  };

  // Thay nội dung một thẻ lỗi sai (trạng thái & lịch ôn đã được giữ ở form)
  const handleUpdateMistake = (entry: MistakeEntry, original: MistakeEntry) => {
    setMistakes(updateMistakes(current => {
      const updated = mergeMistakeEdit(current.find(m => m.id === entry.id), original, entry);
      return current.map(m => m.id === entry.id ? updated : m);
    }));
  };

  // Xóa session
  const handleDeleteSession = (sessionId: string) => {
    setSessions(updateStudySessions(current => current.filter(s => s.id !== sessionId)));
    // Drafts nobody has filled in go with their test; cards with content stay in the notebook.
    setMistakes(updateMistakes(current => applyDraftSync({ id: sessionId, testName: '', wrongQuestions: [] }, current)));
    setProfile(loadUserProfile());
  };

  // Thêm lỗi sai vào Sổ tay
  const handleAddMistake = (entry: MistakeEntry) => {
    setMistakes(updateMistakes(current => [entry, ...current]));
  };

  const handleAddMistakes = (entries: MistakeEntry[]) => {
    setMistakes(commitMistakeBatch(entries, activeOwner));
  };

  // Chuyển đổi trạng thái lỗi sai
  // Người học tự đánh dấu đã thuộc (menu ⋯), bỏ qua phần lịch ôn còn lại
  const handleMarkMastered = (mistakeId: string) => {
    setMistakes(updateMistakes(current => current.map(m =>
      m.id === mistakeId && canReview(m) ? { ...m, status: 'MASTERED' as const, lastReviewedAt: new Date().toISOString() } : m
    )));
  };

  // Lưu thẻ đã được chấm trong phiên ôn (SPEC mục 4.6)
  const handleGradeMistake = (snapshot: MistakeEntry, answer: ReviewAnswer) => {
    const owner = activeOwner;
    if (getActiveAccountId() !== owner) throw new Error('Tài khoản đã thay đổi. Hãy mở lại phiên ôn.');
    let before: MistakeEntry | undefined;
    let after: MistakeEntry | undefined;
    const next = updateMistakes(current => {
      before = current.find(m => m.id === snapshot.id);
      after = gradeLatestMistake(before, snapshot, answer);
      return current.map(m => m.id === snapshot.id ? after! : m);
    });
    setMistakes(next);
    const persisted = next.find(card => card.id === snapshot.id)!;
    return { before: before!, after: persisted, undo: () => setMistakes(undoMistakeGrade(before!, persisted, owner)) };
  };

  // Vocabulary loop: today's due words, fixed when the sitting opens; each answer updates every card holding the word.
  const openWordReview = () => {
    const due = dueWords(loadMistakes(), getTodayDateString());
    if (due.length) setWordReview(due);
  };
  const handleRateWord = (key: string, remembered: boolean) => {
    if (getActiveAccountId() !== activeOwner) throw new Error('Tài khoản đã thay đổi. Hãy mở lại phiên ôn từ.');
    const day = getTodayDateString();
    const next = updateMistakes(current => current.map(m => rateWord(m, key, remembered, day)));
    setMistakes(next);
  };
  // "Xem thêm" for a word being reviewed: written once by AI, then kept on every card holding the word.
  const handleNeedWordInfo = async (word: ReviewWord) => {
    const owner = activeOwner;
    try {
      const info = await fetchWordInfo(word.word, word.meaning, word.sentence);
      if (emptyInfo(info) || getActiveAccountId() !== owner) return null;
      setMistakes(updateMistakes(current => current.map(m => withWordInfo(m, word.key, info))));
      return info;
    } catch { return null; }
  };

  // Phiên 5 phút: due trap twins and due words, fixed when it opens; each answer is saved on its card at once.
  const openTrapSession = () => {
    const queue = buildSessionQueue(loadMistakes(), getTodayDateString());
    if (queue.length) setTrapSession(queue);
  };
  const handleAnswerTwin = (cardId: string, twinId: string, ok: boolean) => {
    if (getActiveAccountId() !== activeOwner) throw new Error('Tài khoản đã thay đổi. Hãy mở lại phiên.');
    const day = getTodayDateString();
    setMistakes(updateMistakes(current => current.map(m => (m.id === cardId ? answerTwin(m, twinId, ok, day) : m))));
  };
  // Twins are written in the background for signed-in accounts while the account is connected.
  useTwinFiller(signedIn && account.status === 'synced', mistakes);

  // Mở phiên ôn: các thẻ được chọn, hoặc mọi thẻ đến hạn (có thể giới hạn số câu cho một phiên ngắn). Danh sách được chốt lúc mở.
  const openReview = (mistakeIds?: string[], limit?: number) => {
    const ids = mistakeIds ? new Set(mistakeIds) : null;
    const latest = loadMistakes();
    const all = ids ? latest.filter(m => ids.has(m.id) && canReview(m)).sort(compareReviewPriority) : getDueMistakes(latest);
    const cards = typeof limit === 'number' && limit > 0 ? all.slice(0, limit) : all;
    if (cards.length > 0) setReviewCards(cards);
  };

  /**
   * Hạ các thẻ đã thông suốt về lại trạng thái cần ôn, hẹn ngay hôm nay.
   * Đây là hành động người dùng chủ động bấm chứ không tự chạy ngầm - hệ
   * thống phát hiện và đề nghị, còn quyết định vẫn là của người học.
   */
  const handleReopenCards = (mistakeIds: string[]) => {
    const ids = new Set(mistakeIds);
    const today = getTodayDateString();
    setMistakes(updateMistakes(current => current.map(m =>
      ids.has(m.id)
        ? { ...m, status: 'NEEDS_REVIEW' as const, reviewStage: 0, nextReviewDate: today }
        : m
    )));
  };

  // Xóa lỗi sai
  const handleDeleteMistake = (mistakeId: string) => {
    const owner = activeOwner;
    if (getActiveAccountId() !== owner) throw new Error('Tài khoản đã thay đổi. Hãy mở lại Sổ tay.');
    let before: MistakeEntry | undefined;
    const next = updateMistakes(current => {
      before = current.find(card => card.id === mistakeId);
      if (!before) throw new Error('Thẻ không còn trong Sổ tay.');
      return current.filter(card => card.id !== mistakeId);
    });
    setMistakes(next);
    const deletionVersion = readDataBundle().mistakes.find(card => card.id === mistakeId)!.updatedAt;
    return () => setMistakes(undoMistakeDeletion(before!, deletionVersion, owner));
  };

  // Lưu cấu hình
  const handleSaveProfile = (newProfile: UserProfile) => {
    saveUserProfile(newProfile);
    setProfile(loadUserProfile());
  };

  // Dữ liệu mẫu thay toàn bộ buổi học/lỗi sai (bản cũ bị đánh dấu xóa và đồng bộ đi),
  // nên chỉ cho nạp khi máy chưa có dữ liệu cá nhân và đang ở chế độ khách.
  const canLoadDemo = useMemo(
    () => !getActiveAccountId() && !hasPersonalData(readDataBundle()),
    // Đánh giá lại khi dữ liệu hoặc hộp Cài đặt thay đổi
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sessions, mistakes, vocabLog, profile, dataVersion, isSettingsModalOpen]
  );

  // Hộp Cài đặt đã hỏi xác nhận trước khi gọi
  const handleLoadDemo = () => {
    if (!canLoadDemo) return;
    const demo = loadDemoData();
    setProfile(loadUserProfile());
    setSessions(demo.sessions);
    setMistakes(demo.mistakes);
    setVocabLog(loadVocabLog());
  };

  // Xóa trắng
  const handleResetData = async () => {
    if (getActiveAccountId()) await account.resetLearningData();
    else {
      resetToCleanSlate();
      refreshFromStorage();
    }
  };

  // Khôi phục sau khi import JSON
  const handleImportSuccess = () => {
    // Reload every mounted view, including pacing data.
    window.location.reload();
  };

  // Badge điều hướng chỉ việc cần làm HÔM NAY, không phải toàn bộ tồn đọng
  const dueMistakesCount = getDueMistakes(mistakes).length;
  const today = getTodayDateString();
  const studiedDates = actualStudyDates({ sessions, vocabLog, pacingRuns: loadPacingRuns() }, today);
  const hasStudiedToday = studiedDates.has(today) || sessions.some(s => s.date === today) || vocabLog.some(item => item.date === today) || profile.lastStudyDate === today;
  // Hôm nay (desktop) reads the whole bundle; the state above is what changes it.
  const bundle = useMemo(() => readDataBundle(), [profile, sessions, mistakes, vocabLog, dataVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const streakNow = useMemo(() => deriveStreakWithExtras(bundle, today, extraStudyDates(bundle.profile, bundle.mistakes)).currentStreak, [bundle, today]);
  const showToday = activeTab === 'dashboard' && !isPhone;
  // Hành trình điểm replaces Lịch sử thi + Phân tích on computers.
  const showJourney = (activeTab === 'history' || activeTab === 'analytics') && !isPhone;
  const showPractice = activeTab === 'exam-mode' && !isPhone;
  const showNotebook = activeTab === 'mistakes' && !isPhone;
  const showAwards = activeTab === 'awards';
  // Xếp hạng is one page for both layouts; on phones it fills the screen (opened from the avatar sheet or the 🛡 chip).
  const showLeague = activeTab === 'league';
  const showConvert = activeTab === 'resources' && !isPhone;
  const showGuide = activeTab === 'guide' && !isPhone;
  const showPlans = activeTab === 'plans' && !isPhone;
  // Phones: each tab with a redesigned phone page owns the whole screen.
  const phonePageTab = isPhone && ['dashboard', 'history', 'analytics', 'exam-mode', 'mistakes', 'resources', 'guide', 'plans'].includes(activeTab);
  const soc = useMemo(() => socLook(bundle, today), [bundle, today]);
  const socCoat = socIdentity(bundle.profile).coat;
  const newBadges = useMemo(() => activeTab === 'awards' ? 0 : unseenTiers(computeTierBadges(badgeValues(bundle, today), loadBest(activeOwner ?? null), computeBadges(bundle, today)), activeOwner ?? null), [bundle, today, activeOwner, activeTab]);
  const startTodayTask = (task: TodayTask) => {
    if (task.kind === 'SESSION') openTrapSession();
    else if (task.kind === 'FIRST_CAPTURE') setTodayCaptureOpen(true);
    else if (task.kind === 'REVIEW_WORDS') openWordReview();
    else if (task.kind === 'REVIEW_MISTAKES') {
      // The task's count is today's whole batch; cards already reviewed today come off it.
      const { left } = todayReviewPlan(loadMistakes(), today);
      openReview(undefined, left > 0 ? left : MISTAKE_BATCH_CAP);
    }
    else if (task.kind === 'PART_TIMER' && task.part) navigateToPacing(`PART_${task.part}` as ReadingPartType);
    else if (task.kind === 'FULL_TEST') setFullTestIntro(true);
  };
  // First-visit page tips wait while anything else holds the screen.
  const tipsHeld = isSessionModalOpen || todayCaptureOpen || fullTestIntro || savedTest !== null || reviewCards !== null || wordReview !== null || trapSession !== null || practiceFocus || isSettingsModalOpen || editingPacing !== null || aiSignInOpen || Boolean(account.pendingTransfer);
  const guidePage = <GuidePage profile={profile} sessions={sessions} mistakes={mistakes} onBack={goBack} onOpenSessionLogger={() => openSessionLogger()} onNavigate={setActiveTab} />;
  const updateProfile = (update: (current: UserProfile) => UserProfile) => {
    saveUserProfile(update(loadUserProfile()));
    setProfile(loadUserProfile());
  };
  const addSuggestedTask = (task: Omit<SuggestedTask, 'addedDate' | 'doneDate'>) => updateProfile(p => addSuggestion(p, task, getTodayDateString()));
  const startSuggestedTask = (task: SuggestedTask) => {
    if (task.kind === 'timer' && (task.part === 5 || task.part === 6 || task.part === 7)) navigateToPacing(`PART_${task.part}` as ReadingPartType);
    else { setNotebookSourceFilter({ owner: activeOwner, names: [task.testName], part: task.part ?? undefined }); setActiveTab('mistakes'); }
  };
  const journeyRequest = journeyOpen && journeyOpen.owner === activeOwner ? journeyOpen : null;
  const askAdvice = (session: StudySession) => {
    setSavedTest(null);
    setJourneyOpen({ id: session.id, nonce: Date.now(), owner: activeOwner });
    setActiveTab('history');
  };
  /** A test flag on the Hôm nay road: open that test's detail in Hành trình. */
  const openTestDetail = (id: string) => {
    setJourneyOpen({ id, nonce: Date.now(), owner: activeOwner, advice: false });
    setActiveTab('history');
  };

  return (
    <SocCoatContext.Provider value={socCoat}>
    <PhoneShellContext.Provider value={{ soc, newBadges, goTab: setActiveTab, openSettings: () => setIsSettingsModalOpen(true), league: leagueShell }}>
    <GuideContext.Provider value={{ tipsHeld }}>
    <div className="min-h-screen bg-[#FDFBF7] dark:bg-[#070C16] text-slate-900 dark:text-slate-100 flex transition-colors">
      
      {/* 1. Sidebar (Desktop Persistent & Mobile Overlay Drawer Unified) */}
      {!(practiceFocus && activeTab === 'exam-mode') && <RdSidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        dueMistakesCount={dueMistakesCount}
        streak={streakNow}
        newBadges={newBadges}
        soc={soc}
        onOpenSessionLogger={() => openSessionLogger()}
        onOpenSettings={() => setIsSettingsModalOpen(true)}
        syncLabel={syncView.label}
        syncTone={syncView.tone}
        syncPulse={savedFlash}
        leagueLabel={leagueShell.label}
      />}

      {/* 2. Main Content View Area (Right) */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        
        <AiQueueToast />
        {activeTab === 'dashboard' && <TodayCapture open={todayCaptureOpen} phone={isPhone} sessions={sessions} mistakes={mistakes}
          onOpenChange={setTodayCaptureOpen} onAddBatch={handleAddMistakes} onUpdate={handleUpdateMistake}
          onManual={() => { setNotebookSourceFilter(null); setSessionMistakeRequest({ id: generateUUID(), owner: getActiveAccountId(), manual: true }); setActiveTab('mistakes'); }}
          onOpenNotebook={() => { setNotebookSourceFilter(null); setActiveTab('mistakes'); }} />}
        {fullTestIntro && <FullTestIntro phone={isPhone} sessions={sessions} today={today}
          onClose={() => setFullTestIntro(false)} onLog={() => { setFullTestIntro(false); openSessionLogger({ sessionType: 'FULL_TEST' }); }} />}
        <ConnectionBanner
          accountActive={Boolean(getActiveAccountId() || account.hasAccountSession)}
          status={account.status}
          error={account.error}
          writeNotice={writeNotice}
          savedFlash={savedFlash}
          onDismissNotice={() => setWriteNotice('')}
          onRetry={() => void account.retry()}
          onUseGuest={() => void account.signOut()}
        />

        <PageSuspense>
        {entryOn ? (
          <FirstVisit
            view={entry === 'demo' ? 'demo' : 'home'}
            onDemo={() => setEntry('demo')}
            onBack={() => setEntry('home')}
            onGoal={() => setEntry(null)}
            onCapture={() => { setEntry(null); openNewMistake(); }}
            onSignIn={() => { if (account.available) void account.signInGoogle(); else { setEntry(null); setIsSettingsModalOpen(true); } }}
          />
        ) : phonePageTab ? (
          <div className="ph-page" key={activeTab === 'mistakes' || activeTab === 'resources' || activeTab === 'history' || activeTab === 'analytics' ? `${activeTab}:${activeOwner ?? 'guest'}` : activeTab}>
            {activeTab === 'dashboard' && (
              <TodayPhone
                bundle={bundle}
                today={today}
                onStartTask={startTodayTask}
                onStartSuggestion={startSuggestedTask}
                onPracticeMore={() => setActiveTab('exam-mode')}
                onOpenSessionLogger={() => openSessionLogger()}
                onOpenSettings={() => setIsSettingsModalOpen(true)}
                onUpdateProfile={updateProfile}
                onOpenTest={openTestDetail}
                streak={streakNow}
                dueMistakesCount={dueMistakesCount}
                soc={soc}
                onNavigate={setActiveTab}
                onSaveSession={session => handleSaveSession(session)}
              />
            )}
            {(activeTab === 'history' || activeTab === 'analytics') && (
              <JourneyPhone
                sessions={sessions}
                mistakes={mistakes}
                profile={profile}
                today={today}
                initialTab={activeTab === 'analytics' ? 'parts' : 'score'}
                onOpenNotebook={(name, part) => { setNotebookSourceFilter({ owner: activeOwner, names: [name], part }); setActiveTab('mistakes'); }}
                onPractice={part => navigateToPacing(`PART_${part}` as ReadingPartType)}
                onEditSession={openSessionEditor}
                onDeleteSession={handleDeleteSession}
                onOpenSessionLogger={() => openSessionLogger()}
                onAddSuggestion={addSuggestedTask}
                openRequest={journeyRequest}
                onReviewCards={cards => { if (cards.length) setReviewCards(cards); }}
                onReviewWords={openWordReview}
                bundle={bundle}
                activeTab={activeTab}
                onNavigate={setActiveTab}
                gear={soc.worn}
              />
            )}
            {activeTab === 'exam-mode' && (
              <PracticePhone
                sessions={sessions}
                initialPart={pacingInitialPart}
                resultDialogBlocked={savedTest !== null || isSessionModalOpen || isSettingsModalOpen || editingPacing !== null || reviewCards !== null || Boolean(account.pendingTransfer)}
                onOpenSessionLogger={openSessionLogger}
                onEditSession={openSessionEditor}
                onSessionsChanged={handleSessionsChangedElsewhere}
                onFocusChange={setPracticeFocus}
              />
            )}
            {activeTab === 'mistakes' && (
              <NotebookPhone
                key={sessionMistakeRequest?.owner === activeOwner ? sessionMistakeRequest.id : 'notebook'}
                createRequest={sessionMistakeRequest?.owner === activeOwner ? sessionMistakeRequest : undefined}
                initialSourceNames={notebookSourceFilter?.owner === activeOwner ? notebookSourceFilter.names : undefined}
                initialPart={notebookSourceFilter?.owner === activeOwner ? notebookSourceFilter.part : undefined}
                sessions={sessions}
                dueCount={dueMistakesCount}
                onStartReview={openReview}
                mistakes={mistakes}
                onAddMistake={handleAddMistake}
                onAddMistakes={handleAddMistakes}
                onMarkMastered={handleMarkMastered}
                onReopenCards={handleReopenCards}
                onDeleteMistake={handleDeleteMistake}
                onUpdateMistake={handleUpdateMistake}
                onOpenSessionLogger={() => openSessionLogger()}
                onStudyWords={count => { setVocabLog(upsertVocabLog(today, count)); setProfile(recordDailyActivity(profile, today)); }}
                onReviewWords={openWordReview}
              />
            )}
            {activeTab === 'resources' && (
              <ConvertPhone sessions={sessions} targetScore={shownGoal(profile)} gear={soc.worn} onBack={goBack} />
            )}
            {activeTab === 'guide' && guidePage}
            {activeTab === 'plans' && <PlansPage onBack={goBack} />}
          </div>
        ) : showToday ? (
          <TodayPage
            bundle={bundle}
            today={today}
            onStartTask={startTodayTask}
            onStartSuggestion={startSuggestedTask}
            onPracticeMore={() => setActiveTab('exam-mode')}
            onOpenSessionLogger={() => openSessionLogger()}
            onOpenSettings={() => setIsSettingsModalOpen(true)}
            onUpdateProfile={updateProfile}
            onOpenTest={openTestDetail}
            onOpenJourney={() => setActiveTab('history')}
            onOpenGuide={() => setActiveTab('guide')}
            onSaveSession={session => handleSaveSession(session)}
          />
        ) : showGuide ? guidePage : showPlans ? <PlansPage onBack={goBack} /> : showConvert ? (
          <ConvertPage key={activeOwner ?? 'guest'} sessions={sessions} targetScore={shownGoal(profile)} gear={soc.worn} />
        ) : showLeague ? (
          <RankPage league={league} signedIn={signedIn} gear={soc.worn} coat={socCoat}
            onSignIn={() => (account.available ? void account.signInGoogle() : setIsSettingsModalOpen(true))}
            onBack={goBack} />
        ) : showAwards ? (
          <ProfilePage bundle={bundle} today={today} owner={activeOwner ?? null} onUpdateProfile={updateProfile} rank={league.state} onGoTab={setActiveTab}
            onBack={goBack} />
        ) : showPractice ? (
          <PracticePage
            sessions={sessions}
            initialPart={pacingInitialPart}
            resultDialogBlocked={savedTest !== null || isSessionModalOpen || isSettingsModalOpen || editingPacing !== null || reviewCards !== null || Boolean(account.pendingTransfer)}
            onOpenSessionLogger={openSessionLogger}
            onEditSession={openSessionEditor}
            onSessionsChanged={handleSessionsChangedElsewhere}
            onFocusChange={setPracticeFocus}
          />
        ) : showJourney ? (
          <JourneyPage
            key={activeOwner ?? 'guest'}
            sessions={sessions}
            mistakes={mistakes}
            profile={profile}
            today={today}
            initialTab={activeTab === 'analytics' ? 'parts' : 'score'}
            onOpenNotebook={(name, part) => { setNotebookSourceFilter({ owner: activeOwner, names: [name], part }); setActiveTab('mistakes'); }}
            onPractice={part => navigateToPacing(`PART_${part}` as ReadingPartType)}
            onEditSession={openSessionEditor}
            onDeleteSession={handleDeleteSession}
            onOpenSessionLogger={() => openSessionLogger()}
            onAddSuggestion={addSuggestedTask}
            openRequest={journeyRequest}
            onReviewCards={cards => { if (cards.length) setReviewCards(cards); }}
            onReviewWords={openWordReview}
            gear={soc.worn}
          />
        ) : showNotebook ? (
          <main key={`mistakes:${activeOwner ?? 'guest'}`} className="flex-1 w-full flex flex-col min-h-0">
            <MistakeNotebookView
              key={sessionMistakeRequest?.owner === activeOwner ? sessionMistakeRequest.id : 'notebook'}
              createRequest={sessionMistakeRequest?.owner === activeOwner ? sessionMistakeRequest : undefined}
              initialSourceNames={notebookSourceFilter?.owner === activeOwner ? notebookSourceFilter.names : undefined}
              initialPart={notebookSourceFilter?.owner === activeOwner ? notebookSourceFilter.part : undefined}
              sessions={sessions}
              dueCount={dueMistakesCount}
              onStartReview={openReview}
              mistakes={mistakes}
              onAddMistake={handleAddMistake}
              onAddMistakes={handleAddMistakes}
              onMarkMastered={handleMarkMastered}
              onReopenCards={handleReopenCards}
              onDeleteMistake={handleDeleteMistake}
              onUpdateMistake={handleUpdateMistake}
              onOpenSessionLogger={() => openSessionLogger()}
              onStudyWords={count => { setVocabLog(upsertVocabLog(today, count)); setProfile(recordDailyActivity(profile, today)); }}
                onReviewWords={openWordReview}
            />
          </main>
        ) : null}
        </PageSuspense>

      </div>

      <FeedbackHost />
      <PlanContactHost />
      <ReturnNudgeHost onToday={activeTab === 'dashboard' && !entryOn} held={tipsHeld || savedTest !== null} />
      <StreakCelebration streak={profile.currentStreak} studiedToday={hasStudiedToday} today={today} held={savedTest !== null || isSessionModalOpen || reviewCards !== null} />
      {/* Redesigned phone pages (and Hồ sơ của Sóc) have their own bottom nav; the old floating cue would cover it. */}
      {!(isPhone && (phonePageTab || activeTab === 'awards' || activeTab === 'league')) && <PageScrollCue activeTab={activeTab} />}

      {isPhone && !(practiceFocus && activeTab === 'exam-mode') && (
        <PhoneNav
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          dueMistakesCount={dueMistakesCount}
          onRecordSession={() => openSessionLogger({ sessionType: 'FULL_TEST' })}
          onRecordPractice={() => openSessionLogger({ sessionType: 'PART_PRACTICE' })}
          onRecordMistake={openNewMistake}
        />
      )}

      {/* Modals: each loads the first time it is needed. */}
      <QuietSuspense>
      {editingPacing && editingPacing.owner === activeOwner && <PacingResultEditor run={editingPacing.run} owner={editingPacing.owner} onClose={closePacingEditor} onSaved={handleSessionsChangedElsewhere} />}
      {sessionLoggerSeen && <SessionLoggerModal
        key={sessionModalOwner.current ?? 'guest'}
        isOpen={isSessionModalOpen}
        onClose={closeSessionLogger}
        onCapture={() => { if (activeTab === 'dashboard') setTodayCaptureOpen(true); else openNewMistake(); }}
        onSaveSession={handleSaveSession}
        sessions={sessions}
        prefill={sessionPrefill}
        editingSession={editingSession}
        onUpdateSession={handleUpdateSession}
        onAddMistakeForSession={openSessionMistake}
        onSavedFullTest={setSavedTest}
        onOpenExistingSession={openSessionEditor}
      />}
      {savedTest && <SessionResultScreen session={savedTest} sessions={sessions} mistakes={mistakes} targetScore={shownGoal(profile) ?? PREVIEW_TARGET}
        onSignIn={isGuest ? () => void account.signInGoogle() : undefined}
        onClose={closeSavedTest} onMarkWrong={() => markSessionWrong(savedTest)}
        onDetails={() => { setSavedTest(null); openSessionDrafts(savedTest); }}
        onReview={ids => { setSavedTest(null); openReview(ids); }}
        onAskAdvice={adviceEnabled() ? () => askAdvice(savedTest) : undefined} />}

      {aiSignInOpen && <AISignInPrompt onClose={() => setAISignInOpen(false)}
        onSignIn={() => { setAISignInOpen(false); void account.signInGoogle(); }} />}

      {wordReview && <WordReviewSession words={wordReview} onRate={handleRateWord} onClose={() => setWordReview(null)}
        onNextTask={task => { setWordReview(null); startTodayTask(task); }}
        onGoToday={activeTab === 'dashboard' ? () => setWordReview(null) : undefined}
        onNeedInfo={apiAvailable ? handleNeedWordInfo : undefined}
        onDone={count => { setVocabLog(upsertVocabLog(today, count)); setProfile(recordDailyActivity(profile, today)); }} />}

      {trapSession && <TrapSession queue={trapSession} onAnswerTwin={handleAnswerTwin} onRateWord={handleRateWord} onClose={() => setTrapSession(null)}
        onNextTask={task => { setTrapSession(null); startTodayTask(task); }}
        onGoToday={activeTab === 'dashboard' ? () => setTrapSession(null) : undefined}
        onWordsDone={count => { setVocabLog(upsertVocabLog(today, count)); setProfile(recordDailyActivity(profile, today)); }} />}

      {reviewCards && (
        isPhone ? <ReviewModal cards={reviewCards} onClose={() => setReviewCards(null)} onGrade={handleGradeMistake}
          onReload={id => loadMistakes().find(m => m.id === id && canReview(m))}
          onNextTask={task => { setReviewCards(null); startTodayTask(task); }}
          onGoToday={activeTab === 'dashboard' ? () => setReviewCards(null) : undefined} />
          : <ReviewSession cards={reviewCards} onClose={() => setReviewCards(null)} onGrade={handleGradeMistake}
            onNextTask={task => { setReviewCards(null); startTodayTask(task); }}
            onGoToday={activeTab === 'dashboard' ? () => setReviewCards(null) : undefined} />
      )}

      {settingsSeen && <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        profile={profile}
        onSaveProfile={handleSaveProfile}
        onResetData={handleResetData}
        onLoadDemo={canLoadDemo ? handleLoadDemo : undefined}
        onImportSuccess={handleImportSuccess}
        syncLabel={syncView.label}
        syncDetail={syncDetail}
        accountAvailable={account.available}
        accountStatus={account.status}
        accountEmail={account.email}
        accountError={account.error}
        onSignIn={account.signInGoogle}
        onSignOut={account.email ? account.signOut : undefined}
        accountPanel={<AccountPanel available={account.available} status={account.status} email={account.email} error={account.error}
          onGoogle={account.signInGoogle} onSendOtp={account.sendOtp} onVerifyOtp={account.verifyOtp}
          onRetry={() => void account.retry()} onSignOut={account.signOut} onDelete={account.deleteAccount} showSignOut={false} />}
      />}

      {account.pendingTransfer && <TransferChoiceDialog error={account.error} accountHasData={account.pendingTransfer.accountHasData} onChoose={account.chooseTransfer} onSkip={account.signOut} />}
      </QuietSuspense>
      <ConfirmHost />
      <QuietSuspense>{account.signOutWarning && <SignOutWarningDialog count={account.signOutWarning.count} userId={account.signOutWarning.userId} onStay={() => account.answerSignOutWarning(false)} onSignOut={() => account.answerSignOutWarning(true)} />}</QuietSuspense>


    </div>
    </GuideContext.Provider>
    </PhoneShellContext.Provider>
    </SocCoatContext.Provider>
  );
};

export default App;
