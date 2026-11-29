import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState<'ios' | 'android' | null>(null);

  // Automatically suppress install UI when running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  return (
    <>
      {isInstallable ? (
        <button
          type="button"
          onClick={() => void install()}
          aria-label="Download and install app"
          className="pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-bold text-xs tracking-wider uppercase shadow-[0_6px_18px_rgba(0,0,0,0.55)] cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth={2.2}>
            <path d="M12 3v12m0 0l-4-4m4 4l4-4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>Install App</span>
        </button>
      ) : isAndroid || isIOS ? (
        <button
          type="button"
          onClick={() => setShowGuide(isIOS ? 'ios' : 'android')}
          aria-label="Add game to home screen"
          className="pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded bg-[#0a1224]/90 border border-emerald-400/70 text-emerald-300 hover:border-emerald-300 font-display font-bold text-xs tracking-wider uppercase shadow-[0_6px_18px_rgba(0,0,0,0.55)] cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth={2.2}>
            <path d="M12 3v12m0 0l-4-4m4 4l4-4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{isIOS ? 'Install on iOS' : 'Download App'}</span>
        </button>
      ) : null}

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install HYPERLANE 100"
          className="fixed inset-0 z-50 pointer-events-auto flex items-center justify-center p-4 bg-[#03060e]/85"
        >
          <div className="w-full max-w-sm rounded-md bg-[#0b1120] border border-slate-700 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.88)]">
            <h3 className="font-display font-bold text-lg tracking-wider uppercase text-white">
              {showGuide === 'ios' ? 'Install on iPhone / iPad' : 'Install on Android'}
            </h3>
            {showGuide === 'ios' ? (
              <p className="mt-2.5 text-sm text-slate-300 leading-relaxed">
                1. Tap the <strong className="text-white">Share</strong> button in Safari.<br />
                2. Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
              </p>
            ) : (
              <p className="mt-2.5 text-sm text-slate-300 leading-relaxed">
                The game is cached on your device for offline play. To add the app icon to your Android home screen:<br />
                1. Open your browser menu (<strong className="text-white">⋮</strong>) in Chrome.<br />
                2. Tap <strong className="text-white">Install app</strong> or <strong className="text-white">Add to Home screen</strong>.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(null)}
              className="mt-5 w-full py-2.5 rounded bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-bold text-xs tracking-wider uppercase cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
