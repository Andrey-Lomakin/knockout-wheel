import type { RendererKind, WheelParticipant } from '../game/types';
import type { Announcement } from '../game/model';
import Wheel from './Wheel';
import WheelControls from './WheelControls';
import ResultPanel from './ResultPanel';
import './wheel.css';

interface WheelStageProps {
  participants: WheelParticipant[];
  activeCount: number;
  spinning: boolean;
  durationSec: number;
  spinDuration: number;
  renderer: RendererKind;
  /** Отладка: не рисовать геометрию и подписи колеса. */
  debugHideWheel: boolean;
  /** Отладка: искры рождаются постоянно, вне casino-фазы. */
  debugParticles: boolean;
  lastResult: string | null;
  autoSpin: boolean;
  autoRunning: boolean;
  spinSignal: number;
  roundRevision: number;
  lastOut: Announcement | null;
  dimmedId: string | null;
  onDurationChange: (value: number) => void;
  onAutoChange: () => void;
  onSpinRequest: () => void;
  onSpinStart: () => void;
  onSpinEnd: (winner: WheelParticipant) => void;
  onResetRound: () => void;
}

/** Сценa: панель управления + колесо + результат. */
export default function WheelStage(props: WheelStageProps) {
  return (
    <>
      <WheelControls
        spinDuration={props.spinDuration}
        autoSpin={props.autoSpin}
        disabled={props.spinning}
        onChange={props.onDurationChange}
        onAutoChange={props.onAutoChange}
      />
      <Wheel
        participants={props.participants}
        activeCount={props.activeCount}
        spinning={props.spinning}
        durationSec={props.durationSec}
        autoRunning={props.autoRunning}
        spinSignal={props.spinSignal}
        roundRevision={props.roundRevision}
        lastOut={props.lastOut}
        dimmedId={props.dimmedId}
        renderer={props.renderer}
        debugHideWheel={props.debugHideWheel}
        debugParticles={props.debugParticles}
        onSpinRequest={props.onSpinRequest}
        onSpinStart={props.onSpinStart}
        onSpinEnd={props.onSpinEnd}
      />
      <ResultPanel lastResult={props.lastResult} onResetRound={props.onResetRound} />
    </>
  );
}