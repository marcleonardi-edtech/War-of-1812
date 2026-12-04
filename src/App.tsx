import { useState, type FormEvent } from 'react';
import {
  Award,
  BookOpen,
  Compass,
  Clock,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { CertificateView } from './components/war1812/CertificateView';
import { Module1Personalities } from './components/war1812/Module1Personalities';
import { Module2BattleTheaters } from './components/war1812/Module2BattleTheaters';
import { Module3Timeline } from './components/war1812/Module3Timeline';
import { StudentOverviewView } from './components/StudentOverviewView';
import { TeacherDashboardView } from './components/TeacherDashboardView';
import {
  fetchMyProgress,
  loginAccount,
  registerAccount,
  saveWarModuleProgress,
} from './lib/api';
import type {
  EnrolledClassInfo,
  StudentProgressBundle,
  TeacherClassInfo,
  UserProfile,
  UserRole,
  WarModuleId,
} from './types/academy';

type StudentTab = 'overview' | 'm1' | 'm2' | 'm3' | 'cert';

const STUDENT_EMAIL_REGEX =
  /^[a-z0-9]+(?:[._-][a-z0-9]+)*\.[a-z0-9]+(?:[._-][a-z0-9]+)*@mytools2go\.ca$/i;

function createInitialProgress(): StudentProgressBundle {
  return {
    m1: {
      roles: {},
      sigs: {},
      checked: false,
      score: 0,
      total: 10,
      pct: 0,
      stars: 0,
      completed: false,
      updatedAt: null,
      insights: {
        checkCount: 0,
        resetCount: 0,
        firstTryCorrect: 0,
        secondTryCorrect: 0,
        thirdTryCorrect: 0,
        overThreeTryCorrect: 0,
        incorrectOrUnanswered: 10,
        totalItems: 10,
        firstAttemptScore: 0,
        secondAttemptScore: 0,
        thirdAttemptScore: 0,
        attemptScore: 0,
        maxAttemptScore: 30,
        attemptPct: 0,
      },
    },
    m2: {
      placements: {},
      checked: false,
      score: 0,
      total: 6,
      pct: 0,
      stars: 0,
      completed: false,
      updatedAt: null,
      insights: {
        checkCount: 0,
        resetCount: 0,
        firstTryCorrect: 0,
        secondTryCorrect: 0,
        thirdTryCorrect: 0,
        overThreeTryCorrect: 0,
        incorrectOrUnanswered: 6,
        totalItems: 6,
        firstAttemptScore: 0,
        secondAttemptScore: 0,
        thirdAttemptScore: 0,
        attemptScore: 0,
        maxAttemptScore: 18,
        attemptPct: 0,
      },
    },
    m3: {
      slots: [null, null, null, null, null, null, null],
      checked: false,
      score: 0,
      total: 7,
      pct: 0,
      stars: 0,
      completed: false,
      updatedAt: null,
      insights: {
        checkCount: 0,
        resetCount: 0,
        firstTryCorrect: 0,
        secondTryCorrect: 0,
        thirdTryCorrect: 0,
        overThreeTryCorrect: 0,
        incorrectOrUnanswered: 7,
        totalItems: 7,
        firstAttemptScore: 0,
        secondAttemptScore: 0,
        thirdAttemptScore: 0,
        attemptScore: 0,
        maxAttemptScore: 21,
        attemptPct: 0,
      },
    },
  };
}

export default function App() {
  // Auth token stays strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [enrolledClasses, setEnrolledClasses] = useState<EnrolledClassInfo[]>([]);
  const [teacherClasses, setTeacherClasses] = useState<TeacherClassInfo[]>([]);
  const [progress, setProgress] = useState<StudentProgressBundle>(createInitialProgress);
  const [activeTab, setActiveTab] = useState<StudentTab>('overview');
  const [syncError, setSyncError] = useState<string | null>(null);

  // Auth form state
  const [authRole, setAuthRole] = useState<UserRole>('student');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [className, setClassName] = useState('');
  const [subject, setSubject] = useState('Grade 7 History · War of 1812');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    const normalizedEmail = email.trim().toLowerCase();

    if (authRole === 'student') {
      if (!STUDENT_EMAIL_REGEX.test(normalizedEmail)) {
        setAuthError(
          'Please enter your school login in first.last@mytools2go.ca format (e.g., alex.rivera@mytools2go.ca).'
        );
        return;
      }
    } else {
      if (!normalizedEmail.includes('@') || normalizedEmail.endsWith('@mytools2go.ca')) {
        setAuthError(
          'Please enter your educator email address (student @mytools2go.ca emails cannot open Teacher accounts).'
        );
        return;
      }
      if (authMode === 'register' && !fullName.trim()) {
        setAuthError('Please enter your full name for the Teacher Dashboard.');
        return;
      }
    }

    if (password.length < 4) {
      setAuthError('Password must be at least 4 characters long.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const session =
        authMode === 'login'
          ? await loginAccount({
              email: normalizedEmail,
              password,
              expectedRole: authRole,
            })
          : await registerAccount({
              role: authRole,
              email: normalizedEmail,
              fullName: fullName.trim(),
              password,
              joinCode: authRole === 'student' ? joinCode.trim().toUpperCase() : undefined,
              className: authRole === 'teacher' ? className.trim() : undefined,
              subject: authRole === 'teacher' ? subject.trim() : undefined,
            });

      setToken(session.token);
      setUser(session.user);
      setEnrolledClasses(session.enrolledClasses);
      setTeacherClasses(session.teacherClasses);
      setActiveTab('overview');
      setSyncError(null);

      if (session.user.role === 'student') {
        const progRes = await fetchMyProgress(session.token);
        setProgress(progRes.progress);
      } else {
        setProgress(createInitialProgress());
      }

      setPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSignOut = () => {
    setToken(null);
    setUser(null);
    setEnrolledClasses([]);
    setTeacherClasses([]);
    setProgress(createInitialProgress());
    setActiveTab('overview');
    setSyncError(null);
    setAuthError(null);
    setPassword('');
  };

  const handleSaveDraft = (
    moduleId: WarModuleId,
    nextState: Record<string, unknown>
  ) => {
    setProgress((prev) => {
      if (moduleId === 'm1') {
        const next = nextState as {
          roles: Record<string, string>;
          sigs: Record<string, string>;
        };
        return {
          ...prev,
          m1: { ...prev.m1, roles: next.roles, sigs: next.sigs, checked: false },
        };
      }
      if (moduleId === 'm2') {
        const next = nextState as { placements: Record<string, 'upper' | 'lower'> };
        return {
          ...prev,
          m2: { ...prev.m2, placements: next.placements, checked: false },
        };
      }
      const next = nextState as { slots: Array<string | null> };
      return {
        ...prev,
        m3: { ...prev.m3, slots: next.slots, checked: false },
      };
    });

    if (token) {
      saveWarModuleProgress(token, moduleId, {
        action: 'draft',
        state: nextState,
      }).catch((err) => {
        setSyncError(
          err instanceof Error ? err.message : 'Could not sync draft to server.'
        );
      });
    }
  };

  const handleCheckModule = async (
    moduleId: WarModuleId,
    nextState: Record<string, unknown>
  ) => {
    if (!token) return;
    setSyncError(null);
    try {
      const res = await saveWarModuleProgress(token, moduleId, {
        action: 'check',
        state: nextState,
      });
      setProgress(res.progress);
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Unable to verify answers on server.'
      );
    }
  };

  const handleResetModule = async (moduleId: WarModuleId) => {
    if (!token) return;
    setSyncError(null);
    try {
      const res = await saveWarModuleProgress(token, moduleId, {
        action: 'reset',
      });
      setProgress(res.progress);
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Unable to reset module.'
      );
    }
  };

  const totalStars = progress.m1.stars + progress.m2.stars + progress.m3.stars;
  const totalAttemptScore =
    progress.m1.insights.attemptScore +
    progress.m2.insights.attemptScore +
    progress.m3.insights.attemptScore;
  const totalMaxAttemptScore =
    progress.m1.insights.maxAttemptScore +
    progress.m2.insights.maxAttemptScore +
    progress.m3.insights.maxAttemptScore;
  const overallAttemptPct =
    totalMaxAttemptScore > 0
      ? Math.round((totalAttemptScore / totalMaxAttemptScore) * 100)
      : 0;
  const certUnlocked =
    progress.m1.completed &&
    progress.m2.completed &&
    progress.m3.completed &&
    progress.m1.pct >= 50 &&
    progress.m2.pct >= 50 &&
    progress.m3.pct >= 50;

  return (
    <div className="min-h-screen flex flex-col bg-[#faf9f5] text-[#17181a]">
      <div className="flex-1 w-full max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {!user || !token ? (
          /* ================= LANDING / AUTHENTICATION BRIEFING VIEW ================= */
          <div className="space-y-6">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-[#17181a] pb-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="bg-[#f2b705] text-[#17181a] font-bold text-[11px] uppercase tracking-wider px-2.5 py-0.5 rounded-xs">
                  ONTARIO GRADE 7 HISTORY · STRAND B
                </span>
                <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
                  CANADA, 1800–1850: CONFLICT &amp; CHALLENGES
                </span>
              </div>
              <span className="font-mono text-xs text-[#1f4e5f] uppercase tracking-wider">
                WAR OF 1812 INTERACTIVE PORTAL
              </span>
            </header>

            {/* Illustrative War of 1812 Header Banner */}
            <section
              aria-label="War of 1812 historical header"
              className="relative overflow-hidden rounded-md border border-[#17181a] bg-gradient-to-br from-[#1f4e5f] via-[#2b3f4a] to-[#17181a]"
            >
              <img
                src="/src/assets/images/war_1812_hero_banner_1796344502409.jpg"
                alt="Historical illustration of the War of 1812 along the Niagara River and Great Lakes frontier"
                referrerPolicy="no-referrer"
                className="w-full h-56 sm:h-64 lg:h-72 object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#17181a]/92 via-[#17181a]/55 to-[#17181a]/20" />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
                <span className="inline-block bg-[#f2b705] text-[#17181a] font-mono text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-xs mb-2.5">
                  GREAT LAKES &amp; ST. LAWRENCE FRONTIER · 1812–1815
                </span>
                <h1 className="font-headline text-2xl sm:text-4xl lg:text-5xl font-semibold text-[#faf9f5] tracking-tight leading-tight max-w-4xl">
                  The War of 1812: Conflict, Alliances &amp; Identity
                </h1>
                <p className="text-sm sm:text-base text-[#e6e2d6] mt-2 max-w-3xl leading-relaxed">
                  Investigate key historical figures, Upper &amp; Lower Canada battle theaters, and chronological milestones—with attempt-weighted mastery scoring and downloadable Google Sheets &amp; PDF reports.
                </p>
              </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left: Student & Teacher Portal Card */}
              <div className="lg:col-span-7 bg-white border border-[#dedad0] rounded-md p-6">
                {/* Role Switcher */}
                <div
                  role="tablist"
                  aria-label="Portal role selection"
                  className="grid grid-cols-2 gap-2 p-1 bg-[#f1efe8] rounded border border-[#dedad0] mb-5"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authRole === 'student'}
                    onClick={() => {
                      setAuthRole('student');
                      setAuthError(null);
                    }}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs sm:text-sm font-semibold rounded transition-colors ${
                      authRole === 'student'
                        ? 'bg-[#17181a] text-[#faf9f5]'
                        : 'text-[#56585c] hover:text-[#17181a]'
                    }`}
                  >
                    <GraduationCap className="w-4 h-4 shrink-0" />
                    Student Portal
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authRole === 'teacher'}
                    onClick={() => {
                      setAuthRole('teacher');
                      setAuthError(null);
                    }}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs sm:text-sm font-semibold rounded transition-colors ${
                      authRole === 'teacher'
                        ? 'bg-[#17181a] text-[#faf9f5]'
                        : 'text-[#56585c] hover:text-[#17181a]'
                    }`}
                  >
                    <Users className="w-4 h-4 shrink-0" />
                    Teacher Dashboard
                  </button>
                </div>

                {/* Sign In vs Create Account */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-[#dedad0]">
                  <div>
                    <h2 className="font-headline text-xl font-semibold text-[#17181a]">
                      {authRole === 'student'
                        ? authMode === 'login'
                          ? 'Student School Sign In'
                          : 'Create Student Account'
                        : authMode === 'login'
                          ? 'Teacher Dashboard Sign In'
                          : 'Create Teacher Account'}
                    </h2>
                    <p className="text-xs text-[#56585c] mt-0.5">
                      {authRole === 'student'
                        ? 'Requires your school login ending in @mytools2go.ca.'
                        : 'Manage class join codes, track student mastery, and export reports.'}
                    </p>
                  </div>

                  <div className="inline-flex rounded border border-[#dedad0] bg-[#faf9f5] p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('login');
                        setAuthError(null);
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-xs transition-colors ${
                        authMode === 'login'
                          ? 'bg-[#1f4e5f] text-white'
                          : 'text-[#56585c] hover:text-[#17181a]'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('register');
                        setAuthError(null);
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-xs transition-colors ${
                        authMode === 'register'
                          ? 'bg-[#1f4e5f] text-white'
                          : 'text-[#56585c] hover:text-[#17181a]'
                      }`}
                    >
                      Create Account
                    </button>
                  </div>
                </div>

                <form onSubmit={handleAuthSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block font-mono text-xs text-[#56585c] uppercase tracking-wider mb-1"
                    >
                      {authRole === 'student'
                        ? 'School Login (first.last@mytools2go.ca)'
                        : 'Educator Email Address'}
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={
                        authRole === 'student'
                          ? 'first.last@mytools2go.ca'
                          : 'teacher@schoolboard.ca'
                      }
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#dedad0] rounded bg-[#faf9f5] focus:outline-none focus:ring-2 focus:ring-[#1f4e5f]"
                    />
                  </div>

                  {authMode === 'register' && (
                    <div>
                      <label
                        htmlFor="auth-name"
                        className="block font-mono text-xs text-[#56585c] uppercase tracking-wider mb-1"
                      >
                        {authRole === 'student'
                          ? 'Full Name (optional — auto-filled from email)'
                          : 'Educator Full Name'}
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        required={authRole === 'teacher'}
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={
                          authRole === 'student' ? 'Alex Rivera' : 'Ms. Jordan Taylor'
                        }
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#dedad0] rounded bg-[#faf9f5] focus:outline-none focus:ring-2 focus:ring-[#1f4e5f]"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="auth-password"
                      className="block font-mono text-xs text-[#56585c] uppercase tracking-wider mb-1"
                    >
                      Password
                    </label>
                    <input
                      id="auth-password"
                      type="password"
                      required
                      autoComplete={
                        authMode === 'login' ? 'current-password' : 'new-password'
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password (4+ characters)"
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#dedad0] rounded bg-[#faf9f5] focus:outline-none focus:ring-2 focus:ring-[#1f4e5f]"
                    />
                  </div>

                  {authMode === 'register' && authRole === 'student' && (
                    <div>
                      <label
                        htmlFor="auth-join-code"
                        className="block font-mono text-xs text-[#56585c] uppercase tracking-wider mb-1"
                      >
                        Teacher Class Code (optional — or add later)
                      </label>
                      <input
                        id="auth-join-code"
                        type="text"
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                        placeholder="e.g. 1812-7K2P"
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono uppercase border border-[#dedad0] rounded bg-[#faf9f5] focus:outline-none focus:ring-2 focus:ring-[#1f4e5f]"
                      />
                    </div>
                  )}

                  {authMode === 'register' && authRole === 'teacher' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label
                          htmlFor="auth-class-name"
                          className="block font-mono text-xs text-[#56585c] uppercase tracking-wider mb-1"
                        >
                          Initial Class Name
                        </label>
                        <input
                          id="auth-class-name"
                          type="text"
                          value={className}
                          onChange={(e) => setClassName(e.target.value)}
                          placeholder="Grade 7 History — Period 1"
                          className="w-full min-h-[42px] px-3 py-2 text-sm border border-[#dedad0] rounded bg-[#faf9f5] focus:outline-none focus:ring-2 focus:ring-[#1f4e5f]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="auth-subject"
                          className="block font-mono text-xs text-[#56585c] uppercase tracking-wider mb-1"
                        >
                          Subject / Strand
                        </label>
                        <input
                          id="auth-subject"
                          type="text"
                          value={subject}
                          onChange={(e) => setSubject(e.target.value)}
                          className="w-full min-h-[42px] px-3 py-2 text-sm border border-[#dedad0] rounded bg-[#faf9f5] focus:outline-none focus:ring-2 focus:ring-[#1f4e5f]"
                        />
                      </div>
                    </div>
                  )}

                  {authError && (
                    <div
                      role="alert"
                      className="px-3.5 py-2.5 text-xs font-medium text-[#b42318] bg-[#fdeceb] border border-[#b42318] rounded"
                    >
                      {authError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={authSubmitting}
                    className="w-full min-h-[46px] px-4 py-2.5 text-sm font-semibold rounded bg-[#17181a] text-[#faf9f5] hover:bg-[#1f4e5f] disabled:opacity-50 transition-colors"
                  >
                    {authSubmitting
                      ? 'Verifying Credentials...'
                      : authRole === 'student'
                        ? authMode === 'login'
                          ? 'Sign In to Student Portal'
                          : 'Create Student Account & Start'
                        : authMode === 'login'
                          ? 'Open Teacher Dashboard'
                          : 'Create Teacher Account & Generate Class Code'}
                  </button>
                </form>

                <div className="mt-4 pt-4 border-t border-[#dedad0] flex items-start gap-2.5 text-xs text-[#56585c]">
                  <ShieldCheck className="w-4 h-4 text-[#1f4e5f] shrink-0 mt-0.5" />
                  <span>
                    {authRole === 'student'
                      ? 'Use your school login (first.last@mytools2go.ca). Your teacher can give you a class join code (1812-XXXX) to link your progress to their dashboard.'
                      : 'Teachers receive a unique class join code (e.g., 1812-XXXX) immediately upon registration to share with students.'}
                  </span>
                </div>
              </div>

              {/* Right: Curriculum Briefing Sidebar */}
              <aside className="lg:col-span-5 bg-[#f1efe8] border-t-[1.5px] border-[#17181a] rounded p-6 space-y-4">
                <div className="border-b border-[#dedad0] pb-2.5">
                  <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
                    CURRICULUM BRIEFING
                  </span>
                  <h2 className="font-headline text-xl font-semibold text-[#17181a] mt-0.5">
                    Three Interactive Inquiry Modules
                  </h2>
                </div>

                <div className="space-y-3">
                  <div className="bg-white border border-[#dedad0] rounded p-3.5 flex items-start gap-3">
                    <span className="font-mono text-xs font-semibold text-[#1f4e5f] bg-[#e6eff2] px-2 py-1 rounded-xs shrink-0">
                      01
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-[#17181a]">
                        Main Personalities &amp; Alliances
                      </h3>
                      <p className="text-xs text-[#56585c] mt-1 leading-relaxed">
                        Match Sir Isaac Brock, Tecumseh, Laura Secord, Charles de Salaberry, and Richard Pierpoint to their roles and historical significance.
                      </p>
                    </div>
                  </div>

                  <div className="bg-white border border-[#dedad0] rounded p-3.5 flex items-start gap-3">
                    <span className="font-mono text-xs font-semibold text-[#785008] bg-[#f5e6c4] px-2 py-1 rounded-xs shrink-0">
                      02
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-[#17181a]">
                        Maps &amp; Battle Theaters (1812–1814)
                      </h3>
                      <p className="text-xs text-[#56585c] mt-1 leading-relaxed">
                        Inspect key sites on the interactive Great Lakes &amp; St. Lawrence vector map and classify engagements into Upper or Lower Canada.
                      </p>
                    </div>
                  </div>

                  <div className="bg-white border border-[#dedad0] rounded p-3.5 flex items-start gap-3">
                    <span className="font-mono text-xs font-semibold text-[#2b6e52] bg-[#e6f2ec] px-2 py-1 rounded-xs shrink-0">
                      03
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-[#17181a]">
                        Timeline Sequencing (1812–1815)
                      </h3>
                      <p className="text-xs text-[#56585c] mt-1 leading-relaxed">
                        Order seven decisive milestones from trade blockades and the Siege of Detroit to the Treaty of Ghent.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-[#dedad0] rounded p-3.5 text-xs text-[#56585c] leading-relaxed space-y-1.5">
                  <div>
                    <strong className="text-[#17181a] block mb-0.5">
                      Attempt Scoring &amp; Reports
                    </strong>
                    Earn <strong className="text-[#2b6e52]">3 pts</strong> on 1st attempt,{' '}
                    <strong className="text-[#785008]">2 pts</strong> on 2nd attempt,{' '}
                    <strong className="text-[#1f4e5f]">1 pt</strong> on 3rd attempt, and{' '}
                    <strong className="text-[#b42318]">0 pts</strong> after 3+ attempts (69 pts total).
                  </div>
                  <div>
                    Downloadable in{' '}
                    <strong className="text-[#2b6e52]">Google Sheets (.xlsx / .csv)</strong> or{' '}
                    <strong className="text-[#17181a]">PDF</strong> format.
                  </div>
                </div>
              </aside>
            </div>
          </div>
        ) : user.role === 'teacher' ? (
          /* ================= TEACHER DASHBOARD VIEW ================= */
          <div className="space-y-6">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-[#17181a] pb-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="bg-[#f2b705] text-[#17181a] font-bold text-[11px] uppercase tracking-wider px-2.5 py-0.5 rounded-xs">
                  ONTARIO GRADE 7 HISTORY · STRAND B
                </span>
                <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
                  EDUCATOR WORKSPACE
                </span>
              </div>
              <div className="font-mono text-xs text-[#17181a]">
                {user.fullName} · <span className="text-[#56585c]">{user.email}</span>
              </div>
            </header>

            <TeacherDashboardView
              token={token}
              teacherClasses={teacherClasses}
              onTeacherClassesChange={setTeacherClasses}
              onSignOut={handleSignOut}
            />
          </div>
        ) : (
          /* ================= STUDENT WORKSPACE VIEW ================= */
          <div className="space-y-6">
            {/* Top Dossier Bar */}
            <header className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-[#17181a] pb-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="bg-[#f2b705] text-[#17181a] font-bold text-[11px] uppercase tracking-wider px-2.5 py-0.5 rounded-xs">
                  ONTARIO GRADE 7 HISTORY · STRAND B
                </span>
                <span className="text-sm font-semibold text-[#17181a]">
                  {user.fullName}
                </span>
                <span className="font-mono text-xs text-[#56585c]">
                  ({user.email})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {enrolledClasses.length > 0 ? (
                  <span className="font-mono text-xs px-2.5 py-1 rounded-xs bg-[#e6f2ec] text-[#2b6e52] font-medium">
                    CLASS: {enrolledClasses[0].joinCode}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveTab('overview')}
                    className="font-mono text-xs px-2.5 py-1 rounded-xs bg-[#f5e6c4] text-[#785008] font-medium hover:opacity-90"
                  >
                    + JOIN TEACHER CLASS
                  </button>
                )}

                <span className="font-mono text-xs px-2.5 py-1 rounded-xs bg-[#fbf2d9] text-[#785008] font-medium tabular-nums">
                  ★ {totalStars} / 9 STARS
                </span>
                <span className="font-mono text-xs px-2.5 py-1 rounded-xs bg-[#e6eff2] text-[#1f4e5f] font-medium tabular-nums">
                  SCORE: {totalAttemptScore} / {totalMaxAttemptScore} PTS ({overallAttemptPct}%)
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-white border border-[#dedad0] text-[#17181a] hover:bg-[#f1efe8]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            </header>

            {/* Module Navigation Strip */}
            <nav
              aria-label="War of 1812 learning modules"
              className="no-print flex flex-wrap gap-2 border-b border-[#dedad0] pb-3"
            >
              {(
                [
                  { id: 'overview' as const, label: 'Overview', Icon: LayoutDashboard },
                  { id: 'm1' as const, label: '01 Personalities', Icon: BookOpen },
                  { id: 'm2' as const, label: '02 Maps & Theaters', Icon: Compass },
                  { id: 'm3' as const, label: '03 Timeline', Icon: Clock },
                  {
                    id: 'cert' as const,
                    label: certUnlocked ? 'Certificate ✓' : 'Certificate',
                    Icon: Award,
                  },
                ] as const
              ).map(({ id, label, Icon }) => {
                const isActive = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#17181a] text-[#faf9f5]'
                        : 'bg-white border border-[#dedad0] text-[#17181a] hover:bg-[#f1efe8]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {label}
                  </button>
                );
              })}
            </nav>

            {syncError && (
              <div
                role="alert"
                className="px-4 py-2.5 text-xs font-medium text-[#b42318] bg-[#fdeceb] border border-[#b42318] rounded"
              >
                {syncError}
              </div>
            )}

            {/* Active Module Workspace */}
            <main>
              {activeTab === 'overview' && (
                <StudentOverviewView
                  token={token}
                  user={user}
                  enrolledClasses={enrolledClasses}
                  progress={progress}
                  onEnrolledClassesChange={setEnrolledClasses}
                  onOpenModule={(tab) => setActiveTab(tab)}
                />
              )}

              {activeTab === 'm1' && (
                <Module1Personalities
                  state={progress.m1}
                  onSaveDraft={(next) => handleSaveDraft('m1', next)}
                  onCheck={(next) => handleCheckModule('m1', next)}
                  onReset={() => handleResetModule('m1')}
                  onNextModule={() => setActiveTab('m2')}
                />
              )}

              {activeTab === 'm2' && (
                <Module2BattleTheaters
                  state={progress.m2}
                  onSaveDraft={(next) => handleSaveDraft('m2', next)}
                  onCheck={(next) => handleCheckModule('m2', next)}
                  onReset={() => handleResetModule('m2')}
                  onNextModule={() => setActiveTab('m3')}
                />
              )}

              {activeTab === 'm3' && (
                <Module3Timeline
                  state={progress.m3}
                  onSaveDraft={(next) => handleSaveDraft('m3', next)}
                  onCheck={(next) => handleCheckModule('m3', next)}
                  onReset={() => handleResetModule('m3')}
                  onViewCertificate={() => setActiveTab('cert')}
                />
              )}

              {activeTab === 'cert' && (
                <CertificateView
                  user={user}
                  enrolledClasses={enrolledClasses}
                  progress={progress}
                  onOpenModule={(tab) => setActiveTab(tab)}
                />
              )}
            </main>
          </div>
        )}
      </div>

      <footer className="no-print border-t border-[#dedad0] bg-[#f1efe8] py-4 px-4 sm:px-6 lg:px-8 mt-8">
        <div className="max-w-[1240px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-[#56585c] font-mono">
          <span>ONTARIO CURRICULUM · GRADE 7 HISTORY (STRAND B: CANADA, 1800–1850)</span>
          <span>WAR OF 1812 INQUIRY PORTAL</span>
        </div>
      </footer>
    </div>
  );
}
