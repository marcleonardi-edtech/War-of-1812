import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import {
  downloadStudentGoogleSheetsXlsx,
  downloadStudentPdf,
} from '../../lib/reports';
import type {
  EnrolledClassInfo,
  StudentProgressBundle,
  UserProfile,
} from '../../types/academy';

interface CertificateViewProps {
  user: UserProfile;
  enrolledClasses: EnrolledClassInfo[];
  progress: StudentProgressBundle;
  onOpenModule: (tab: 'm1' | 'm2' | 'm3') => void;
}

export function CertificateView({
  user,
  enrolledClasses,
  progress,
  onOpenModule,
}: CertificateViewProps) {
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
  const stars = progress.m1.stars + progress.m2.stars + progress.m3.stars;
  const certUnlocked =
    progress.m1.completed &&
    progress.m2.completed &&
    progress.m3.completed &&
    progress.m1.pct >= 50 &&
    progress.m2.pct >= 50 &&
    progress.m3.pct >= 50;

  const tier =
    overallAttemptPct >= 90
      ? 'HISTORIAN DISTINCTION'
      : overallAttemptPct >= 65
        ? 'ONTARIO STRAND B SCHOLAR'
        : 'CURRICULUM EXPLORER';

  const downloadCertificatePng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 800;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#faf9f5';
    ctx.fillRect(0, 0, 1200, 800);
    ctx.strokeStyle = '#17181a';
    ctx.lineWidth = 8;
    ctx.strokeRect(28, 28, 1144, 744);
    ctx.strokeStyle = '#f2b705';
    ctx.lineWidth = 4;
    ctx.strokeRect(46, 46, 1108, 708);

    ctx.fillStyle = '#f2b705';
    ctx.fillRect(84, 84, 340, 34);
    ctx.fillStyle = '#17181a';
    ctx.font = '700 16px sans-serif';
    ctx.fillText('ONTARIO GRADE 7 HISTORY · STRAND B', 98, 106);

    ctx.fillStyle = '#17181a';
    ctx.font = '600 44px serif';
    ctx.fillText('Certificate of Historical Achievement', 84, 178);

    ctx.strokeStyle = '#17181a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(84, 204);
    ctx.lineTo(1116, 204);
    ctx.stroke();

    ctx.fillStyle = '#1f4e5f';
    ctx.font = '600 18px sans-serif';
    ctx.fillText('THIS CERTIFIES THAT', 84, 260);

    ctx.font = '700 54px serif';
    ctx.fillText(user.fullName, 84, 330);

    ctx.fillStyle = '#17181a';
    ctx.font = '400 22px sans-serif';
    ctx.fillText(
      `Completed all three War of 1812 interactive inquiry modules (${user.email}).`,
      84,
      385
    );

    const cards = [
      {
        label: '01 PERSONALITIES',
        val: `${progress.m1.insights.attemptScore}/${progress.m1.insights.maxAttemptScore} pts`,
      },
      {
        label: '02 MAPS & THEATERS',
        val: `${progress.m2.insights.attemptScore}/${progress.m2.insights.maxAttemptScore} pts`,
      },
      {
        label: '03 TIMELINE',
        val: `${progress.m3.insights.attemptScore}/${progress.m3.insights.maxAttemptScore} pts`,
      },
      { label: 'ATTEMPT SCORE', val: `${totalAttemptScore}/${totalMaxAttemptScore} (${overallAttemptPct}%)` },
    ];
    cards.forEach((c, i) => {
      const x = 84 + i * 260;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, 445, 240, 130);
      ctx.strokeStyle = '#dedad0';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, 445, 240, 130);
      ctx.fillStyle = '#1f4e5f';
      ctx.font = '600 14px monospace';
      ctx.fillText(c.label, x + 20, 482);
      ctx.fillStyle = '#17181a';
      ctx.font = '700 32px serif';
      ctx.fillText(c.val, x + 20, 540);
    });

    const dateStr = new Date().toLocaleDateString('en-CA', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    ctx.fillStyle = '#17181a';
    ctx.font = '600 18px sans-serif';
    ctx.fillText(`Stars Earned: ${stars} / 9`, 84, 665);
    ctx.fillText(`Issued: ${dateStr}`, 840, 665);

    const dataUrl = canvas.toDataURL('image/png');
    const safeName = user.fullName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `war-of-1812-certificate-${safeName}.png`;
    a.click();
  };

  if (!certUnlocked) {
    const items = [
      { tab: 'm1' as const, title: '01 · Main Personalities', st: progress.m1 },
      { tab: 'm2' as const, title: '02 · Maps & Battle Theaters', st: progress.m2 },
      { tab: 'm3' as const, title: '03 · Timeline Sequencing', st: progress.m3 },
    ];

    return (
      <div className="bg-white border border-[#dedad0] rounded-md p-6 max-w-2xl mx-auto">
        <span className="inline-block bg-[#f2b705] text-[#17181a] font-bold text-[11px] uppercase tracking-wider px-2 py-0.5 rounded-xs">
          COMPLETION REQUIRED
        </span>
        <h2 className="font-headline text-2xl font-semibold text-[#17181a] mt-3">
          Your Certificate Is Almost Ready
        </h2>
        <p className="text-sm text-[#56585c] mt-1.5 leading-relaxed">
          Complete and check all three interactive modules with at least{' '}
          <strong className="text-[#17181a]">50% accuracy</strong> each to unlock your official
          War of 1812 Certificate of Achievement.
        </p>

        <div className="space-y-3 my-6">
          {items.map((it) => {
            const passed = it.st.completed && it.st.pct >= 50;
            return (
              <div
                key={it.tab}
                className="flex flex-wrap items-center justify-between gap-3 p-3.5 border border-[#dedad0] rounded"
              >
                <div>
                  <strong className="text-sm text-[#17181a]">{it.title}</strong>
                  <span className="block font-mono text-xs text-[#56585c]">
                    {it.st.completed
                      ? `Attempt Score: ${it.st.insights.attemptScore}/${it.st.insights.maxAttemptScore} pts · Accuracy: ${it.st.pct}% (Min 50%)`
                      : 'Not yet checked'}
                  </span>
                </div>
                {passed ? (
                  <span className="font-mono text-xs font-medium px-2 py-1 rounded-xs bg-[#e6f2ec] text-[#2b6e52]">
                    PASSED ✓
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenModule(it.tab)}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-[#17181a] text-[#faf9f5] rounded hover:bg-[#1f4e5f] transition-colors"
                  >
                    Complete Module
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="pt-4 border-t border-[#dedad0] flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              downloadStudentGoogleSheetsXlsx(user, enrolledClasses, progress)
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded bg-[#2b6e52] text-white hover:opacity-95"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Download Progress (Google Sheets .xlsx)
          </button>
          <button
            type="button"
            onClick={() => downloadStudentPdf(user, enrolledClasses, progress)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded bg-[#17181a] text-white hover:bg-[#1f4e5f]"
          >
            <FileText className="w-4 h-4" />
            Download Progress Report (PDF)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="no-print flex flex-wrap justify-center gap-2.5 mb-6">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded bg-[#17181a] text-[#faf9f5] hover:bg-[#1f4e5f]"
        >
          <Printer className="w-4 h-4" />
          Print Certificate
        </button>
        <button
          type="button"
          onClick={downloadCertificatePng}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded bg-[#f2b705] text-[#17181a] hover:bg-[#f5e6c4]"
        >
          <Download className="w-4 h-4" />
          Download Certificate (PNG)
        </button>
        <button
          type="button"
          onClick={() =>
            downloadStudentGoogleSheetsXlsx(user, enrolledClasses, progress)
          }
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded bg-[#2b6e52] text-white hover:opacity-95"
        >
          <FileSpreadsheet className="w-4 h-4" />
          Progress Sheet (.xlsx)
        </button>
        <button
          type="button"
          onClick={() => downloadStudentPdf(user, enrolledClasses, progress)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded bg-white border border-[#dedad0] text-[#17181a] hover:bg-[#f1efe8]"
        >
          <FileText className="w-4 h-4" />
          Progress Report (PDF)
        </button>
      </div>

      <div className="bg-white border-[3px] border-[#17181a] shadow-[inset_0_0_0_6px_#faf9f5,inset_0_0_0_8px_#f2b705] p-8 sm:p-12 rounded max-w-4xl mx-auto">
        <div className="border-b-[1.5px] border-[#17181a] pb-4 mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-block bg-[#f2b705] text-[#17181a] font-bold text-[11px] uppercase tracking-wider px-2 py-0.5 rounded-xs">
              ONTARIO CURRICULUM · GRADE 7 HISTORY
            </span>
            <p className="font-mono text-xs text-[#56585c] uppercase tracking-wider mt-1.5">
              STRAND B: CANADA, 1800–1850: CONFLICT AND CHALLENGES
            </p>
          </div>
          <span className="font-mono text-xs font-medium px-2.5 py-1 rounded-xs bg-[#f5e6c4] text-[#785008]">
            {tier}
          </span>
        </div>

        <p className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
          THIS CERTIFIES THAT
        </p>
        <div className="font-headline text-3xl sm:text-4xl font-bold text-[#1f4e5f] my-2">
          {user.fullName}
        </div>
        <p className="font-mono text-xs text-[#56585c] mb-4">{user.email}</p>

        <p className="text-sm sm:text-base text-[#56585c] leading-relaxed">
          Has successfully investigated the causes, Indigenous and colonial alliances, geographic
          battle theaters, and chronological milestones of the{' '}
          <strong className="text-[#17181a]">War of 1812</strong>, demonstrating mastery across all
          three curriculum activities.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 my-6">
          {[
            {
              label: '01 · PERSONALITIES',
              val: `${progress.m1.insights.attemptScore}/${progress.m1.insights.maxAttemptScore} pts`,
              sub: `${progress.m1.stars}★ · ${progress.m1.pct}% matched`,
            },
            {
              label: '02 · MAPS & THEATERS',
              val: `${progress.m2.insights.attemptScore}/${progress.m2.insights.maxAttemptScore} pts`,
              sub: `${progress.m2.stars}★ · ${progress.m2.pct}% matched`,
            },
            {
              label: '03 · TIMELINE',
              val: `${progress.m3.insights.attemptScore}/${progress.m3.insights.maxAttemptScore} pts`,
              sub: `${progress.m3.stars}★ · ${progress.m3.pct}% matched`,
            },
            {
              label: 'TOTAL ATTEMPT SCORE',
              val: `${totalAttemptScore} / ${totalMaxAttemptScore} pts`,
              sub: `${overallAttemptPct}% (3 / 2 / 1 / 0 rubric)`,
            },
          ].map((card) => (
            <div
              key={card.label}
              className="bg-[#faf9f5] border border-[#dedad0] rounded p-3.5"
            >
              <span className="font-mono text-[11px] text-[#56585c] uppercase tracking-wider">
                {card.label}
              </span>
              <div className="font-headline text-xl font-semibold text-[#17181a] tabular-nums mt-1">
                {card.val}
              </div>
              <span className="block font-mono text-[10px] text-[#56585c] mt-0.5 tabular-nums">
                {card.sub}
              </span>
            </div>
          ))}
        </div>

        <div className="border-t-[1.5px] border-[#17181a] pt-4 flex flex-wrap justify-between items-end gap-4">
          <div>
            <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
              TOTAL STARS EARNED
            </span>
            <div className="font-bold text-[#785008] mt-1">★ {stars} / 9 Stars Earned</div>
          </div>
          <div className="text-right">
            <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
              DATE COMPLETED
            </span>
            <div className="font-mono text-sm text-[#17181a] mt-1">
              {new Date().toLocaleDateString('en-CA', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
