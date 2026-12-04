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
}

export interface WheelRenderer {
  draw(scene: WheelScene): void;
  dispose(): void;
}
