import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCopy,
  FileSpreadsheet,
  FileText,
  LogOut,
  Plus,
} from 'lucide-react';
import { VOCAB_TERMS } from '../data/war1812';
import { joinTeacherClass, leaveTeacherClass } from '../lib/api';
import {
  buildStudentSheetRows,
  copyRowsForGoogleSheets,
  downloadStudentCsv,
  downloadStudentGoogleSheetsXlsx,
  downloadStudentPdf,
} from '../lib/reports';
import {
  AttemptInsightStrip,
  aggregateInsights,
  getAccuracySignal,
} from './war1812/AttemptInsightStrip';
import type {
  EnrolledClassInfo,
  StudentProgressBundle,
  UserProfile,
} from '../types/academy';

interface StudentOverviewViewProps {
  token: string;
  user: UserProfile;
  enrolledClasses: EnrolledClassInfo[];
  progress: StudentProgressBundle;
  onEnrolledClassesChange: (classes: EnrolledClassInfo[]) => void;
  onOpenModule: (tab: 'm1' | 'm2' | 'm3') => void;
}

function renderStars(count: number) {
  return (
    <span className="inline-flex items-center gap-0.5 text-[#d99000]" aria-label={`${count} of 3 stars`}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < count ? 'text-[#d99000]' : 'text-[#dedad0]'}>
          ★
        </span>
      ))}
    </span>
  );
}

