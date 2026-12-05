import { TWO_PI, type Segment } from './wheelModel';
import { layoutLabels } from './wheelText';
import {
  WHEEL_BASE_COLOR,
  WHEEL_BORDER_COLOR,
  WHEEL_BORDER_WIDTH,
  WHEEL_DIMMED_COLOR,
  WHEEL_LABEL_COLOR,
  wheelLabelFill,
  wheelLabelFont,
  wheelRadius,
} from './wheelTheme';

/**
 * Чистая отрисовка колеса на canvas при заданном повороте.
 * `size` — CSS-размер стороны в пикселях; приходит снаружи (из ResizeObserver),
 * чтобы не читать `clientWidth` на каждом кадре и не вызывать лишний reflow.
 * Бэкбуфер переустанавливается только когда размер реально изменился.
 */
export function drawWheel(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  size: number,
  segments: Segment[],
  names: string[],
  rotation: number,
  /** Индекс погасшего сектора (выбывший ждёт следующего спина); -1 — такого нет. */
  dimmedIndex = -1,
): void {
  if (size <= 0) return;

  const dpr = window.devicePixelRatio || 1;
  const pixels = Math.round(size * dpr);
  if (canvas.width !== pixels || canvas.height !== pixels) {
    canvas.width = pixels;
    canvas.height = pixels;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const cx = size / 2;
  const cy = size / 2;
  const radius = wheelRadius(size);
  ctx.clearRect(0, 0, size, size);

  if (segments.length === 0) return;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TWO_PI);
  ctx.fillStyle = WHEEL_BASE_COLOR;
  ctx.fill();

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, seg.start, seg.end);
    ctx.closePath();
    ctx.fillStyle = i === dimmedIndex ? WHEEL_DIMMED_COLOR : seg.color;
    ctx.fill();
    ctx.strokeStyle = WHEEL_BORDER_COLOR;
    ctx.lineWidth = WHEEL_BORDER_WIDTH;
    ctx.stroke();
  }

  const labels = layoutLabels(size, segments, names, dimmedIndex);
  ctx.fillStyle = WHEEL_LABEL_COLOR;
  if (labels.length > 0) {
    ctx.font = wheelLabelFont(labels[0].fontSize);
    ctx.textAlign = 'right';
  }
  for (const label of labels) {
    ctx.save();
    ctx.rotate(label.angle);
    ctx.translate(label.radius, 4);
    ctx.fillStyle = wheelLabelFill(label.dimmed);
    ctx.fillText(label.text, 0, 0);
    ctx.restore();
  }

  ctx.restore();
}
