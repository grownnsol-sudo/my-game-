import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { OfflineIndicator } from './components/OfflineIndicator';
import { StageSelectModal } from './components/StageSelectModal';
import { StatusModal } from './components/StatusModal';
import { TitleScreen } from './components/TitleScreen';
import { arcadeAudio } from './game/audio';
import { HyperLaneEngine } from './game/HyperLaneEngine';
import { getSectorForStage, getStageName } from './game/sectors';
import { loadSaveData, saveStageVictory } from './game/simulation';
import type { GamePhase, HudSnapshot, PlayerSaveData, RunSummary } from './game/types';

function createInitialHud(stageNumber: number): HudSnapshot {
  const sector = getSectorForStage(stageNumber);
  return {
    stageNumber,
    stageName: getStageName(stageNumber),
    sectorName: sector.name,
    sectorAccent: sector.uiAccentCss,
    isBossStage: stageNumber % 10 === 0,
    shields: 3,
    maxShields: 3,
    score: 0,
    combo: 1,
    comboTimer: 0,
    progress: 0,
    speedKmh: 288,
    dashCooldownRatio: 0,
    blasterEnergy: 100,
    powerUps: {
      shieldAegis: 0,
      speedBoost: 0,
      multiplier: 0,
      speedSlow: 0,
    },
    bossHpRatio: -1,
    bossActive: false,
    prismsCollected: 0,
    totalPrisms: 0,
    dronesDestroyed: 0,
    craftXRatio: 0,
    bannerText: null,
  };
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HyperLaneEngine | null>(null);

  const [saveData, setSaveData] = useState<PlayerSaveData>(() => loadSaveData());
  const saveDataRef = useRef(saveData);
  saveDataRef.current = saveData;

  const initialQuery = useRef(() => {
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const stageParam = Number(params.get('stage') || '0');
    return { autostart, stageParam };
  });
  const queryInfo = initialQuery.current();

  const initialStage =
    queryInfo.stageParam >= 1 && queryInfo.stageParam <= 100
      ? queryInfo.stageParam
      : saveData.highestUnlockedStage;

  const [selectedStage, setSelectedStage] = useState<number>(initialStage);
  const [phase, setPhase] = useState<GamePhase>(queryInfo.autostart ? 'playing' : 'title');
  const [stageModalOpen, setStageModalOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(() => createInitialHud(initialStage));
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const stageModalOpenRef = useRef(stageModalOpen);
  stageModalOpenRef.current = stageModalOpen;
  const selectedStageRef = useRef(selectedStage);
  selectedStageRef.current = selectedStage;

  // Mirror game state to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  // Guard engine keyboard handling while StageSelectModal is open
  useEffect(() => {
    engineRef.current?.setModalOpen(stageModalOpen);
  }, [stageModalOpen]);

  const startStageNow = useCallback((stageNumber: number) => {
    arcadeAudio.unlock();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setStageModalOpen(false);
    setRunSummary(null);
    setSelectedStage(stageNumber);
    setPhase('playing');
    document.body.dataset.state = 'playing';
    engineRef.current?.setPhase('playing');
    engineRef.current?.startStage(stageNumber);
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      arcadeAudio.setMuted(next);
      return next;
    });
  }, []);

  // Initialize Three.js engine once in isolated container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new HyperLaneEngine(
      mount,
      {
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
        },
        onRunComplete: (summary) => {
          if (summary.victory) {
            setSaveData((prev) =>
              saveStageVictory(prev, summary.stageNumber, summary.score, summary.stars),
            );
          }
          setRunSummary(summary);
          setPhase('gameover');
          document.body.dataset.state = 'gameover';
          engine.setPhase('gameover');
        },
        onPhaseChangeRequest: (nextPhase) => {
          setPhase(nextPhase);
          document.body.dataset.state = nextPhase;
          engine.setPhase(nextPhase);
        },
      },
      (stageNum) => saveDataRef.current.records[stageNum]?.bestScore ?? 0,
      selectedStageRef.current,
    );

    engineRef.current = engine;

    if (queryInfo.autostart) {
      engine.setPhase('playing');
      engine.startStage(selectedStageRef.current);
      document.body.dataset.state = 'playing';
    } else {
      engine.setPhase('title');
      document.body.dataset.state = 'title';
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global keyboard shortcuts (Escape closes modal, Title Start with Enter/Space, Mute [M])
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && stageModalOpenRef.current) {
        e.preventDefault();
        setStageModalOpen(false);
        return;
      }
      if (e.code === 'KeyM') {
        e.preventDefault();
        toggleMute();
        return;
      }
      if (phaseRef.current === 'title' && !stageModalOpenRef.current) {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          startStageNow(selectedStageRef.current);
        }
      } else if (phaseRef.current === 'gameover' && !stageModalOpenRef.current) {
        if (e.code === 'Enter') {
          e.preventDefault();
          const btn = document.querySelector<HTMLButtonElement>('[data-start="true"]');
          btn?.click();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [startStageNow, toggleMute]);

  const handleSelectStageFromModal = (stageNum: number) => {
    setSelectedStage(stageNum);
    setStageModalOpen(false);
    if (phase === 'title') {
      engineRef.current?.previewStageTheme(stageNum);
      setHud(createInitialHud(stageNum));
    } else {
      startStageNow(stageNum);
    }
  };

  const handlePause = () => {
    setPhase('paused');
    document.body.dataset.state = 'paused';
    engineRef.current?.setPhase('paused');
  };

  const handleResume = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setPhase('playing');
    document.body.dataset.state = 'playing';
    engineRef.current?.setPhase('playing');
  };

  const handleTitle = () => {
    setRunSummary(null);
    setPhase('title');
    document.body.dataset.state = 'title';
    engineRef.current?.setPhase('title');
    engineRef.current?.previewStageTheme(selectedStage);
  };

  const currentSector = getSectorForStage(selectedStage);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#060913]">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        data-testid="webgl-mount"
        className="absolute inset-0 w-full h-full"
      />

      {/* Title Screen Overlay */}
      {phase === 'title' && (
        <TitleScreen
          selectedStage={selectedStage}
          saveData={saveData}
          isMuted={isMuted}
          onLaunch={() => startStageNow(selectedStage)}
          onOpenStages={() => setStageModalOpen(true)}
          onToggleMute={toggleMute}
        />
      )}

      {/* Active Gameplay HUD */}
      {phase === 'playing' && (
        <GameHud
          hud={hud}
          isMuted={isMuted}
          onToggleMute={toggleMute}
          onPause={handlePause}
          onRestart={() => startStageNow(selectedStage)}
          onSlideStart={() => engineRef.current?.beginTouchSlide()}
          onSlideMove={(deltaPx, spanPx) => engineRef.current?.moveTouchSlide(deltaPx, spanPx)}
          onSlideEnd={() => engineRef.current?.endTouchSlide()}
          onTouchJump={() => engineRef.current?.triggerVirtualJump()}
          onTouchDash={() => engineRef.current?.triggerVirtualDash()}
          onTouchFire={() => engineRef.current?.triggerVirtualFire()}
        />
      )}

      {/* Pause / Victory / Game Over Modal */}
      {(phase === 'paused' || phase === 'gameover') && (
        <StatusModal
          phase={phase}
          stageNumber={selectedStage}
          stageName={getStageName(selectedStage)}
          sectorName={currentSector.name}
          summary={runSummary}
          onResume={handleResume}
          onRetry={() => startStageNow(selectedStage)}
          onNextStage={() => startStageNow(Math.min(100, selectedStage + 1))}
          onOpenStages={() => setStageModalOpen(true)}
          onTitle={handleTitle}
        />
      )}

      {/* 100-Stage Sector Selector */}
      {stageModalOpen && (
        <StageSelectModal
          selectedStage={selectedStage}
          saveData={saveData}
          onSelectStage={handleSelectStageFromModal}
          onClose={() => setStageModalOpen(false)}
        />
      )}

      {/* Offline Status Toast */}
      <OfflineIndicator />
    </main>
  );
}
