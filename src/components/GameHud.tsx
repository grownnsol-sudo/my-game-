import React from 'react';
import type { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  isMuted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onTouchSteer: (axis: number) => void;
  onTouchJump: () => void;
  onTouchDash: () => void;
  onTouchFire: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  isMuted,
  onToggleMute,
  onPause,
  onRestart,
  onTouchSteer,
  onTouchJump,
  onTouchDash,
  onTouchFire,
}) => {
  const progressPct = Math.round(hud.progress * 100);
  const lowShieldWarning = hud.shields === 1;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-6">
      {/* Subtle critical low-shield peripheral vignette */}
      {lowShieldWarning && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 90px rgba(244, 63, 94, 0.42)',
          }}
        />
      )}

      {/* Top Perimeter Clusters */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left Cluster: Shield Pips + Stage Progress + Active Power-Ups */}
        <div className="flex flex-col gap-2.5 max-w-[260px] sm:max-w-xs">
          {/* Custom SVG Hex Shield Armor Pips */}
          <div className="flex items-center gap-2" aria-label={`Shields ${hud.shields} of ${hud.maxShields}`}>
            <span className="font-display text-[11px] font-bold tracking-widest uppercase text-slate-300 hud-text-stroke mr-1">
              SHIELD
            </span>
            {Array.from({ length: hud.maxShields }, (_, i) => {
              const filled = i < hud.shields;
              const critical = filled && hud.shields === 1;
              const strokeCol = filled ? (critical ? '#fb7185' : '#38bdf8') : '#475569';
              const fillCol = filled ? (critical ? '#f43f5e' : '#0ea5e9') : '#0a0f1d';
              return (
                <svg key={i} viewBox="0 0 24 24" className="w-7 h-7 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
                  <polygon
                    points="12,2 21,6.5 21,15.5 12,22 3,15.5 3,6.5"
                    fill={fillCol}
                    fillOpacity={filled ? 0.92 : 0.65}
                    stroke="#020617"
                    strokeWidth="2.5"
                  />
                  <polygon
                    points="12,3.5 19.5,7.2 19.5,14.8 12,20.5 4.5,14.8 4.5,7.2"
                    fill="none"
                    stroke={strokeCol}
                    strokeWidth="1.6"
                  />
                  {filled && (
                    <path d="M7.5 8.5L12 6l4.5 2.5" stroke="#e0f2fe" strokeWidth="1.5" fill="none" />
                  )}
                  {critical && (
                    <path d="M9 10l4 3-2 4" stroke="#ffe4e6" strokeWidth="1.4" fill="none" />
                  )}
                </svg>
              );
            })}
          </div>

          {/* Stage Progress Track */}
          <div className="bg-[#080d1a]/82 border border-slate-700/75 rounded px-3 py-2 shadow-[0_6px_16px_rgba(0,0,0,0.55)]">
            <div className="flex items-center justify-between gap-3 text-[11px] font-display uppercase tracking-wider">
              <span style={{ color: hud.sectorAccent }} className="font-bold truncate">
                STG {String(hud.stageNumber).padStart(2, '0')}/100 · {hud.sectorName.split(' ')[0]}
              </span>
              <span className="font-mono-num font-bold text-slate-100">{progressPct}%</span>
            </div>
            <div className="mt-1.5 h-1.5 w-full rounded-sm bg-slate-800 overflow-hidden">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: hud.sectorAccent,
                }}
              />
            </div>
          </div>

          {/* Active Power-Up Timers (1-to-1 matched with 3D pickups) */}
          <div className="flex flex-wrap gap-1.5">
            {hud.powerUps.shieldAegis > 0 && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#081526]/90 border border-sky-400/80 text-sky-300 font-mono-num text-xs font-bold">
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-sky-400/30 stroke-sky-300" strokeWidth={2}>
                  <polygon points="12,2 20,6 20,14 12,22 4,14 4,6" />
                </svg>
                <span>AEGIS {hud.powerUps.shieldAegis.toFixed(1)}s</span>
              </div>
            )}
            {hud.powerUps.speedBoost > 0 && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1f1506]/90 border border-amber-400/80 text-amber-300 font-mono-num text-xs font-bold">
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-amber-400/30 stroke-amber-300" strokeWidth={2}>
                  <polygon points="13,2 4,14 11,14 10,22 20,10 13,10" />
                </svg>
                <span>BOOST {hud.powerUps.speedBoost.toFixed(1)}s</span>
              </div>
            )}
            {hud.powerUps.multiplier > 0 && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1c0c24]/90 border border-fuchsia-400/80 text-fuchsia-300 font-mono-num text-xs font-bold">
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-fuchsia-400/30 stroke-fuchsia-300" strokeWidth={2}>
                  <polygon points="12,2 20,12 12,22 4,12" />
                </svg>
                <span>2X FLUX {hud.powerUps.multiplier.toFixed(1)}s</span>
              </div>
            )}
            {hud.powerUps.speedSlow > 0 && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#10132b]/90 border border-indigo-400/80 text-indigo-300 font-mono-num text-xs font-bold">
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-indigo-400/30 stroke-indigo-300" strokeWidth={2}>
                  <polygon points="12,20 4,8 20,8" />
                </svg>
                <span>SLOW {hud.powerUps.speedSlow.toFixed(1)}s</span>
              </div>
            )}
          </div>
        </div>

        {/* Top-Center: Boss Bar or Transient Event Banner (never blocks center playfield) */}
        <div className="hidden sm:flex flex-col items-center gap-2">
          {hud.bossActive && hud.bossHpRatio >= 0 && (
            <div className="w-64 bg-[#170910]/90 border border-rose-500/80 rounded px-3 py-1.5 shadow-[0_6px_16px_rgba(0,0,0,0.65)]">
              <div className="flex items-center justify-between text-[11px] font-display font-bold tracking-wider uppercase text-rose-300">
                <span>SECTOR WARDEN</span>
                <span className="font-mono-num">{Math.round(hud.bossHpRatio * 100)}%</span>
              </div>
              <div className="mt-1 h-2 w-full bg-rose-950 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-rose-500 transition-all duration-100"
                  style={{ width: `${Math.max(0, hud.bossHpRatio * 100)}%` }}
                />
              </div>
            </div>
          )}
          {hud.bannerText && (
            <div className="px-4 py-1.5 rounded bg-[#080d1a]/88 border border-slate-500/60 font-display font-bold text-xs tracking-widest uppercase text-slate-100 shadow-[0_4px_14px_rgba(0,0,0,0.6)]">
              {hud.bannerText}
            </div>
          )}
        </div>

        {/* Top-Right Cluster: Score, Combo, Speed & Utility Buttons */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            {/* Compact Square Utility Buttons */}
            <button
              type="button"
              tabIndex={-1}
              aria-label={isMuted ? 'Unmute [M]' : 'Mute [M]'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="pointer-events-auto w-9 h-9 flex items-center justify-center rounded bg-[#080d1a]/85 border border-slate-600/70 text-slate-200 hover:border-sky-400 hover:text-white cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth={2}>
                <path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor" fillOpacity={0.2} />
                {isMuted ? (
                  <path d="M22 9l-6 6M16 9l6 6" strokeLinecap="round" />
                ) : (
                  <path d="M15.5 8.5a5 5 0 0 1 0 7" strokeLinecap="round" />
                )}
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart Stage [R]"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="pointer-events-auto w-9 h-9 flex items-center justify-center rounded bg-[#080d1a]/85 border border-slate-600/70 text-slate-200 hover:border-sky-400 hover:text-white cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth={2}>
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M3 3v5h5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause Game [P]"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="pointer-events-auto w-9 h-9 flex items-center justify-center rounded bg-[#080d1a]/85 border border-slate-600/70 text-slate-200 hover:border-sky-400 hover:text-white cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            </button>
          </div>

          {/* Primary Score Readout */}
          <div className="text-right">
            <div className="font-display text-[10px] font-bold tracking-widest uppercase text-slate-400 hud-text-stroke">
              SCORE
            </div>
            <div
              data-testid="hud-score"
              className="font-mono-num text-2xl sm:text-3xl font-bold text-white leading-none hud-text-stroke"
            >
              {hud.score.toLocaleString()}
            </div>
            <div className="mt-1 flex items-center justify-end gap-2 font-mono-num text-xs hud-text-stroke">
              {hud.combo > 1 && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/70 text-amber-300 font-bold">
                  x{hud.combo}
                </span>
              )}
              <span className="text-slate-300">{hud.speedKmh} KM/H</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Perimeter: Compact Dash & Blaster Energy + Mobile Touch Controls */}
      <div className="flex flex-col items-center gap-3">
        {/* Mobile Touch Controls (hidden on desktop md+) */}
        <div className="md:hidden w-full flex items-end justify-between gap-2 pointer-events-auto">
          <div className="flex gap-2">
            <button
              type="button"
              aria-label="Steer Left"
              onPointerDown={() => onTouchSteer(-1)}
              onPointerUp={() => onTouchSteer(0)}
              onPointerLeave={() => onTouchSteer(0)}
              className="w-14 h-14 rounded bg-[#0a1020]/85 border border-slate-600/80 text-white font-display font-bold text-lg active:bg-sky-500/30"
            >
              ◀
            </button>
            <button
              type="button"
              aria-label="Steer Right"
              onPointerDown={() => onTouchSteer(1)}
              onPointerUp={() => onTouchSteer(0)}
              onPointerLeave={() => onTouchSteer(0)}
              className="w-14 h-14 rounded bg-[#0a1020]/85 border border-slate-600/80 text-white font-display font-bold text-lg active:bg-sky-500/30"
            >
              ▶
            </button>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              aria-label="Fire Pulse Blaster"
              onPointerDown={onTouchFire}
              className="px-3.5 h-14 rounded bg-[#0a1020]/85 border border-cyan-500/70 text-cyan-300 font-display font-bold text-xs uppercase"
            >
              FIRE
            </button>
            <button
              type="button"
              aria-label="Phase Dash"
              onPointerDown={onTouchDash}
              className="px-3.5 h-14 rounded bg-[#0a1020]/85 border border-amber-500/70 text-amber-300 font-display font-bold text-xs uppercase"
            >
              DASH
            </button>
            <button
              type="button"
              aria-label="Jump"
              onPointerDown={onTouchJump}
              className="px-4 h-14 rounded bg-sky-500 text-slate-950 font-display font-bold text-xs uppercase"
            >
              JUMP
            </button>
          </div>
        </div>

        {/* Minimal Diegetic Ability Gauges */}
        <div className="flex items-center gap-4 px-3.5 py-1.5 rounded bg-[#080d1a]/82 border border-slate-700/70 shadow-[0_6px_16px_rgba(0,0,0,0.5)]">
          <div className="flex items-center gap-2">
            <span className="font-display text-[10px] font-bold tracking-wider uppercase text-slate-300">
              DASH [SHIFT]
            </span>
            <div className="w-16 h-1.5 rounded-sm bg-slate-800 overflow-hidden">
              <div
                className="h-full transition-all duration-75"
                style={{
                  width: `${Math.round((1 - hud.dashCooldownRatio) * 100)}%`,
                  backgroundColor: hud.dashCooldownRatio <= 0.02 ? '#38bdf8' : '#64748b',
                }}
              />
            </div>
          </div>
          <div className="w-px h-3 bg-slate-700" />
          <div className="flex items-center gap-2">
            <span className="font-display text-[10px] font-bold tracking-wider uppercase text-slate-300">
              PULSE [F]
            </span>
            <div className="w-16 h-1.5 rounded-sm bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all duration-75"
                style={{ width: `${hud.blasterEnergy}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
