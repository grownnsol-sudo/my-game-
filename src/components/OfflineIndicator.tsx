import React, { useEffect, useState } from 'react';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 pointer-events-none flex items-center gap-2 rounded bg-[#0c1424]/95 border border-amber-400/75 px-3 py-1.5 font-display text-xs font-bold tracking-wider uppercase text-amber-300 shadow-[0_6px_18px_rgba(0,0,0,0.65)]"
    >
      <span>Offline Mode · Ready to Play</span>
    </div>
  );
};
