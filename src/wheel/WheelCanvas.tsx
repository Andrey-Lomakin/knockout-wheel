import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RendererKind } from '../game/types';
import useLatest from '../hooks/useLatest';
import type { Segment } from './wheelModel';
import { createCanvas2dRenderer } from './renderers/canvas2dRenderer';
import { createWebgl2Renderer } from './renderers/webgl2Renderer';
import type { WheelRenderer } from './renderers/types';

interface WheelCanvasProps {
  segments: Segment[];
  names: string[];
  dimmedIndex: number;
  renderer: RendererKind;
  /** Актуальный угол без React-состояния. */
  getRotation: () => number;
  /** Подписка на кадры анимации: `(rotation) => unsubscribe`. */
  subscribe: (listener: (rotation: number) => void) => () => void;
}

/**
 * Владеет canvas, его размером и жизненным циклом рендерера.
 * При смене рендерера родитель перемонтирует компонент через `key`.
 */
export default function WheelCanvas({
  segments,
  names,
  dimmedIndex,
  renderer,
  getRotation,
  subscribe,
}: WheelCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // CSS-размер стороны канваса; обновляется по ResizeObserver, а не читается каждый кадр.
  const [size, setSize] = useState(0);
  const [canvasKey, setCanvasKey] = useState(0);
  const [webglFailed, setWebglFailed] = useState(false);
  const rendererRef = useRef<WheelRenderer | null>(null);

  const scene = useMemo(
    () => ({ size, segments, names, dimmedIndex }),
    [size, segments, names, dimmedIndex],
  );
  const sceneRef = useLatest(scene);

  // Кадровая отрисовка без участия React: угол приходит из анимации или читается из ref.
  const drawScene = useCallback(
    (rotation: number = getRotation()) => {
      rendererRef.current?.draw({ ...sceneRef(), rotation });
    },
    [sceneRef, getRotation],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (renderer === 'webgl2' && !webglFailed) {
      const created = createWebgl2Renderer(canvas, {
        onFatalError: () => {
          // Контекст не восстановился — перемонтируем canvas и уходим на Canvas 2D.
          setWebglFailed(true);
          setCanvasKey((key) => key + 1);
        },
      });
      if (!created) {
        // Канвас уже привязан к WebGL2; для Canvas 2D нужен новый элемент.
        setWebglFailed(true);
        setCanvasKey((key) => key + 1);
        return;
      }
      rendererRef.current = created;
      drawScene();
      return () => {
        created.dispose();
        rendererRef.current = null;
      };
    }

    const created = createCanvas2dRenderer(canvas);
    rendererRef.current = created;
    drawScene();
    return () => {
      created?.dispose();
      rendererRef.current = null;
    };
  }, [renderer, webglFailed, canvasKey, drawScene]);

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

  // Перерисовываем при смене состава/размера, а не на каждый кадр вращения.
  useEffect(() => {
    drawScene();
  }, [drawScene, scene]);

  // Кадры анимации приходят напрямую из rAF-хука, минуя React-рендер.
  useEffect(() => subscribe(drawScene), [subscribe, drawScene]);

  return <canvas key={canvasKey} ref={canvasRef} className="wheel-canvas" />;
}
