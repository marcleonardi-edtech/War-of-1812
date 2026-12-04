import type { ModuleAttemptInsights } from '../../types/academy';

interface AttemptInsightStripProps {
  insights: ModuleAttemptInsights;
  compact?: boolean;
}

export function getAccuracySignal(insights: ModuleAttemptInsights): {
  label: string;
  toneClass: string;
} {
  if (insights.checkCount === 0) {
    return {
      label: 'No checks yet',
      toneClass: 'bg-[#f1efe8] text-[#56585c]',
    };
  }

  const solved =
    insights.firstTryCorrect +
    insights.secondTryCorrect +
    insights.thirdTryCorrect +
    insights.overThreeTryCorrect;

  if (
    insights.overThreeTryCorrect >= Math.max(2, Math.ceil(insights.totalItems * 0.25)) ||
    insights.checkCount >= 5
  ) {
    return {
      label: 'Many retries (>3 = 0 pts)',
      toneClass: 'bg-[#fdeceb] text-[#b42318]',
    };
  }

  if (insights.attemptPct >= 80 && insights.checkCount <= 2) {
    return {
      label: 'Strong 1st-attempt score',
      toneClass: 'bg-[#e6f2ec] text-[#2b6e52]',
    };
  }

  if (solved === 0) {
    return {
      label: 'Needs review',
      toneClass: 'bg-[#fdeceb] text-[#b42318]',
    };
  }

  return {
    label: 'Revised across attempts',
    toneClass: 'bg-[#f5e6c4] text-[#785008]',
  };
}

export function aggregateInsights(
  list: ModuleAttemptInsights[]
): ModuleAttemptInsights {
  const sum = list.reduce(
    (acc, cur) => ({
      checkCount: acc.checkCount + cur.checkCount,
      resetCount: acc.resetCount + cur.resetCount,
      firstTryCorrect: acc.firstTryCorrect + cur.firstTryCorrect,
      secondTryCorrect: acc.secondTryCorrect + cur.secondTryCorrect,
      thirdTryCorrect: acc.thirdTryCorrect + cur.thirdTryCorrect,
      overThreeTryCorrect: acc.overThreeTryCorrect + cur.overThreeTryCorrect,
      incorrectOrUnanswered: acc.incorrectOrUnanswered + cur.incorrectOrUnanswered,
      totalItems: acc.totalItems + cur.totalItems,
      firstAttemptScore: acc.firstAttemptScore + cur.firstAttemptScore,
      secondAttemptScore: acc.secondAttemptScore + cur.secondAttemptScore,
      thirdAttemptScore: acc.thirdAttemptScore + cur.thirdAttemptScore,
      attemptScore: acc.attemptScore + cur.attemptScore,
      maxAttemptScore: acc.maxAttemptScore + cur.maxAttemptScore,
    }),
    {
      checkCount: 0,
      resetCount: 0,
      firstTryCorrect: 0,
      secondTryCorrect: 0,
      thirdTryCorrect: 0,
      overThreeTryCorrect: 0,
      incorrectOrUnanswered: 0,
      totalItems: 0,
      firstAttemptScore: 0,
      secondAttemptScore: 0,
      thirdAttemptScore: 0,
      attemptScore: 0,
      maxAttemptScore: 0,
    }
  );

  return {
    ...sum,
    attemptPct:
      sum.maxAttemptScore > 0
        ? Math.round((sum.attemptScore / sum.maxAttemptScore) * 100)
        : 0,
  };
}

export function AttemptInsightStrip({
  insights,
  compact = false,
}: AttemptInsightStripProps) {
  const total = Math.max(1, insights.totalItems);
  const w1 = (insights.firstTryCorrect / total) * 100;
  const w2 = (insights.secondTryCorrect / total) * 100;
  const w3 = (insights.thirdTryCorrect / total) * 100;
  const w4 = (insights.overThreeTryCorrect / total) * 100;

  return (
    <div className="space-y-2">
      {/* Segmented proportion bar */}
      <div
        className="w-full h-2.5 bg-[#f1efe8] rounded-xs overflow-hidden flex border border-[#dedad0]"
        role="img"
        aria-label={`Attempt score breakdown: 1st attempt ${insights.firstAttemptScore} pts (${insights.firstTryCorrect} items), 2nd attempt ${insights.secondAttemptScore} pts (${insights.secondTryCorrect} items), 3rd attempt ${insights.thirdAttemptScore} pts (${insights.thirdTryCorrect} items), over 3 attempts 0 pts (${insights.overThreeTryCorrect} items)`}
      >
        {w1 > 0 && (
          <div
            style={{ width: `${w1}%` }}
            className="bg-[#2b6e52] h-full"
            title={`1st Attempt: ${insights.firstTryCorrect} × 3 = ${insights.firstAttemptScore} pts`}
          />
        )}
        {w2 > 0 && (
          <div
            style={{ width: `${w2}%` }}
            className="bg-[#d99000] h-full"
            title={`2nd Attempt: ${insights.secondTryCorrect} × 2 = ${insights.secondAttemptScore} pts`}
          />
        )}
        {w3 > 0 && (
          <div
            style={{ width: `${w3}%` }}
            className="bg-[#1f4e5f] h-full"
            title={`3rd Attempt: ${insights.thirdTryCorrect} × 1 = ${insights.thirdAttemptScore} pts`}
          />
        )}
        {w4 > 0 && (
          <div
            style={{ width: `${w4}%` }}
            className="bg-[#b42318] h-full"
            title={`>3 Attempts: ${insights.overThreeTryCorrect} × 0 = 0 pts`}
          />
        )}
      </div>

      {/* Explicit numeric legend (3 / 2 / 1 / 0 scoring format) */}
      <div
        className={`grid ${
          compact ? 'grid-cols-2 gap-1.5' : 'grid-cols-2 sm:grid-cols-4 gap-2'
        } font-mono text-[11px] tabular-nums`}
      >
        <div className="flex items-center justify-between gap-1 px-2 py-1 rounded-xs bg-[#e6f2ec] text-[#2b6e52]">
          <span>1st (×3)</span>
          <strong>{insights.firstAttemptScore} pts</strong>
        </div>
        <div className="flex items-center justify-between gap-1 px-2 py-1 rounded-xs bg-[#fbf2d9] text-[#785008]">
          <span>2nd (×2)</span>
          <strong>{insights.secondAttemptScore} pts</strong>
        </div>
        <div className="flex items-center justify-between gap-1 px-2 py-1 rounded-xs bg-[#e6eff2] text-[#1f4e5f]">
          <span>3rd (×1)</span>
          <strong>{insights.thirdAttemptScore} pts</strong>
        </div>
        <div className="flex items-center justify-between gap-1 px-2 py-1 rounded-xs bg-[#fdeceb] text-[#b42318]">
          <span>&gt;3 (×0)</span>
          <strong>0 pts ({insights.overThreeTryCorrect})</strong>
        </div>
      </div>
    </div>
  );
}
