import type { RendererKind } from '../../game/types';
import type { Segment } from '../wheelModel';

export type { RendererKind };

/** Всё, что нужно рендереру для одного кадра. */
export interface WheelScene {
  /** CSS-размер стороны канваса. */
  size: number;
  segments: Segment[];
  names: string[];
  rotation: number;
  dimmedIndex: number;
  /** Включён ли casino-эффект: колесо пульсирует жёлтым свечением (только WebGL). */
  casinoGlow?: boolean;
  /** Фаза пульсации (рад), меняется каждый кадр. */
  glowPhase?: number;
  /** Выпускать ли искры из обода (WebGL; отключается при reduced motion). */
  casinoParticles?: boolean;
  /** Время кадра в мс — для шага симуляции частиц. */
  timeMs?: number;
  /** Отладка: не рисовать геометрию и подписи колеса. */
  debugHideWheel?: boolean;
}

export interface WheelRenderer {
  draw(scene: WheelScene): void;
  dispose(): void;
}
