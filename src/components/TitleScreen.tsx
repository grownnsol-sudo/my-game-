import React from 'react';
import { getSectorForStage, getStageName } from '../game/sectors';
import type { PlayerSaveData } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  selectedStage: number;
  saveData: PlayerSaveData;
  isMuted: boolean;
  onLaunch: () => void;
  onOpenStages: () => void;
  onToggleMute: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedStage,
  saveData,
  isMuted,
  onLaunch,
  onOpenStages,
  onToggleMute,
}) => {
  const sector = getSectorForStage(selectedStage);
  const stageName = getStageName(selectedStage);
  const totalStars = Object.values(saveData.records).reduce((sum, r) => sum + r.stars, 0);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 sm:p-10 md:p-14">
      {/* Top utility bar: Install App CTA + Mute button */}
      <div className="flex items-start justify-between gap-3">
        <PWAInstallButton />
        <button
          type="button"
          tabIndex={-1}
          aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="pointer-events-auto w-10 h-10 flex items-center justify-center rounded bg-[#0a0f1d]/85 border border-slate-600/60 text-slate-200 hover:border-sky-400 hover:text-white transition-colors"
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5 fill-none stroke-current" strokeWidth={2}>
            <path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor" fillOpacity={0.2} />
            {isMuted ? (
              <path d="M22 9l-6 6M16 9l6 6" strokeLinecap="round" />
            ) : (
              <>
                <path d="M15.5 8.5a5 5 0 0 1 0 7" strokeLinecap="round" />
                <path d="M18.5 5.5a9 9 0 0 1 0 13" strokeLinecap="round" />
              </>
            )}
          </svg>
        </button>
      </div>

      {/* Left-third negative-space title lockup + primary CTA */}
      <div className="max-w-lg my-auto pointer-events-auto">
        {/* Bespoke inline SVG Title Emblem & Lockup */}
        <svg
          viewBox="0 0 460 128"
          className="w-full max-w-[430px] h-auto mb-5 drop-shadow-[0_6px_18px_rgba(0,0,0,0.85)]"
          role="img"
          aria-label="HYPERLANE 100"
        >
          {/* Aerodynamic emblem crest */}
          <polygon
            points="10,22 64,22 46,60 10,60"
            fill={sector.uiAccentCss}
            fillOpacity={0.22}
            stroke={sector.uiAccentCss}
            strokeWidth="2.5"
          />
          <polygon points="22,30 50,30 38,52 18,52" fill={sector.uiAccentCss} />
          <path d="M10 68 H165" stroke={sector.uiAccentCss} strokeWidth="2" strokeOpacity="0.65" />

          {/* Main title typography */}
          <text
            x="76"
            y="58"
            fill="#f8fafc"
            fontFamily="'Chakra Petch', sans-serif"
            fontWeight="700"
            fontSize="44"
            letterSpacing="3"
          >
            HYPERLANE
          </text>

          {/* 100 Stage Numeric Lockup */}
          <rect
            x="76"
            y="74"
            width="92"
            height="36"
            rx="4"
            fill="#0a0f1d"
            stroke={sector.uiAccentCss}
            strokeWidth="2"
          />
          <text
            x="122"
            y="100"
            textAnchor="middle"
            fill={sector.uiAccentCss}
            fontFamily="'JetBrains Mono', monospace"
            fontWeight="700"
            fontSize="24"
            letterSpacing="2"
          >
            100
          </text>

          <text
            x="182"
            y="99"
            fill="#cbd5e1"
            fontFamily="'Chakra Petch', sans-serif"
            fontWeight="600"
            fontSize="16"
            letterSpacing="3.5"
          >
            SKYWAY INTERCEPTOR
          </text>
        </svg>

        {/* Active Stage & Sector Line */}
        <div className="mb-6 pl-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-display tracking-wider uppercase text-slate-200 hud-text-stroke">
          <span style={{ color: sector.uiAccentCss }} className="font-bold">
            STAGE {String(selectedStage).padStart(2, '0')} / 100
          </span>
          <span className="text-slate-400">·</span>
          <span>{sector.name}</span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-300">{stageName}</span>
        </div>

        {/* Menu Actions (<= 3 actions) */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onLaunch();
            }}
            style={{ backgroundColor: sector.uiAccentCss }}
            className="px-7 py-3.5 rounded font-display font-bold text-base tracking-wider uppercase text-slate-950 shadow-[0_6px_20px_rgba(0,0,0,0.6)] hover:brightness-110 active:translate-y-0.5 transition cursor-pointer"
          >
            Launch Stage {String(selectedStage).padStart(2, '0')}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenStages();
            }}
            className="px-5 py-3.5 rounded font-display font-semibold text-sm tracking-wider uppercase bg-[#0a0f1d]/90 text-slate-100 border border-slate-600/70 hover:border-slate-300 shadow-[0_6px_20px_rgba(0,0,0,0.5)] transition cursor-pointer"
          >
            100 Stages ({saveData.highestUnlockedStage}/100)
          </button>
        </div>

        {/* Subtle Mastery Progress Readout */}
        {totalStars > 0 && (
          <div className="mt-4 pl-1 font-mono-num text-xs tracking-wider text-slate-300 hud-text-stroke">
            STARS {totalStars} / 300 · BEST TOTAL {saveData.totalScore.toLocaleString()}
          </div>
        )}
      </div>

      {/* Bottom Safe Margin: Responsive device-appropriate control hint */}
      <div className="text-center sm:text-left font-mono-num text-xs sm:text-sm tracking-wide text-slate-300 hud-text-stroke">
        <span className="md:hidden">Slide to Move · Swipe Up Jump · Swipe Down Dash · Tap Fire</span>
        <span className="hidden md:inline">A/D or Arrows Steer · Space Jump · Shift Dash · F/Click Fire · Esc Pause</span>
      </div>
    </div>
  );
};
