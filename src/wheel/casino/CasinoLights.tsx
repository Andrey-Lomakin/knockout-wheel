import type { RendererKind } from '../../game/types';

interface CasinoLightsProps {
  renderer: RendererKind;
}

/**
 * Круглая рамка бегущих огней для Canvas 2D.
 * В WebGL огней нет: колесо само пульсирует тёплым свечением в рендерере.
 */
export default function CasinoLights({ renderer }: CasinoLightsProps) {
  if (renderer === 'webgl2') return null;
  return <div className="casino-frame" />;
}
