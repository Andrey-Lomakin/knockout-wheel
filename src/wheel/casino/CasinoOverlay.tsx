import type { RendererKind } from '../../game/types';
import { CASINO_CONFIG } from './casinoConfig';
import CasinoLights from './CasinoLights';
import SlotReel from './SlotReel';
import type { CasinoOutcome, CasinoPhase } from './casinoModel';
import './casino.css';

interface CasinoOverlayProps {
  phase: CasinoPhase;
  outcome: CasinoOutcome | null;
  durationSec: number;
  renderer: RendererKind;
}

/** Презентационный слой casino-фичи. Не знает об участниках и игровом рандоме. */
export default function CasinoOverlay({
  phase,
  outcome,
  durationSec,
  renderer,
}: CasinoOverlayProps) {
  if (phase === 'idle' || !outcome) return null;

  const spinEndMs = durationSec * 1000;
  // После смешанной комбинации подписи нет: участник уже выбыл, «ещё раз» было бы неверно.
  const title = phase === 'result'
    ? outcome.isJackpot ? CASINO_CONFIG.label : null
    : 'LUCKY SPIN';
  const resultClass = phase === 'result' && outcome.isJackpot ? 'is-jackpot' : '';

  return (
    <div className="casino-layer" aria-hidden="true">
      <CasinoLights renderer={renderer} />
      <div className={`casino-machine ${phase === 'result' ? 'is-result' : ''} ${resultClass}`}>
        {title !== null && <span className="casino-machine-title">{title}</span>}
        <div className="casino-reels">
          {outcome.reels.map((symbol, index) => (
            <SlotReel
              key={`${index}-${symbol}`}
              finalSymbol={symbol}
              stopAtMs={spinEndMs - CASINO_CONFIG.reelStopOffsetsMs[index]}
              reelIndex={index}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
