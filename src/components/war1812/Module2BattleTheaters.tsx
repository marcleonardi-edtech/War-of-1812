import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import * as topojson from 'topojson-client';
import worldAtlas from 'world-atlas/countries-50m.json';
import usAtlas from 'us-atlas/states-10m.json';
import { ArrowRight, CheckCircle, RotateCcw } from 'lucide-react';
import { BATTLES, type BattleItem } from '../../data/war1812';
import type { Module2State } from '../../types/academy';

interface Module2BattleTheatersProps {
  state: Module2State;
  onSaveDraft: (next: { placements: Record<string, 'upper' | 'lower'> }) => void;
  onCheck: (next: { placements: Record<string, 'upper' | 'lower'> }) => Promise<void> | void;
  onReset: () => Promise<void> | void;
  onNextModule: () => void;
}

export function Module2BattleTheaters({
  state,
  onSaveDraft,
  onCheck,
  onReset,
  onNextModule,
}: Module2BattleTheatersProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Record<string, L.CircleMarker>>({});

  const [inspectedBattle, setInspectedBattle] = useState<BattleItem | null>(null);
  const [selectedBattleId, setSelectedBattleId] = useState<string | null>(null);
  const [armedReset, setArmedReset] = useState(false);
  const [checking, setChecking] = useState(false);

  const orderedBattles = useMemo(() => {
    const order = ['chateauguay', 'detroit', 'york', 'montreal', 'queenston', 'niagara'];
    return [...BATTLES].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  }, []);

  const unsortedBattles = orderedBattles.filter((b) => !state.placements[b.id]);
  const upperBattles = BATTLES.filter((b) => state.placements[b.id] === 'upper');
  const lowerBattles = BATTLES.filter((b) => state.placements[b.id] === 'lower');

  // Initialize bundled Leaflet + TopoJSON vector map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [43.95, -78.2],
      zoom: 6,
      minZoom: 4,
      maxZoom: 8,
      scrollWheelZoom: false,
    });
    mapInstanceRef.current = map;

    try {
      const worldObj = worldAtlas as unknown as Parameters<typeof topojson.feature>[0] & {
        objects: { countries: Parameters<typeof topojson.feature>[1] };
      };
      const usObj = usAtlas as unknown as Parameters<typeof topojson.feature>[0] & {
        objects: { states: Parameters<typeof topojson.feature>[1] };
      };

      const countries = topojson.feature(worldObj, worldObj.objects.countries);
      const states = topojson.feature(usObj, usObj.objects.states);

      L.geoJSON(countries as GeoJSON.GeoJsonObject, {
        style: (feature) => ({
          fillColor:
            feature?.properties && feature.properties.name === 'Canada'
              ? '#ede8dc'
              : '#e4dfd2',
          fillOpacity: 1,
          color: '#9a9485',
          weight: 1.1,
        }),
      }).addTo(map);

      L.geoJSON(states as GeoJSON.GeoJsonObject, {
        style: {
          fill: false,
          color: '#9a9485',
          weight: 0.7,
          dashArray: '3 3',
        },
      }).addTo(map);
    } catch {
      L.polyline(
        [
          [42.2, -83.1],
          [43.0, -79.1],
          [44.2, -76.5],
          [45.5, -73.5],
          [46.8, -71.2],
        ],
        { color: '#9a9485', weight: 2, dashArray: '5 4' }
      ).addTo(map);
    }

    // Upper / Lower Canada Ottawa River boundary
    L.polyline(
      [
        [46.5, -77.5],
        [45.55, -75.7],
        [45.25, -74.3],
        [45.0, -74.65],
      ],
      { color: '#1f4e5f', weight: 2.5, dashArray: '6 4' }
    )
      .bindTooltip('Upper / Lower Canada Provincial Boundary (Ottawa River)')
      .addTo(map);

    L.tooltip({ permanent: true, direction: 'center', opacity: 0.9 })
      .setLatLng([44.3, -80.4])
      .setContent('<strong>UPPER CANADA</strong>')
      .addTo(map);
    L.tooltip({ permanent: true, direction: 'center', opacity: 0.9 })
      .setLatLng([46.0, -73.0])
      .setContent('<strong>LOWER CANADA</strong>')
      .addTo(map);

    for (const b of BATTLES) {
      const marker = L.circleMarker([b.lat, b.lng], {
        radius: 8,
        color: '#17181a',
        fillColor: b.theater === 'upper' ? '#1f4e5f' : '#d99000',
        fillOpacity: 0.95,
        weight: 2,
      }).addTo(map);
      marker.bindTooltip(`${b.name} (${b.date})`);
      marker.on('click', () => {
        setInspectedBattle(b);
        map.panTo([b.lat, b.lng], { animate: true });
      });
      markersRef.current[b.id] = marker;
    }

    setTimeout(() => map.invalidateSize(), 120);

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markersRef.current = {};
    };
  }, []);

  // Update marker fill colors when checked
  useEffect(() => {
    for (const b of BATTLES) {
      const marker = markersRef.current[b.id];
      if (!marker) continue;
      let fill = b.theater === 'upper' ? '#1f4e5f' : '#d99000';
      if (state.checked && state.placements[b.id]) {
        fill = state.placements[b.id] === b.theater ? '#2b6e52' : '#b42318';
      }
      marker.setStyle({ fillColor: fill });
    }
  }, [state.checked, state.placements]);

  const inspectBattle = (battle: BattleItem) => {
    setInspectedBattle(battle);
    if (mapInstanceRef.current) {
      mapInstanceRef.current.panTo([battle.lat, battle.lng], { animate: true });
    }
  };

  const placeBattle = (battleId: string, theater: 'upper' | 'lower') => {
    const nextPlacements = { ...state.placements, [battleId]: theater };
    setSelectedBattleId(null);
    onSaveDraft({ placements: nextPlacements });
  };

  const removeBattle = (battleId: string) => {
    const nextPlacements = { ...state.placements };
    delete nextPlacements[battleId];
    onSaveDraft({ placements: nextPlacements });
  };

  const handleCheck = async () => {
    setChecking(true);
    try {
      await onCheck({ placements: state.placements });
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
    setSelectedBattleId(null);
    await onReset();
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-[#17181a] pb-2 mb-4">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-semibold text-[#1f4e5f] bg-[#f1efe8] px-2 py-0.5 rounded-xs tracking-wider">
            02
          </span>
          <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
            Geographic Theaters · Upper Canada vs. Lower Canada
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
        Maps &amp; Battle Theaters (1812–1814)
      </h2>
      <p className="text-base font-semibold text-[#1f4e5f] mt-1">
        Inspect each battle location on the Great Lakes &amp; St. Lawrence map, then sort the six engagements into Upper Canada or Lower Canada.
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
            {checking ? 'Checking...' : 'Check Geography'}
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
            {state.score}/6 ITEMS
          </span>
          <button
            type="button"
            onClick={onNextModule}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded bg-white text-[#17181a] border border-[#dedad0] hover:bg-[#f1efe8] transition-colors whitespace-nowrap"
          >
            Next: Timeline
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Map + Inspector Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch mb-6">
        <div className="lg:col-span-7">
          <div
            ref={mapContainerRef}
            className="w-full h-[400px] bg-[#dce8ee] border border-[#dedad0] rounded-md z-0"
            role="region"
            aria-label="Interactive vector map of War of 1812 battle theaters"
          />
          <p className="font-mono text-[11px] text-[#56585c] mt-1.5 uppercase tracking-wider">
            Boundaries: Natural Earth &amp; US Census (public domain). Click any marker to inspect battle details.
          </p>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#dedad0] rounded-md p-5 flex flex-col justify-between">
          <div>
            <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
              BATTLE SITE INSPECTOR
            </span>
            <h3 className="font-headline text-xl font-semibold text-[#17181a] mt-1">
              {inspectedBattle ? inspectedBattle.name : 'Select a Marker on the Map'}
            </h3>
            <p className="font-mono text-xs text-[#1f4e5f] uppercase tracking-wider mt-1">
              {inspectedBattle
                ? `${inspectedBattle.date} · CLICK A THEATER BUCKET BELOW TO SORT`
                : 'UPPER & LOWER CANADA CAMPAIGNS'}
            </p>
            <p className="text-sm text-[#56585c] mt-3 leading-relaxed">
              {inspectedBattle ? (
                inspectedBattle.summary
              ) : (
                <>
                  British North America was divided along the Ottawa River into{' '}
                  <strong className="text-[#17181a]">Upper Canada</strong> (present-day southern
                  Ontario, bordering Lakes Erie and Ontario) and{' '}
                  <strong className="text-[#17181a]">Lower Canada</strong> (present-day southern
                  Québec, centered along the St. Lawrence River and Montréal). Click any marker to
                  inspect its tactical importance.
                </>
              )}
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-[#dedad0] flex flex-wrap gap-2">
            <span className="font-mono text-xs px-2 py-0.5 rounded-xs bg-[#e6eff2] text-[#1f4e5f]">
              ● Upper Canada Region
            </span>
            <span className="font-mono text-xs px-2 py-0.5 rounded-xs bg-[#f5e6c4] text-[#785008]">
              ● Lower Canada Region
            </span>
          </div>
        </div>
      </div>

      {/* Selection Tip Banner */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded border mb-4 text-sm ${
          selectedBattleId
            ? 'bg-[#f5e6c4] border-[#785008] text-[#17181a]'
            : 'bg-white border-[#dedad0] text-[#17181a]'
        }`}
      >
        <span>
          {selectedBattleId ? (
            <>
              <strong>Selected Battle:</strong>{' '}
              {BATTLES.find((b) => b.id === selectedBattleId)?.name} — Tap{' '}
              <em>Upper Canada</em> or <em>Lower Canada</em> below to place it.
            </>
          ) : (
            <>
              <strong>Sort Battles:</strong> Drag each battle card into Upper Canada or Lower
              Canada—or tap a battle card, then tap the target theater box.
            </>
          )}
        </span>
        {selectedBattleId && (
          <button
            type="button"
            onClick={() => setSelectedBattleId(null)}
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
            Geography check complete: {state.score} of 6 battles placed correctly — Attempt Score:{' '}
            <strong>
              {state.insights.attemptScore} / {state.insights.maxAttemptScore} pts
            </strong>{' '}
            ({state.insights.attemptPct}% · {state.stars}★).{' '}
            {state.pct === 100
              ? 'Excellent spatial mastery of Upper and Lower Canada!'
              : 'Check the map markers and red cards to adjust misplaced battles.'}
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

      {/* Unsorted Engagements Bank */}
      <div className="bg-white border border-[#dedad0] rounded-md p-4 mb-5">
        <div className="flex items-center justify-between mb-3">
          <span className="font-mono text-xs text-[#56585c] uppercase tracking-wider">
            UNSORTED ENGAGEMENTS BANK
          </span>
          <span className="font-mono text-xs px-2 py-0.5 rounded-xs bg-[#f1efe8] text-[#56585c]">
            {unsortedBattles.length} LEFT
          </span>
        </div>

        {unsortedBattles.length === 0 ? (
          <p className="text-sm text-[#2b6e52]">
            All six battle engagements are sorted! Click &ldquo;Check Geography&rdquo; to score.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {unsortedBattles.map((b) => {
              const isSel = selectedBattleId === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', b.id);
                    setSelectedBattleId(b.id);
                  }}
                  onClick={() => {
                    inspectBattle(b);
                    setSelectedBattleId(isSel ? null : b.id);
                  }}
                  className={`text-left px-3.5 py-2.5 rounded border flex items-start gap-2.5 cursor-grab transition-colors ${
                    isSel
                      ? 'bg-[#f5e6c4] border-[#f2b705] ring-2 ring-[#f2b705]'
                      : 'bg-white border-[#dedad0] hover:bg-[#f1efe8]'
                  }`}
                >
                  <span className="font-mono text-[11px] font-medium px-1.5 py-0.5 rounded-xs bg-[#f1efe8] text-[#56585c] shrink-0">
                    BATTLE
                  </span>
                  <span>
                    <strong className="block text-sm text-[#17181a]">{b.name}</strong>
                    <span className="text-xs text-[#56585c]">{b.date}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Theater Drop Buckets */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {(
          [
            {
              key: 'upper' as const,
              label: 'THEATER A',
              title: 'Upper Canada (Southern Ontario)',
              desc: 'Great Lakes, Detroit River, York, and Niagara Peninsula front.',
              items: upperBattles,
              tagClass: 'bg-[#e6eff2] text-[#1f4e5f]',
            },
            {
              key: 'lower' as const,
              label: 'THEATER B',
              title: 'Lower Canada (Southern Québec)',
              desc: 'St. Lawrence corridor, Châteauguay River, and approaches to Montréal.',
              items: lowerBattles,
              tagClass: 'bg-[#f5e6c4] text-[#785008]',
            },
          ] as const
        ).map((bucket) => (
          <div
            key={bucket.key}
            role="button"
            tabIndex={0}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const droppedId = e.dataTransfer.getData('text/plain') || selectedBattleId;
              if (droppedId) placeBattle(droppedId, bucket.key);
            }}
            onClick={() => {
              if (selectedBattleId) placeBattle(selectedBattleId, bucket.key);
            }}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && selectedBattleId) {
                e.preventDefault();
                placeBattle(selectedBattleId, bucket.key);
              }
            }}
            className={`rounded-md border-[1.5px] border-dashed border-[#1f4e5f] p-4 min-h-[240px] flex flex-col gap-2.5 transition-colors ${
              selectedBattleId ? 'bg-[#e6eff2] ring-2 ring-[#1f4e5f]' : 'bg-white'
            }`}
          >
            <div className="flex items-center justify-between border-b border-[#dedad0] pb-2">
              <div>
                <span className="font-mono text-[11px] text-[#1f4e5f] uppercase tracking-wider">
                  {bucket.label}
                </span>
                <h3 className="font-headline text-lg font-semibold text-[#17181a]">
                  {bucket.title}
                </h3>
              </div>
              <span className={`font-mono text-xs px-2 py-0.5 rounded-xs ${bucket.tagClass}`}>
                {bucket.items.length} PLACED
              </span>
            </div>
            <p className="text-xs text-[#56585c]">{bucket.desc}</p>

            <div className="space-y-2 mt-1">
              {bucket.items.map((b) => {
                const isCorrect = state.checked && b.theater === bucket.key;
                const isWrong = state.checked && b.theater !== bucket.key;
                return (
                  <div
                    key={b.id}
                    className={`flex items-center justify-between gap-3 px-3 py-2 rounded border ${
                      isCorrect
                        ? 'bg-[#e6f2ec] border-[#2b6e52]'
                        : isWrong
                          ? 'bg-[#fdeceb] border-[#b42318]'
                          : 'bg-[#faf9f5] border-[#dedad0]'
                    }`}
                  >
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        inspectBattle(b);
                      }}
                      className="cursor-pointer"
                    >
                      <strong className="text-sm text-[#17181a] block">{b.name}</strong>
                      <span className="font-mono text-[11px] text-[#56585c]">
                        {b.date}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeBattle(b.id);
                      }}
                      className="px-2.5 py-1 text-xs font-semibold bg-white border border-[#dedad0] rounded hover:bg-[#f1efe8] shrink-0"
                    >
                      Remove ×
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
