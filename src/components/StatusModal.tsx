import React from 'react';
import type { GamePhase, RunSummary } from '../game/types';

interface StatusModalProps {
  phase: GamePhase;
  stageNumber: number;
  stageName: string;
  sectorName: string;
  summary: RunSummary | null;
  onResume: () => void;
  onRetry: () => void;
  onNextStage: () => void;
  onOpenStages: () => void;
  onTitle: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  phase,
  stageNumber,
  stageName,
  sectorName,
  summary,
  onResume,
  onRetry,
  onNextStage,
  onOpenStages,
  onTitle,
}) => {
  if (phase === 'paused') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Game Paused"
        className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#03060e]/75"
      >
        <div className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-md bg-[#0b1120] border border-slate-700/90 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
          <div className="font-mono-num text-xs tracking-widest uppercase text-sky-400">
            STAGE {String(stageNumber).padStart(2, '0')} · {sectorName}
          </div>
          <h2 className="font-display font-bold text-2xl tracking-wider uppercase text-white mt-1">
            Simulation Paused
          </h2>
          <p className="text-sm text-slate-400 mt-1">{stageName}</p>

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="w-full py-3 rounded bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-bold text-sm tracking-wider uppercase cursor-pointer"
            >
              Resume <span className="hidden md:inline">[Esc]</span>
            </button>
            <button
              type="button"
              onClick={onRetry}
              className="w-full py-2.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 font-display font-semibold text-sm tracking-wider uppercase cursor-pointer"
            >
              Restart Stage <span className="hidden md:inline">[R]</span>
            </button>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onOpenStages}
                className="py-2.5 rounded bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 font-display text-xs tracking-wider uppercase cursor-pointer"
              >
                100 Stages
              </button>
              <button
                type="button"
                onClick={onTitle}
                className="py-2.5 rounded bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 font-display text-xs tracking-wider uppercase cursor-pointer"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'gameover' && summary) {
    const isVictory = summary.victory;
    const hasNext = summary.stageNumber < 100;

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isVictory ? 'Stage Cleared' : 'Hull Breached'}
        className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#03060e]/80"
      >
        <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-md bg-[#0b1120] border border-slate-700/90 p-6 sm:p-7 shadow-[0_24px_60px_rgba(0,0,0,0.88)]">
          <div className="flex items-center justify-between">
            <span
              className={`font-mono-num text-xs font-bold tracking-widest uppercase ${
                isVictory ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              STAGE {String(summary.stageNumber).padStart(2, '0')} · {summary.sectorName}
            </span>
            {isVictory && (
              <div className="flex items-center gap-1" aria-label={`${summary.stars} of 3 stars`}>
                {[1, 2, 3].map((s) => (
                  <svg
                    key={s}
                    viewBox="0 0 24 24"
                    className="w-5 h-5"
                    fill={summary.stars >= s ? '#facc15' : 'none'}
                    stroke={summary.stars >= s ? '#facc15' : '#475569'}
                    strokeWidth={2}
                  >
                    <polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.7 5.8 21 7 14.1 2 9.3 8.9 8.3" />
                  </svg>
                ))}
              </div>
            )}
          </div>

          <h2 className="font-display font-bold text-3xl tracking-wider uppercase text-white mt-1.5">
            {isVictory
              ? summary.stageNumber === 100
                ? 'Hyperlane 100 Conquered'
                : 'Sector Stage Cleared'
              : 'Craft Disabled'}
          </h2>
          <p className="text-sm text-slate-400 mt-0.5">{summary.stageName}</p>

          {/* 3 Tabular Stat Tiles */}
          <div className="mt-5 grid grid-cols-3 gap-2.5">
            <div className="rounded bg-[#080d1a] border border-slate-800 p-3">
              <div className="font-display text-[10px] tracking-wider uppercase text-slate-400">
                SCORE
              </div>
              <div className="font-mono-num font-bold text-lg text-white mt-0.5">
                {summary.score.toLocaleString()}
              </div>
              <div className="font-mono-num text-[10px] text-slate-500">
                BEST {summary.bestScore.toLocaleString()}
              </div>
            </div>

            {isVictory ? (
              <>
                <div className="rounded bg-[#080d1a] border border-slate-800 p-3">
                  <div className="font-display text-[10px] tracking-wider uppercase text-slate-400">
                    CLEAR TIME
                  </div>
                  <div className="font-mono-num font-bold text-lg text-sky-400 mt-0.5">
                    {summary.clearTimeSec.toFixed(1)}s
                  </div>
                  <div className="font-mono-num text-[10px] text-slate-500">
                    SHIELDS {summary.shieldsRemaining}/3
                  </div>
                </div>
                <div className="rounded bg-[#080d1a] border border-slate-800 p-3">
                  <div className="font-display text-[10px] tracking-wider uppercase text-slate-400">
                    PRISMS
                  </div>
                  <div className="font-mono-num font-bold text-lg text-amber-400 mt-0.5">
                    {summary.prismsCollected}/{summary.totalPrisms}
                  </div>
                  <div className="font-mono-num text-[10px] text-slate-500">
                    DRONES {summary.dronesDestroyed}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="rounded bg-[#080d1a] border border-slate-800 p-3">
                  <div className="font-display text-[10px] tracking-wider uppercase text-slate-400">
                    DISTANCE
                  </div>
                  <div className="font-mono-num font-bold text-lg text-rose-400 mt-0.5">
                    {summary.progressPercent}%
                  </div>
                  <div className="font-mono-num text-[10px] text-slate-500">
                    TIME {summary.clearTimeSec.toFixed(1)}s
                  </div>
                </div>
                <div className="rounded bg-[#080d1a] border border-slate-800 p-3">
                  <div className="font-display text-[10px] tracking-wider uppercase text-slate-400">
                    {summary.bossHpRemainingPercent > 0 ? 'WARDEN HP' : 'PRISMS'}
                  </div>
                  <div className="font-mono-num font-bold text-lg text-slate-200 mt-0.5">
                    {summary.bossHpRemainingPercent > 0
                      ? `${summary.bossHpRemainingPercent}%`
                      : `${summary.prismsCollected}/${summary.totalPrisms}`}
                  </div>
                  <div className="font-mono-num text-[10px] text-slate-500">
                    DRONES {summary.dronesDestroyed}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Primary Actions */}
          <div className="mt-6 flex flex-col gap-2.5">
            {isVictory && hasNext ? (
              <button
                type="button"
                data-start="true"
                onClick={onNextStage}
                className="w-full py-3.5 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-bold text-sm tracking-wider uppercase cursor-pointer"
              >
                Launch Stage {String(summary.stageNumber + 1).padStart(2, '0')}
              </button>
            ) : (
              <button
                type="button"
                data-start="true"
                onClick={onRetry}
                className="w-full py-3.5 rounded bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-bold text-sm tracking-wider uppercase cursor-pointer"
              >
                {isVictory ? 'Play Stage 100 Again' : 'Try Again'}
              </button>
            )}

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={onRetry}
                className="py-2.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 font-display text-xs tracking-wider uppercase cursor-pointer"
              >
                Replay
              </button>
              <button
                type="button"
                onClick={onOpenStages}
                className="py-2.5 rounded bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 font-display text-xs tracking-wider uppercase cursor-pointer"
              >
                Stages
              </button>
              <button
                type="button"
                onClick={onTitle}
                className="py-2.5 rounded bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 font-display text-xs tracking-wider uppercase cursor-pointer"
              >
                Title
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
