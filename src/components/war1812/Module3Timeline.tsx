import { useMemo, useState } from 'react';
import { Award, CheckCircle, RotateCcw } from 'lucide-react';
import { TIMELINE_EVENTS } from '../../data/war1812';
import type { Module3State } from '../../types/academy';

interface Module3TimelineProps {
  state: Module3State;
  onSaveDraft: (next: { slots: Array<string | null> }) => void;
  onCheck: (next: { slots: Array<string | null> }) => Promise<void> | void;
  onReset: () => Promise<void> | void;
  onViewCertificate: () => void;
}

export function Module3Timeline({
  state,
  onSaveDraft,
  onCheck,
  onReset,
  onViewCertificate,
}: Module3TimelineProps) {
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [armedReset, setArmedReset] = useState(false);
  const [checking, setChecking] = useState(false);

  const orderedBank = useMemo(() => {
    const order = [
      'tl-chateauguay',
      'tl-queenston',
      'tl-ghent',
      'tl-outbreak',
      'tl-washington',
      'tl-detroit',
      'tl-thames',
    ];
    return [...TIMELINE_EVENTS].sort(
      (a, b) => order.indexOf(a.id) - order.indexOf(b.id)
    );
  }, []);

  const placedSet = new Set(state.slots.filter((v): v is string => Boolean(v)));
  const remainingEvents = orderedBank.filter((ev) => !placedSet.has(ev.id));

  const placeEvent = (slotIdx: number, eventId: string) => {
    const nextSlots = state.slots.map((val) => (val === eventId ? null : val));
    nextSlots[slotIdx] = eventId;
    setSelectedEventId(null);
    onSaveDraft({ slots: nextSlots });
  };

  const moveSlot = (idx: number, delta: number) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= state.slots.length) return;
    const nextSlots = [...state.slots];
    const tmp = nextSlots[targetIdx];
    nextSlots[targetIdx] = nextSlots[idx];
    nextSlots[idx] = tmp;
    onSaveDraft({ slots: nextSlots });
  };

  const clearSlot = (idx: number) => {
    const nextSlots = [...state.slots];
    nextSlots[idx] = null;
    onSaveDraft({ slots: nextSlots });
  };

  const handleCheck = async () => {
    setChecking(true);
    try {
      await onCheck({ slots: state.slots });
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
    setSelectedEventId(null);
    await onReset();
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-[#17181a] pb-2 mb-4">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-semibold text-[#1f4e5f] bg-[#f1efe8] px-2 py-0.5 rounded-xs tracking-wider">
            03
          </span>
          <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
            Chronological Reasoning · 1812–1815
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
        Timeline Sequencing Challenge
      </h2>
      <p className="text-base font-semibold text-[#1f4e5f] mt-1">
        Place these seven pivotal War of 1812 events in chronological order from earliest (Step 1) to latest (Step 7).
      </p>

      {/* Toolbar */}
      <div className="mt-4 mb-5 bg-[#f1efe8] border-t-[1.5px] border-[#17181a] rounded p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={checking}
            onClick={handleCheck}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold rounded bg-[#17181a] text-[#faf9f5] hover:bg-[#1f4e5f] transition-colors whitespace-nowrap"
          >
            <CheckCircle className="w-4 h-4" />
            {checking ? 'Checking...' : 'Check Chronology'}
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
            {state.score}/7 ITEMS
          </span>
          <button
            type="button"
            onClick={onViewCertificate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded bg-[#f2b705] text-[#17181a] hover:bg-[#f5e6c4] transition-colors whitespace-nowrap"
          >
            View Certificate
            <Award className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Selection Banner */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded border mb-4 text-sm ${
          selectedEventId
            ? 'bg-[#f5e6c4] border-[#785008] text-[#17181a]'
            : 'bg-white border-[#dedad0] text-[#17181a]'
        }`}
      >
        <span>
          {selectedEventId ? (
            <>
              <strong>Selected Event:</strong>{' '}
              {TIMELINE_EVENTS.find((e) => e.id === selectedEventId)?.title} — Tap any Step
              (1–7) slot on the timeline to place it.
            </>
          ) : (
            <>
              <strong>Build the Timeline:</strong> Drag milestone cards into Steps 1–7, or tap a
              milestone card and tap a timeline slot. Use ▲ / ▼ arrows to adjust order.
            </>
          )}
        </span>
        {selectedEventId && (
          <button
            type="button"
            onClick={() => setSelectedEventId(null)}
            className="px-3 py-1 text-xs font-semibold bg-white border border-[#dedad0] rounded hover:bg-[#f1efe8]"
          >
            Clear Selection
          </button>
        )}
      </div>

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
            Chronology checked: {state.score} of 7 milestones in exact historical order — Attempt Score:{' '}
            <strong>
              {state.insights.attemptScore} / {state.insights.maxAttemptScore} pts
            </strong>{' '}
            ({state.insights.attemptPct}% · {state.stars}★).{' '}
            {state.pct === 100
              ? 'Complete chronological mastery from 1812 to the Treaty of Ghent!'
              : 'Notice the revealed dates on placed cards and use ▲ / ▼ arrows to adjust any red steps.'}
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
        {/* Left: Timeline Spine */}
        <div className="lg:col-span-7 border-l-[3px] border-[#1f4e5f] pl-4 space-y-3">
          {TIMELINE_EVENTS.map((_, idx) => {
            const placedId = state.slots[idx];
            const ev = placedId ? TIMELINE_EVENTS.find((e) => e.id === placedId) : null;
            const isCorrect = state.checked && ev && ev.order === idx;
            const isWrong = state.checked && ev && ev.order !== idx;

            const stepLabel =
              idx === 0
                ? 'STEP 1 · EARLIEST (1812)'
                : idx === 6
                  ? 'STEP 7 · LATEST (1814–1815)'
                  : `STEP ${idx + 1}`;

            return (
              <div key={idx} className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
                    {stepLabel}
                  </span>
                  {state.checked && ev && (
                    <span
                      className={`font-mono text-[11px] font-medium px-2 py-0.5 rounded-xs ${
                        isCorrect
                          ? 'bg-[#e6f2ec] text-[#2b6e52]'
                          : 'bg-[#fdeceb] text-[#b42318]'
                      }`}
                    >
                      {ev.dateLabel}
                    </span>
                  )}
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const droppedId = e.dataTransfer.getData('text/plain') || selectedEventId;
                    if (droppedId) placeEvent(idx, droppedId);
                  }}
                  onClick={() => {
                    if (selectedEventId) placeEvent(idx, selectedEventId);
                  }}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && selectedEventId) {
                      e.preventDefault();
                      placeEvent(idx, selectedEventId);
                    }
                  }}
                  className={`min-h-[56px] px-3.5 py-2.5 rounded border flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    isCorrect
                      ? 'border-[#2b6e52] bg-[#e6f2ec]'
                      : isWrong
                        ? 'border-[#b42318] bg-[#fdeceb]'
                        : ev
                          ? 'border-[#1f4e5f] bg-white'
                          : selectedEventId
                            ? 'border-dashed border-[#1f4e5f] bg-[#e6eff2]'
                            : 'border-dashed border-[#56585c] bg-[#faf9f5] hover:bg-[#f1efe8]'
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    {ev ? (
                      <>
                        <strong className="block text-sm text-[#17181a]">
                          {ev.title}
                        </strong>
                        <span className="text-xs text-[#56585c]">{ev.clue}</span>
                      </>
                    ) : (
                      <span className="text-sm text-[#56585c]">
                        Drop or tap to place Milestone #{idx + 1}…
                      </span>
                    )}
                  </div>

                  {ev ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveSlot(idx, -1);
                        }}
                        aria-label="Move earlier"
                        className="px-2 py-1 text-xs font-semibold bg-white border border-[#dedad0] rounded disabled:opacity-40 hover:bg-[#f1efe8]"
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        disabled={idx === 6}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveSlot(idx, 1);
                        }}
                        aria-label="Move later"
                        className="px-2 py-1 text-xs font-semibold bg-white border border-[#dedad0] rounded disabled:opacity-40 hover:bg-[#f1efe8]"
                      >
                        ▼
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          clearSlot(idx);
                        }}
                        aria-label="Remove from slot"
                        className="px-2 py-1 text-xs font-semibold bg-white border border-[#dedad0] rounded hover:bg-[#f1efe8]"
                      >
                        ×
                      </button>
                    </div>
                  ) : (
                    <span className="font-mono text-xs text-[#56585c] shrink-0">
                      + PLACE
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: Unordered Milestones Bank */}
        <div className="lg:col-span-5 bg-white border border-[#dedad0] rounded-md p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
              UNORDERED MILESTONES
            </span>
            <span className="font-mono text-xs px-2 py-0.5 rounded-xs bg-[#f1efe8] text-[#56585c]">
              {remainingEvents.length} LEFT
            </span>
          </div>

          <div className="space-y-2">
            {remainingEvents.length === 0 ? (
              <p className="text-sm text-[#2b6e52]">
                All 7 milestones placed on the timeline! Use ▲ / ▼ arrows to fine-tune order, then click Check Chronology.
              </p>
            ) : (
              remainingEvents.map((ev) => {
                const isSel = selectedEventId === ev.id;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', ev.id);
                      setSelectedEventId(ev.id);
                    }}
                    onClick={() => setSelectedEventId(isSel ? null : ev.id)}
                    className={`w-full text-left px-3.5 py-2.5 rounded border flex items-start gap-2.5 cursor-grab transition-colors ${
                      isSel
                        ? 'bg-[#f5e6c4] border-[#f2b705] ring-2 ring-[#f2b705]'
                        : 'bg-white border-[#dedad0] hover:bg-[#f1efe8]'
                    }`}
                  >
                    <span className="font-mono text-[11px] font-medium px-1.5 py-0.5 rounded-xs bg-[#e6eff2] text-[#1f4e5f] shrink-0">
                      EVENT
                    </span>
                    <span>
                      <strong className="block text-sm text-[#17181a]">{ev.title}</strong>
                      <span className="text-xs text-[#56585c]">{ev.clue}</span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
