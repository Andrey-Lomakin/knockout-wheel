import { useEffect, useRef, useState } from 'react';
import type { RendererKind } from '../game/types';
import type { Segment } from './wheelModel';
import { createCanvas2dRenderer } from './renderers/canvas2dRenderer';
import { createWebgl2Renderer } from './renderers/webgl2Renderer';
import type { WheelRenderer } from './renderers/types';

interface WheelCanvasProps {
  segments: Segment[];
  names: string[];
  rotation: number;
  dimmedIndex: number;
  renderer: RendererKind;
}

/**
 * Владеет canvas, его размером и жизненным циклом рендерера.
 * При смене рендерера родитель перемонтирует компонент через `key`.
 */
export default function WheelCanvas({
  segments,
  names,
  rotation,
  dimmedIndex,
  renderer,
}: WheelCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // CSS-размер стороны канваса; обновляется по ResizeObserver, а не читается каждый кадр.
  const [size, setSize] = useState(0);
  const [canvasKey, setCanvasKey] = useState(0);
  const [webglFailed, setWebglFailed] = useState(false);
  const rendererRef = useRef<WheelRenderer | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (renderer === 'webgl2' && !webglFailed) {
      const created = createWebgl2Renderer(canvas);
      if (!created) {
        // Канвас уже привязан к WebGL2; для Canvas 2D нужен новый элемент.
        setWebglFailed(true);
        setCanvasKey((key) => key + 1);
        return;
      }
      rendererRef.current = created;
      return () => {
        created.dispose();
        rendererRef.current = null;
      };
    }

    const created = createCanvas2dRenderer(canvas);
    rendererRef.current = created;
    return () => {
      created?.dispose();
      rendererRef.current = null;
    };
  }, [renderer, webglFailed, canvasKey]);

  // Следим за реальным размером канваса — иначе после ресайза окна колесо оставалось бы
  // нарисованным в старом разрешении до следующего спина.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const update = () => setSize(canvas.clientWidth);
    update();

    const observer = new ResizeObserver(update);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [canvasKey]);

  useEffect(() => {
    rendererRef.current?.draw({ size, segments, names, rotation, dimmedIndex });
  }, [size, segments, names, rotation, dimmedIndex, renderer, webglFailed, canvasKey]);

  return <canvas key={canvasKey} ref={canvasRef} className="wheel-canvas" />;
}
