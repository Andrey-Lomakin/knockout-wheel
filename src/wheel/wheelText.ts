import type { Segment } from './wheelModel';
import { WHEEL_RADIUS_INSET } from './wheelTheme';

/** Обрезает длинный текст с многоточием. */
export function truncate(text: string, max: number): string {
  return text.length > max ? text.slice(0, max - 1) + '…' : text;
}

/** Размер шрифта подписи масштабируется от размера колеса (мин. 14px). */
export function wheelFontSize(size: number): number {
  return Math.max(14, Math.round(size * 0.035));
}

export interface LabelLayout {
  /** Уже обрезанный текст. */
  text: string;
  /** Средний угол сектора (рад). */
  angle: number;
  /** Радиус, на котором стоит подпись (CSS px). */
  radius: number;
  fontSize: number;
  dimmed: boolean;
}

/**
 * Чистая раскладка подписей: общая для Canvas 2D и WebGL2, чтобы рендереры
 * не разъезжались по обрезке, размеру шрифта и правилу пропуска узких секторов.
 */
export function layoutLabels(
  size: number,
  segments: Segment[],
  names: string[],
  dimmedIndex = -1,
): LabelLayout[] {
  if (size <= 0) return [];

  const radius = size / 2 - WHEEL_RADIUS_INSET;
  const fontSize = wheelFontSize(size);
  // Подпись пропускается, если сектор для неё слишком узкий (высокий вес = узкая доля):
  // сравниваем длину дуги на радиусе текста с высотой строки, иначе имена налезают друг на друга.
  const textRadius = radius - 12;

  const labels: LabelLayout[] = [];
  for (let i = 0; i < segments.length; i++) {
    const span = segments[i].end - segments[i].start;
    if (span * textRadius < fontSize * 1.1) continue;
    labels.push({
      text: truncate(names[i] ?? '', 14),
      angle: (segments[i].start + segments[i].end) / 2,
      radius: textRadius,
      fontSize,
      dimmed: i === dimmedIndex,
    });
  }
  return labels;
}
