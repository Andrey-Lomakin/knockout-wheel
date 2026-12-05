import { useCallback, useEffect, useRef, useState } from 'react';
import { useWheelGame } from './game/useWheelGame';
import AddParticipants from './participants/AddParticipants';
import ParticipantList from './participants/ParticipantList';
import WheelStage from './wheel/WheelStage';
import MusicPlayer from './music/MusicPlayer';
import Options from './options/Options';
import { buildShareUrl, clearShareParams, parseShareNames } from './lib/share';
import SeasonalDecorations from './seasonal/SeasonalDecorations';
import { getSeasonalTheme } from './seasonal/seasonalModel';
import './App.css';

export default function App() {
  const game = useWheelGame();
  const seasonalTheme = getSeasonalTheme();
  const { replaceParticipants, spinning } = game;
  const [debugHideWheel, setDebugHideWheel] = useState(false);
  const [debugParticles, setDebugParticles] = useState(false);

  // Какой `search` уже применяли — чтобы та же ссылка не заменяла список повторно.
  const appliedSearchRef = useRef<string | null>(null);

  const applyFromUrl = useCallback(() => {
    // Анимация держит снимок состава: замена во время спина смешала бы два раунда.
    if (spinning) return;
    const search = window.location.search;
    if (search === appliedSearchRef.current) return;
    const names = parseShareNames(search);
    if (names) {
      appliedSearchRef.current = search;
      replaceParticipants(names);
      // Убираем параметры из URL, чтобы при обновлении не вернулись старые юзеры.
      clearShareParams();
    }
  }, [replaceParticipants, spinning]);

  // Читаем параметры при открытии и при навигации (back/forward) в том же окне.
  useEffect(() => {
    applyFromUrl();
    window.addEventListener('popstate', applyFromUrl);
    return () => window.removeEventListener('popstate', applyFromUrl);
  }, [applyFromUrl]);

  // Возвращает, действительно ли ссылка попала в буфер обмена: на http и без разрешения
  // clipboard недоступен, и сообщать об успехе в этом случае нельзя.
  const handleShare = useCallback(async (): Promise<boolean> => {
    const names = game.participants.map((p) => p.name.trim()).filter(Boolean);
    if (names.length === 0) return false;
    try {
      await navigator.clipboard.writeText(buildShareUrl(names));
      return true;
    } catch {
      return false;
    }
  }, [game.participants]);

  return (
    <div className={`page ${seasonalTheme.wheelLights ? 'season-wheel-lights' : ''} ${seasonalTheme.snowCaps ? 'season-snow-caps' : ''}`}>
      <SeasonalDecorations theme={seasonalTheme} />
      <header className="header">
        <h1>Колесо выбивания</h1>
        <span className="count">
          Активных: <b>{game.activeCount}</b> из {game.participants.length}
        </span>
      </header>

      <div className="layout">
        <aside className="panel">
          <MusicPlayer />
          <AddParticipants onAdd={game.addParticipants} locked={game.spinning} />
          <ParticipantList
            participants={game.participants}
            eliminatedIds={game.eliminatedIds}
            podium={game.podium}
            locked={game.spinning}
            onRename={game.rename}
            onWeight={game.setWeight}
            onToggle={game.toggleEnabled}
            onRemove={game.remove}
            onClear={game.clear}
            onShare={handleShare}
          />
          <Options
            renderer={game.renderer}
            disabled={game.spinning}
            debugHideWheel={debugHideWheel}
            debugParticles={debugParticles}
            onRendererChange={game.setRenderer}
            onDebugHideWheelChange={setDebugHideWheel}
            onDebugParticlesChange={setDebugParticles}
          />
        </aside>

        <main className="stage">
          <WheelStage
            participants={game.wheelParticipants}
            activeCount={game.activeCount}
            spinning={game.spinning}
            durationSec={game.spinDuration}
            spinDuration={game.spinDuration}
            renderer={game.renderer}
            debugHideWheel={debugHideWheel}
            debugParticles={debugParticles}
            lastResult={game.lastResult}
            autoSpin={game.autoSpin}
            autoRunning={game.autoActive}
            spinSignal={game.spinSignal}
            roundRevision={game.roundRevision}
            lastOut={game.lastOut}
            dimmedId={game.pendingOutId}
            onDurationChange={game.setSpinDuration}
            onAutoChange={game.toggleAuto}
            onSpinRequest={game.pressSpin}
            onSpinStart={game.handleSpinStart}
            onSpinEnd={game.handleSpinEnd}
            onResetRound={game.resetRound}
          />
        </main>
      </div>
      <footer className="footer">
        <a href="https://github.com/Andrey-Lomakin/knockout-wheel" target="_blank" rel="noreferrer">
          GitHub
        </a>
      </footer>
    </div>
  );
}
