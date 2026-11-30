import React, { useState } from 'react';
import { SECTORS } from '../game/sectors';
import type { PlayerSaveData } from '../game/types';

interface StageSelectModalProps {
  selectedStage: number;
  saveData: PlayerSaveData;
  onSelectStage: (stageNumber: number) => void;
  onClose: () => void;
}

export const StageSelectModal: React.FC<StageSelectModalProps> = ({
  selectedStage,
  saveData,
  onSelectStage,
  onClose,
}) => {
  const initialSector = Math.floor((selectedStage - 1) / 20);
  const [activeSectorIdx, setActiveSectorIdx] = useState(initialSector);

  const sector = SECTORS[activeSectorIdx];
  const startStage = activeSectorIdx * 20 + 1;
  const stages = Array.from({ length: 20 }, (_, i) => startStage + i);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="100 Stage Sector Map"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#03060e]/80"
    >
      <div className="w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-md bg-[#0b1120] border border-slate-700/80 shadow-[0_24px_60px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-[#080d1a]">
          <div>
            <h2 className="font-display font-bold text-xl tracking-wider uppercase text-white">
              Sector Navigation · 100 Stages
            </h2>
            <p className="text-xs font-mono-num text-slate-400 mt-0.5">
              UNLOCKED {saveData.highestUnlockedStage} / 100 · EVERY 10TH STAGE IS A SECTOR WARDEN
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close stage selector"
            className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-display text-xs uppercase tracking-wider cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* 5 Sector Tabs */}
        <div className="shrink-0 grid grid-cols-5 border-b border-slate-800 bg-[#090e1b]">
          {SECTORS.map((sec, idx) => {
            const isActive = idx === activeSectorIdx;
            const rangeStart = idx * 20 + 1;
            const rangeEnd = (idx + 1) * 20;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSectorIdx(idx)}
                style={{
                  borderBottomColor: isActive ? sec.uiAccentCss : 'transparent',
                  color: isActive ? sec.uiAccentCss : '#94a3b8',
                }}
                className="py-3 px-2 text-center border-b-2 hover:text-slate-100 transition-colors cursor-pointer"
              >
                <div className="font-mono-num text-[11px] font-bold">
                  {String(rangeStart).padStart(2, '0')}–{String(rangeEnd).padStart(2, '0')}
                </div>
                <div className="font-display text-[11px] uppercase tracking-wider truncate mt-0.5">
                  {sec.name.split(' ')[0]}
                </div>
              </button>
            );
          })}
        </div>

        {/* Stage Grid (20 stages per sector = 100 total) */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1">
          <div className="flex items-center justify-between mb-4">
            <span
              className="font-display font-bold text-sm tracking-wider uppercase"
              style={{ color: sector.uiAccentCss }}
            >
              Sector 0{sector.id} · {sector.name}
            </span>
            <span className="text-xs text-slate-400">{sector.subtitle}</span>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5">
            {stages.map((stageNum) => {
              const locked = stageNum > saveData.highestUnlockedStage;
              const record = saveData.records[stageNum];
              const isBoss = stageNum % 10 === 0;
              const isSelected = stageNum === selectedStage;

              return (
                <button
                  key={stageNum}
                  type="button"
                  disabled={locked}
                  onClick={() => onSelectStage(stageNum)}
                  style={{
                    borderColor: isSelected
                      ? sector.uiAccentCss
                      : locked
                        ? '#1e293b'
                        : isBoss
                          ? '#f43f5e'
                          : '#334155',
                  }}
                  className={`relative p-2.5 rounded border text-left transition ${
                    locked
                      ? 'bg-[#070b15] text-slate-600 cursor-not-allowed opacity-60'
                      : 'bg-[#10192e] text-slate-100 hover:bg-[#16223d] cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num font-bold text-sm">
                      {String(stageNum).padStart(2, '0')}
                    </span>
                    {locked ? (
                      <svg
                        viewBox="0 0 24 24"
                        className="w-3.5 h-3.5 text-slate-600 fill-none stroke-current"
                        strokeWidth={2}
                      >
                        <rect x="5" y="11" width="14" height="10" rx="2" />
                        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                      </svg>
                    ) : isBoss ? (
                      <span className="font-display text-[10px] font-bold uppercase text-rose-400">
                        BOSS
                      </span>
                    ) : null}
                  </div>

                  {/* Star Rating */}
                  <div className="flex items-center gap-0.5 mt-1.5">
                    {[1, 2, 3].map((starIdx) => {
                      const earned = (record?.stars ?? 0) >= starIdx;
                      return (
                        <svg
                          key={starIdx}
                          viewBox="0 0 24 24"
                          className="w-3 h-3"
                          fill={earned ? '#facc15' : 'none'}
                          stroke={earned ? '#facc15' : '#475569'}
                          strokeWidth={2}
                        >
                          <polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.7 5.8 21 7 14.1 2 9.3 8.9 8.3" />
                        </svg>
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