export function StudentOverviewView({
  token,
  user,
  enrolledClasses,
  progress,
  onEnrolledClassesChange,
  onOpenModule,
}: StudentOverviewViewProps) {
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinSuccess, setJoinSuccess] = useState<string | null>(null);
  const [copiedSheets, setCopiedSheets] = useState(false);

  const completedCount =
    (progress.m1.completed ? 1 : 0) +
    (progress.m2.completed ? 1 : 0) +
    (progress.m3.completed ? 1 : 0);
  const stars = progress.m1.stars + progress.m2.stars + progress.m3.stars;
  const certUnlocked =
    progress.m1.completed &&
    progress.m2.completed &&
    progress.m3.completed &&
    progress.m1.pct >= 50 &&
    progress.m2.pct >= 50 &&
    progress.m3.pct >= 50;

  const overallInsights = aggregateInsights([
    progress.m1.insights,
    progress.m2.insights,
    progress.m3.insights,
  ]);
  const overallSignal = getAccuracySignal(overallInsights);

  const handleJoinClass = async (e: FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    setJoinSuccess(null);
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) {
      setJoinError('Enter the class join code provided by your teacher.');
      return;
    }
    setJoining(true);
    try {
      const res = await joinTeacherClass(token, cleaned);
      onEnrolledClassesChange(res.enrolledClasses);
      setJoinCode('');
      setJoinSuccess(
        `Connected to class code ${cleaned}. Your War of 1812 progress now syncs to your teacher's dashboard.`
      );
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Unable to join class.');
    } finally {
      setJoining(false);
    }
  };

  const handleLeaveClass = async (classId: string) => {
    try {
      const res = await leaveTeacherClass(token, classId);
      onEnrolledClassesChange(res.enrolledClasses);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Unable to leave class.');
    }
  };

  const handleCopySheets = async () => {
    const rows = buildStudentSheetRows(user, enrolledClasses, progress);
    await copyRowsForGoogleSheets(rows);
    setCopiedSheets(true);
    setTimeout(() => setCopiedSheets(false), 2500);
  };

  const modulesMeta = [
    {
      tab: 'm1' as const,
      idx: '01',
      title: 'Main Personalities',
      desc: 'Match Brock, Tecumseh, Laura Secord, Charles de Salaberry, and Richard Pierpoint to their roles and significance.',
      state: progress.m1,
      placedCount:
        Object.keys(progress.m1.roles).length +
        Object.keys(progress.m1.sigs).length,
      totalItems: 10,
    },
    {
      tab: 'm2' as const,
      idx: '02',
      title: 'Maps & Battle Theaters',
      desc: 'Explore the Great Lakes and St. Lawrence vector map and classify battles into Upper or Lower Canada.',
      state: progress.m2,
      placedCount: Object.keys(progress.m2.placements).length,
      totalItems: 6,
    },
    {
      tab: 'm3' as const,
      idx: '03',
      title: 'Timeline Sequencing',
      desc: 'Sequence seven key milestones from the 1812 trade blockades to the 1814 Treaty of Ghent.',
      state: progress.m3,
      placedCount: progress.m3.slots.filter(Boolean).length,
      totalItems: 7,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-3xl sm:text-4xl font-semibold text-[#17181a] tracking-tight">
          Welcome back, {user.fullName}
        </h1>
        <p className="text-base font-semibold text-[#1f4e5f] mt-1">
          Complete all three modules with at least 50% accuracy to earn your War of 1812 Certificate of Achievement.
        </p>
      </div>

      {/* 4-Card KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#dedad0] rounded-md p-4">
          <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
            MODULES COMPLETED
          </span>
          <div className="font-headline text-2xl font-semibold text-[#17181a] tabular-nums mt-1">
            {completedCount} / 3
          </div>
          <span className="font-mono text-[11px] text-[#1f4e5f] uppercase tracking-wider">
            STRAND B PROGRESS
          </span>
        </div>

        <div className="bg-white border border-[#dedad0] rounded-md p-4">
          <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
            TOTAL ATTEMPT SCORE
          </span>
          <div className="font-headline text-2xl font-semibold text-[#17181a] tabular-nums mt-1">
            {overallInsights.attemptScore} / {overallInsights.maxAttemptScore} pts
          </div>
          <span className="font-mono text-[11px] text-[#1f4e5f] uppercase tracking-wider tabular-nums">
            {overallInsights.attemptPct}% WEIGHTED SCORE
          </span>
        </div>

        <div className="bg-white border border-[#dedad0] rounded-md p-4">
          <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
            ATTEMPT SCORE SPLIT
          </span>
          <div className="font-headline text-xl font-semibold text-[#17181a] tabular-nums mt-1.5">
            {overallInsights.firstAttemptScore} · {overallInsights.secondAttemptScore} ·{' '}
            {overallInsights.thirdAttemptScore} pts
          </div>
          <span className="font-mono text-[11px] text-[#785008] uppercase tracking-wider">
            1ST (×3) · 2ND (×2) · 3RD (×1) · &gt;3 = 0
          </span>
        </div>

        <div className="bg-white border border-[#dedad0] rounded-md p-4">
          <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
            STARS &amp; CERTIFICATE
          </span>
          <div
            className={`font-headline text-xl font-semibold mt-1.5 ${
              certUnlocked ? 'text-[#2b6e52]' : 'text-[#17181a]'
            }`}
          >
            {certUnlocked ? 'Unlocked!' : `${stars} / 9 ★`}
          </div>
          <span className="font-mono text-[11px] text-[#1f4e5f] uppercase tracking-wider">
            {certUnlocked ? `${stars} / 9 STARS EARNED` : '50%+ PER MODULE TO UNLOCK'}
          </span>
        </div>
      </div>

      {/* Attempt Score Breakdown Panel */}
      <div className="bg-white border border-[#dedad0] rounded-md p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
              ATTEMPT SCORE BREAKDOWN · 3 / 2 / 1 / 0 RUBRIC
            </span>
            <h2 className="font-headline text-xl font-semibold text-[#17181a] mt-0.5 tabular-nums">
              Attempt Score: {overallInsights.attemptScore} / {overallInsights.maxAttemptScore} pts (
              {overallInsights.attemptPct}%)
            </h2>
          </div>
          <span
            className={`font-mono text-xs font-medium px-2.5 py-1 rounded-xs ${overallSignal.toneClass}`}
          >
            {overallSignal.label}
          </span>
        </div>
        <p className="text-sm text-[#56585c]">
          Correct answers earn <strong>3 pts</strong> on the 1st attempt, <strong>2 pts</strong> on the 2nd attempt, <strong>1 pt</strong> on the 3rd attempt, and <strong>0 pts</strong> after more than 3 attempts.
        </p>
        <AttemptInsightStrip insights={overallInsights} />
      </div>

      {/* Teacher Class Connection + Downloadable Progress Reports */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-[#dedad0] rounded-md p-5">
          <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
            CLASSROOM ENROLLMENT
          </span>
          <h2 className="font-headline text-xl font-semibold text-[#17181a] mt-0.5">
            Connect to Your Teacher&apos;s Class
          </h2>
          <p className="text-sm text-[#56585c] mt-1 mb-4">
            Enter the class code provided by your teacher so your progress and scores appear on the Teacher Dashboard.
          </p>

          <form onSubmit={handleJoinClass} className="flex flex-wrap sm:flex-nowrap gap-2.5">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Enter class code (e.g. 1812-7K2P)"
              aria-label="Teacher class join code"
              className="flex-1 min-h-[44px] px-3 py-2 text-sm border border-[#dedad0] rounded bg-[#faf9f5] font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#1f4e5f]"
            />
            <button
              type="submit"
              disabled={joining}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded bg-[#17181a] text-[#faf9f5] hover:bg-[#1f4e5f] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              {joining ? 'Joining...' : 'Join Class'}
            </button>
          </form>

          {joinError && (
            <p className="mt-2.5 text-xs font-medium text-[#b42318]">{joinError}</p>
          )}
          {joinSuccess && (
            <p className="mt-2.5 text-xs font-medium text-[#2b6e52]">{joinSuccess}</p>
          )}

          <div className="mt-4 pt-3 border-t border-[#dedad0] space-y-2">
            {enrolledClasses.length === 0 ? (
              <p className="text-xs text-[#56585c]">
                Not yet connected to a teacher class. Ask your teacher for their join code above.
              </p>
            ) : (
              enrolledClasses.map((cls) => (
                <div
                  key={cls.classId}
                  className="flex items-center justify-between gap-3 py-2 border-b border-[#f1efe8] last:border-b-0"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#17181a] truncate">
                      {cls.className}
                    </div>
                    <div className="text-xs text-[#56585c] truncate">
                      {cls.subject} · Teacher: {cls.teacherName} · Code:{' '}
                      <span className="font-mono font-semibold text-[#17181a]">
                        {cls.joinCode}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLeaveClass(cls.classId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#56585c] hover:text-[#b42318] hover:bg-[#fdeceb] rounded transition-colors whitespace-nowrap shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Leave
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Download Progress Report Card */}
        <div
          id="student-reports-panel"
          className="lg:col-span-6 bg-white border border-[#dedad0] rounded-md p-5"
        >
          <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
            PROGRESS EXPORTS
          </span>
          <h2 className="font-headline text-xl font-semibold text-[#17181a] mt-0.5">
            Download My Progress Report
          </h2>
          <p className="text-sm text-[#56585c] mt-1 mb-4">
            Save your War of 1812 module scores, stars, and completion summary in Google Sheets or PDF format.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() =>
                downloadStudentGoogleSheetsXlsx(user, enrolledClasses, progress)
              }
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded bg-[#2b6e52] text-white hover:opacity-95 transition-opacity whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              Google Sheets (.xlsx)
            </button>

            <button
              type="button"
              onClick={() => downloadStudentPdf(user, enrolledClasses, progress)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded bg-[#17181a] text-[#faf9f5] hover:bg-[#1f4e5f] transition-colors whitespace-nowrap"
            >
              <FileText className="w-4 h-4 shrink-0" />
              PDF Report (.pdf)
            </button>

            <button
              type="button"
              onClick={() => downloadStudentCsv(user, enrolledClasses, progress)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] text-xs font-semibold rounded bg-[#f1efe8] text-[#17181a] border border-[#dedad0] hover:bg-[#e6e2d6] transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              Download CSV (.csv)
            </button>

            <button
              type="button"
              onClick={handleCopySheets}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] text-xs font-semibold rounded bg-[#f1efe8] text-[#17181a] border border-[#dedad0] hover:bg-[#e6e2d6] transition-colors whitespace-nowrap"
            >
              {copiedSheets ? (
                <CheckCircle2 className="w-4 h-4 text-[#2b6e52] shrink-0" />
              ) : (
                <ClipboardCopy className="w-4 h-4 shrink-0" />
              )}
              {copiedSheets ? 'Copied! Paste in Google Sheets' : 'Copy for Google Sheets'}
            </button>
          </div>
        </div>
      </div>

      {/* 3 Curriculum Module Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {modulesMeta.map((m) => {
          const btnLabel = m.state.completed
            ? 'Review / Retry'
            : m.placedCount > 0
              ? 'Continue Activity'
              : 'Start Activity';

          return (
            <div
              key={m.tab}
              className="bg-white border border-[#dedad0] rounded-md p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="font-mono text-xs font-semibold text-[#1f4e5f] bg-[#f1efe8] px-2 py-0.5 rounded-xs">
                    {m.idx}
                  </span>
                  <span
                    className={`font-mono text-[11px] font-medium uppercase px-2 py-0.5 rounded-xs ${
                      m.state.completed
                        ? 'bg-[#e6f2ec] text-[#2b6e52]'
                        : m.placedCount > 0
                          ? 'bg-[#f5e6c4] text-[#785008]'
                          : 'bg-[#f1efe8] text-[#56585c]'
                    }`}
                  >
                    {m.state.completed
                      ? `COMPLETED · ${m.state.insights.attemptScore}/${m.state.insights.maxAttemptScore} PTS (${m.state.insights.attemptPct}%)`
                      : m.placedCount > 0
                        ? `IN PROGRESS (${m.placedCount}/${m.totalItems})`
                        : 'NOT STARTED'}
                  </span>
                </div>

                <h3 className="font-headline text-xl font-semibold text-[#17181a]">
                  {m.title}
                </h3>
                <p className="text-sm text-[#56585c] mt-1.5 leading-relaxed">
                  {m.desc}
                </p>
              </div>

              <div className="space-y-3">
                <div className="pt-3 border-t border-[#dedad0]">
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#56585c] mb-1.5">
                    <span>ATTEMPT SCORE BREAKDOWN</span>
                    <span>
                      {m.state.insights.checkCount === 0
                        ? '0 CHECKS'
                        : `${m.state.insights.checkCount} ${
                            m.state.insights.checkCount === 1 ? 'CHECK' : 'CHECKS'
                          }`}
                    </span>
                  </div>
                  <AttemptInsightStrip insights={m.state.insights} compact />
                </div>

                <div className="border-t border-[#dedad0] pt-3 flex items-center justify-between gap-3">
                  <div>
                    {renderStars(m.state.stars)}
                    <div className="font-mono text-[11px] text-[#17181a] font-semibold uppercase tracking-wider mt-0.5 tabular-nums">
                      SCORE: {m.state.insights.attemptScore} / {m.state.insights.maxAttemptScore} PTS
                    </div>
                    <div className="font-mono text-[10px] text-[#56585c] uppercase tracking-wider tabular-nums">
                      {m.state.score} / {m.totalItems} ITEMS MATCHED
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenModule(m.tab)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded bg-[#17181a] text-[#faf9f5] hover:bg-[#1f4e5f] transition-colors whitespace-nowrap"
                  >
                    {btnLabel}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Field Reference Vocabulary */}
      <div className="bg-[#f1efe8] border-t-[1.5px] border-[#17181a] rounded p-5">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-[#dedad0] pb-2.5 mb-3">
          <span className="bg-[#f2b705] text-[#17181a] font-bold text-[11px] uppercase tracking-wider px-2 py-0.5 rounded-xs">
            FIELD REFERENCE
          </span>
          <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
            KEY CONCEPTS &amp; VOCABULARY (ONTARIO STRAND B)
          </span>
        </div>
        <p className="text-sm text-[#56585c] mb-4">
          Review these core terms before tackling the matching, mapping, and timeline challenges.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {VOCAB_TERMS.map((v) => (
            <details
              key={v.term}
              className="bg-white border border-[#dedad0] rounded p-3"
            >
              <summary className="font-semibold text-sm text-[#17181a] cursor-pointer">
                {v.term}
              </summary>
              <p className="text-xs text-[#56585c] mt-2 leading-relaxed">{v.def}</p>
            </details>
          ))}
        </div>
      </div>
    </div>
  );
}
