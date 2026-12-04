import { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle, RotateCcw } from 'lucide-react';
import { PERSONALITIES } from '../../data/war1812';
import type { Module1State } from '../../types/academy';

interface Module1PersonalitiesProps {
  state: Module1State;
  onSaveDraft: (next: { roles: Record<string, string>; sigs: Record<string, string> }) => void;
  onCheck: (next: { roles: Record<string, string>; sigs: Record<string, string> }) => Promise<void> | void;
  onReset: () => Promise<void> | void;
  onNextModule: () => void;
}

function shuffleDeterministic<T>(items: T[], seedOrder: string[]): T[] {
  const copy = [...items];
  copy.sort((a, b) => {
    const ka = seedOrder.indexOf((a as unknown as { id: string }).id);
    const kb = seedOrder.indexOf((b as unknown as { id: string }).id);
    return ka - kb;
  });
  return copy;
}

export function Module1Personalities({
  state,
  onSaveDraft,
  onCheck,
  onReset,
  onNextModule,
}: Module1PersonalitiesProps) {
  const [selection, setSelection] = useState<{
    kind: 'role' | 'sig';
    id: string;
  } | null>(null);
  const [armedReset, setArmedReset] = useState(false);
  const [checking, setChecking] = useState(false);

  const orderedRoles = useMemo(
    () =>
      shuffleDeterministic(PERSONALITIES, [
        'salaberry',
        'brock',
        'pierpoint',
        'secord',
        'tecumseh',
      ]),
    []
  );
  const orderedSigs = useMemo(
    () =>
      shuffleDeterministic(PERSONALITIES, [
        'tecumseh',
        'secord',
        'brock',
        'pierpoint',
        'salaberry',
      ]),
    []
  );

  const usedRoles = new Set(Object.values(state.roles));
  const usedSigs = new Set(Object.values(state.sigs));
  const availRoles = orderedRoles.filter((r) => !usedRoles.has(r.id));
  const availSigs = orderedSigs.filter((s) => !usedSigs.has(s.id));

  const placeToken = (
    figureId: string,
    slotKind: 'role' | 'sig',
    tokenId: string
  ) => {
    const nextRoles = { ...state.roles };
    const nextSigs = { ...state.sigs };
    const targetMap = slotKind === 'role' ? nextRoles : nextSigs;

    for (const key of Object.keys(targetMap)) {
      if (targetMap[key] === tokenId) {
        delete targetMap[key];
      }
    }
    targetMap[figureId] = tokenId;
    setSelection(null);
    onSaveDraft({ roles: nextRoles, sigs: nextSigs });
  };

  const handleSlotClick = (figureId: string, slotKind: 'role' | 'sig') => {
    const targetMap = slotKind === 'role' ? state.roles : state.sigs;
    if (selection && selection.kind === slotKind) {
      placeToken(figureId, slotKind, selection.id);
      return;
    }
    if (targetMap[figureId]) {
      const nextRoles = { ...state.roles };
      const nextSigs = { ...state.sigs };
      if (slotKind === 'role') delete nextRoles[figureId];
      else delete nextSigs[figureId];
      onSaveDraft({ roles: nextRoles, sigs: nextSigs });
    }
  };

  const handleCheck = async () => {
    setChecking(true);
    try {
      await onCheck({ roles: state.roles, sigs: state.sigs });
    } finally {
      setChecking(false);
    }
  };

  const handleResetClick = async () => {
    if (!armedReset) {
      setArmedReset(true);
      setTimeout(() => setArmedReset(false), 3500);
      return;
    }
    setArmedReset(false);
    setSelection(null);
    await onReset();
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-[#17181a] pb-2 mb-4">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-semibold text-[#1f4e5f] bg-[#f1efe8] px-2 py-0.5 rounded-xs tracking-wider">
            01
          </span>
          <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
            Personalities, Roles &amp; Historical Significance
          </span>
        </div>
        <span
          className={`font-mono text-xs font-medium uppercase px-2 py-0.5 rounded-xs ${
            state.completed
              ? 'bg-[#e6f2ec] text-[#2b6e52]'
              : 'bg-[#f5e6c4] text-[#785008]'
          }`}
        >
          {state.completed
            ? `COMPLETED · ${state.insights.attemptScore}/${state.insights.maxAttemptScore} PTS`
            : 'IN PROGRESS'}
        </span>
      </div>

      <h2 className="font-headline text-2xl sm:text-3xl font-semibold text-[#17181a] tracking-tight">
        Main Personalities of the War of 1812
      </h2>
      <p className="text-base font-semibold text-[#1f4e5f] mt-1">
        Match each historical figure to both their Role &amp; Alliance and their Key Historical Significance.
      </p>

      {/* Activity Toolbar */}
      <div className="mt-4 mb-5 bg-[#f1efe8] border-t-[1.5px] border-[#17181a] rounded p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={checking}
            onClick={handleCheck}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold rounded bg-[#17181a] text-[#faf9f5] hover:bg-[#1f4e5f] transition-colors whitespace-nowrap"
          >
            <CheckCircle className="w-4 h-4" />
            {checking ? 'Checking...' : 'Check Answers'}
          </button>
          <button
            type="button"
            onClick={handleResetClick}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold rounded bg-white text-[#17181a] border border-[#dedad0] hover:bg-[#faf9f5] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            {armedReset ? 'Click again to confirm reset' : 'Reset Module'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-xs font-medium uppercase px-2.5 py-1 rounded-xs bg-[#e6eff2] text-[#1f4e5f] tabular-nums">
            SCORE: {state.insights.attemptScore} / {state.insights.maxAttemptScore} PTS ·{' '}
            {state.score}/10 ITEMS
          </span>
          <button
            type="button"
            onClick={onNextModule}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded bg-white text-[#17181a] border border-[#dedad0] hover:bg-[#f1efe8] transition-colors whitespace-nowrap"
          >
            Next: Maps &amp; Theaters
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Selection Tip Banner */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded border mb-4 text-sm ${
          selection
            ? 'bg-[#f5e6c4] border-[#785008] text-[#17181a]'
            : 'bg-white border-[#dedad0] text-[#17181a]'
        }`}
      >
        <span>
          {selection ? (
            <>
              <strong>
                Selected ({selection.kind === 'role' ? 'Role Card' : 'Significance Card'}):
              </strong>{' '}
              Click or tap a matching dashed slot to place it.
            </>
          ) : (
            <>
              <strong>Tip:</strong> Drag any card into a matching slot—or{' '}
              <strong>click/tap a card</strong> to select it, then click/tap a dashed slot to place it.
            </>
          )}
        </span>
        {selection && (
          <button
            type="button"
            onClick={() => setSelection(null)}
            className="px-3 py-1 text-xs font-semibold bg-white border border-[#dedad0] rounded hover:bg-[#f1efe8]"
          >
            Clear Selection
          </button>
        )}
      </div>

      {/* Feedback Banner */}
      {state.checked && (
        <div
          className={`mb-5 px-4 py-3 rounded border text-sm font-medium space-y-1.5 ${
            state.pct >= 70
              ? 'bg-[#e6f2ec] border-[#2b6e52] text-[#2b6e52]'
              : state.pct >= 50
                ? 'bg-[#fbf2d9] border-[#9a6700] text-[#785008]'
                : 'bg-[#fdeceb] border-[#b42318] text-[#b42318]'
          }`}
        >
          <div>
            You matched {state.score} out of 10 items accurately — Attempt Score:{' '}
            <strong>
              {state.insights.attemptScore} / {state.insights.maxAttemptScore} pts
            </strong>{' '}
            ({state.insights.attemptPct}% · {state.stars}★).{' '}
            {state.pct === 100
              ? 'Outstanding mastery of War of 1812 personalities!'
              : 'Review any red slots—click a card to return it and try again.'}
          </div>
          <div className="font-mono text-xs tabular-nums flex flex-wrap gap-x-4 gap-y-1 pt-1 border-t border-current/15">
            <span>
              1st Attempt (×3): {state.insights.firstAttemptScore} pts (
              {state.insights.firstTryCorrect})
            </span>
            <span>
              2nd Attempt (×2): {state.insights.secondAttemptScore} pts (
              {state.insights.secondTryCorrect})
            </span>
            <span>
              3rd Attempt (×1): {state.insights.thirdAttemptScore} pts (
              {state.insights.thirdTryCorrect})
            </span>
            <span>
              &gt;3 Attempts (×0): 0 pts ({state.insights.overThreeTryCorrect})
            </span>
            <span>Total Checks: {state.insights.checkCount}</span>
          </div>
        </div>
      )}

      {/* Workspace Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: 5 Personality Cards */}
        <div className="lg:col-span-7 space-y-4">
          {PERSONALITIES.map((p) => {
            const placedRoleId = state.roles[p.id] ?? null;
            const placedSigId = state.sigs[p.id] ?? null;
            const placedRole = placedRoleId
              ? PERSONALITIES.find((x) => x.id === placedRoleId)
              : null;
            const placedSig = placedSigId
              ? PERSONALITIES.find((x) => x.id === placedSigId)
              : null;

            const roleCorrect = state.checked && placedRoleId === p.id;
            const roleWrong = state.checked && Boolean(placedRoleId) && placedRoleId !== p.id;
            const sigCorrect = state.checked && placedSigId === p.id;
            const sigWrong = state.checked && Boolean(placedSigId) && placedSigId !== p.id;

            return (
              <div
                key={p.id}
                className="bg-white border border-[#dedad0] rounded-md p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-3 border-b border-[#dedad0] pb-2.5">
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded bg-[#1f4e5f] text-[#faf9f5] font-headline font-bold flex items-center justify-center shrink-0">
                      {p.monogram}
                    </span>
                    <div>
                      <h3 className="font-headline text-lg font-semibold text-[#17181a]">
                        {p.name}
                      </h3>
                      <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
                        {p.era}
                      </span>
                    </div>
                  </div>
                  {state.checked && (
                    <span
                      className={`font-mono text-xs font-medium px-2 py-0.5 rounded-xs uppercase ${
                        placedRoleId === p.id && placedSigId === p.id
                          ? 'bg-[#e6f2ec] text-[#2b6e52]'
                          : 'bg-[#fdeceb] text-[#b42318]'
                      }`}
                    >
                      {placedRoleId === p.id && placedSigId === p.id
                        ? '2 / 2 MATCHED'
                        : 'REVIEW'}
                    </span>
                  )}
                </div>

                {/* Role Slot */}
                <div>
                  <div className="font-mono text-[11px] text-[#56585c] uppercase tracking-wider mb-1">
                    ROLE &amp; ALLIANCE
                  </div>
                  <button
                    type="button"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      try {
                        const raw = e.dataTransfer.getData('text/plain');
                        const parsed = JSON.parse(raw) as { kind: string; id: string };
                        if (parsed.kind === 'role') placeToken(p.id, 'role', parsed.id);
                      } catch {
                        if (selection?.kind === 'role') {
                          placeToken(p.id, 'role', selection.id);
                        }
                      }
                    }}
                    onClick={() => handleSlotClick(p.id, 'role')}
                    className={`w-full min-h-[52px] px-3.5 py-2.5 rounded text-left text-sm flex items-center justify-between gap-3 transition-colors border ${
                      roleCorrect
                        ? 'border-[#2b6e52] bg-[#e6f2ec] text-[#17181a]'
                        : roleWrong
                          ? 'border-[#b42318] bg-[#fdeceb] text-[#17181a]'
                          : placedRole
                            ? 'border-[#1f4e5f] bg-white text-[#17181a]'
                            : selection?.kind === 'role'
                              ? 'border-dashed border-[#1f4e5f] bg-[#e6eff2] text-[#1f4e5f]'
                              : 'border-dashed border-[#56585c] bg-[#faf9f5] text-[#56585c] hover:bg-[#f1efe8]'
                    }`}
                  >
                    <span>
                      {placedRole
                        ? placedRole.correctRole
                        : 'Drop or tap to place Role & Alliance…'}
                    </span>
                    <span className="font-mono text-xs shrink-0">
                      {placedRole ? 'Remove ×' : '+ ROLE'}
                    </span>
                  </button>
                </div>

                {/* Significance Slot */}
                <div>
                  <div className="font-mono text-[11px] text-[#56585c] uppercase tracking-wider mb-1">
                    KEY HISTORICAL SIGNIFICANCE
                  </div>
                  <button
                    type="button"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      try {
                        const raw = e.dataTransfer.getData('text/plain');
                        const parsed = JSON.parse(raw) as { kind: string; id: string };
                        if (parsed.kind === 'sig') placeToken(p.id, 'sig', parsed.id);
                      } catch {
                        if (selection?.kind === 'sig') {
                          placeToken(p.id, 'sig', selection.id);
                        }
                      }
                    }}
                    onClick={() => handleSlotClick(p.id, 'sig')}
                    className={`w-full min-h-[52px] px-3.5 py-2.5 rounded text-left text-sm flex items-center justify-between gap-3 transition-colors border ${
                      sigCorrect
                        ? 'border-[#2b6e52] bg-[#e6f2ec] text-[#17181a]'
                        : sigWrong
                          ? 'border-[#b42318] bg-[#fdeceb] text-[#17181a]'
                          : placedSig
                            ? 'border-[#1f4e5f] bg-white text-[#17181a]'
                            : selection?.kind === 'sig'
                              ? 'border-dashed border-[#1f4e5f] bg-[#e6eff2] text-[#1f4e5f]'
                              : 'border-dashed border-[#56585c] bg-[#faf9f5] text-[#56585c] hover:bg-[#f1efe8]'
                    }`}
                  >
                    <span>
                      {placedSig
                        ? placedSig.correctSig
                        : 'Drop or tap to place Historical Significance…'}
                    </span>
                    <span className="font-mono text-xs shrink-0">
                      {placedSig ? 'Remove ×' : '+ ACTION'}
                    </span>
                  </button>
                </div>

                {state.checked && (
                  <p className="text-xs text-[#1f4e5f] bg-[#e6eff2] px-3 py-2 rounded">
                    <strong>Historical Note:</strong> {p.primaryNote}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Right: Card Banks */}
        <div className="lg:col-span-5 space-y-5">
          {/* Bank A */}
          <div className="bg-white border border-[#dedad0] rounded-md p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
                BANK A · ROLE &amp; ALLIANCE
              </span>
              <span className="font-mono text-xs px-2 py-0.5 rounded-xs bg-[#f1efe8] text-[#56585c]">
                {availRoles.length} LEFT
              </span>
            </div>
            <div className="space-y-2">
              {availRoles.length === 0 ? (
                <p className="text-sm text-[#2b6e52]">
                  All role cards placed! Click any placed card to swap or remove.
                </p>
              ) : (
                availRoles.map((r) => {
                  const isSel =
                    selection?.kind === 'role' && selection.id === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          'text/plain',
                          JSON.stringify({ kind: 'role', id: r.id })
                        );
                        setSelection({ kind: 'role', id: r.id });
                      }}
                      onClick={() =>
                        setSelection(isSel ? null : { kind: 'role', id: r.id })
                      }
                      className={`w-full text-left px-3.5 py-2.5 rounded border text-sm flex items-start gap-2.5 cursor-grab transition-colors ${
                        isSel
                          ? 'bg-[#f5e6c4] border-[#f2b705] ring-2 ring-[#f2b705]'
                          : 'bg-white border-[#dedad0] hover:bg-[#f1efe8]'
                      }`}
                    >
                      <span className="font-mono text-[11px] font-medium px-1.5 py-0.5 rounded-xs bg-[#e6eff2] text-[#1f4e5f] shrink-0">
                        ROLE
                      </span>
                      <span>{r.correctRole}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Bank B */}
          <div className="bg-white border border-[#dedad0] rounded-md p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
                BANK B · HISTORICAL SIGNIFICANCE
              </span>
              <span className="font-mono text-xs px-2 py-0.5 rounded-xs bg-[#f1efe8] text-[#56585c]">
                {availSigs.length} LEFT
              </span>
            </div>
            <div className="space-y-2">
              {availSigs.length === 0 ? (
                <p className="text-sm text-[#2b6e52]">
                  All significance cards placed!
                </p>
              ) : (
                availSigs.map((s) => {
                  const isSel =
                    selection?.kind === 'sig' && selection.id === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          'text/plain',
                          JSON.stringify({ kind: 'sig', id: s.id })
                        );
                        setSelection({ kind: 'sig', id: s.id });
                      }}
                      onClick={() =>
                        setSelection(isSel ? null : { kind: 'sig', id: s.id })
                      }
                      className={`w-full text-left px-3.5 py-2.5 rounded border text-sm flex items-start gap-2.5 cursor-grab transition-colors ${
                        isSel
                          ? 'bg-[#f5e6c4] border-[#f2b705] ring-2 ring-[#f2b705]'
                          : 'bg-white border-[#dedad0] hover:bg-[#f1efe8]'
                      }`}
                    >
                      <span className="font-mono text-[11px] font-medium px-1.5 py-0.5 rounded-xs bg-[#f5e6c4] text-[#785008] shrink-0">
                        ACTION
                      </span>
                      <span>{s.correctSig}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
