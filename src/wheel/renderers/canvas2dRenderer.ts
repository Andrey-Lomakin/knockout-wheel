import { drawWheel } from '../wheelDraw';
import type { WheelRenderer, WheelScene } from './types';

/** Адаптер над существующим Canvas 2D-рендерером. */
export function createCanvas2dRenderer(canvas: HTMLCanvasElement): WheelRenderer | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  return {
    draw(scene: WheelScene) {
      drawWheel(
        canvas,
        ctx,
        scene.size,
        scene.segments,
        scene.names,
        scene.rotation,
        scene.dimmedIndex,
      );
    },
    dispose() {
      // Canvas 2D не владеет внешними ресурсами.
    },
  };
}
