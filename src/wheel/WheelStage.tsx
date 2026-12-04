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
  lastResult: string | null;
  autoSpin: boolean;
  autoRunning: boolean;
  spinSignal: number;
  roundRevision: number;
  lastOut: Announcement | null;
  dimmedId: string | null;
  onDurationChange: (value: number) => void;
  onRendererChange: (value: RendererKind) => void;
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
        renderer={props.renderer}
        disabled={props.spinning}
        onChange={props.onDurationChange}
        onRendererChange={props.onRendererChange}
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
        onSpinRequest={props.onSpinRequest}
        onSpinStart={props.onSpinStart}
        onSpinEnd={props.onSpinEnd}
      />
      <ResultPanel lastResult={props.lastResult} onResetRound={props.onResetRound} />
    </>
  );
}