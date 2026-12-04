import { TWO_PI, type Segment } from '../wheelModel';
import {
  hexToRgba,
  WHEEL_BASE_COLOR,
  WHEEL_BORDER_COLOR,
  WHEEL_BORDER_WIDTH,
  WHEEL_DIMMED_COLOR,
  type WheelColor,
} from '../wheelTheme';

export interface Vec2 {
  x: number;
  y: number;
}

/** Треугольники в локальных координатах колеса (x вправо, y вниз), CSS px. */
export interface GeometryBuffers {
  /** Пары x, y. */
  positions: number[];
  /** Четвёрки r, g, b, a на каждую вершину. */
  colors: number[];
}

/** Шаг тесселяции дуг: 3° даёт гладкий круг без лишних вершин. */
export const ARC_STEP = (3 * Math.PI) / 180;

export function pointAt(angle: number, radius: number): Vec2 {
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
}

export function emptyGeometry(): GeometryBuffers {
  return { positions: [], colors: [] };
}

function pushVertex(geometry: GeometryBuffers, point: Vec2, color: WheelColor): void {
  geometry.positions.push(point.x, point.y);
  geometry.colors.push(color.r, color.g, color.b, color.a);
}

function pushTriangle(
  geometry: GeometryBuffers,
  a: Vec2,
  b: Vec2,
  c: Vec2,
  color: WheelColor,
): void {
  pushVertex(geometry, a, color);
  pushVertex(geometry, b, color);
  pushVertex(geometry, c, color);
}

export function appendGeometry(target: GeometryBuffers, source: GeometryBuffers): void {
  for (const value of source.positions) target.positions.push(value);
  for (const value of source.colors) target.colors.push(value);
}

function stepCount(span: number, step: number): number {
  return Math.max(1, Math.ceil(Math.abs(span) / step - 1e-9));
}

/** Веер треугольников от центра к дуге [start, end]. */
export function buildFan(
  start: number,
  end: number,
  radius: number,
  color: WheelColor,
  step = ARC_STEP,
): GeometryBuffers {
  const geometry = emptyGeometry();
  const span = end - start;
  const steps = stepCount(span, step);
  const center: Vec2 = { x: 0, y: 0 };

  for (let i = 0; i < steps; i++) {
    const a0 = start + (span * i) / steps;
    const a1 = start + (span * (i + 1)) / steps;
    pushTriangle(geometry, center, pointAt(a0, radius), pointAt(a1, radius), color);
  }
  return geometry;
}

/** Базовый круг под сегментами. */
export function buildDisc(radius: number, color: WheelColor, step = ARC_STEP): GeometryBuffers {
  return buildFan(0, TWO_PI, radius, color, step);
}

/** Заливка сегментов; погасший сегмент получает серый цвет. */
export function buildSegmentsGeometry(
  segments: Segment[],
  radius: number,
  dimmedIndex: number,
  step = ARC_STEP,
): GeometryBuffers {
  const geometry = emptyGeometry();
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    const color = hexToRgba(i === dimmedIndex ? WHEEL_DIMMED_COLOR : segment.color);
    appendGeometry(geometry, buildFan(segment.start, segment.end, radius, color, step));
  }
  return geometry;
}

/** Тонкий квад вдоль радиальной границы (от центра к ободу). */
export function buildRadialBorders(
  segments: Segment[],
  radius: number,
  thickness = WHEEL_BORDER_WIDTH,
  color = hexToRgba(WHEEL_BORDER_COLOR),
): GeometryBuffers {
  const geometry = emptyGeometry();
  const half = thickness / 2;

  for (const segment of segments) {
    const angle = segment.start;
    const normal: Vec2 = { x: -Math.sin(angle), y: Math.cos(angle) };
    const rim = pointAt(angle, radius);
    const center: Vec2 = { x: 0, y: 0 };

    const c0 = { x: center.x + normal.x * half, y: center.y + normal.y * half };
    const c1 = { x: center.x - normal.x * half, y: center.y - normal.y * half };
    const r0 = { x: rim.x + normal.x * half, y: rim.y + normal.y * half };
    const r1 = { x: rim.x - normal.x * half, y: rim.y - normal.y * half };

    pushTriangle(geometry, c0, r0, c1, color);
    pushTriangle(geometry, c1, r0, r1, color);
  }
  return geometry;
}

/** Тонкое кольцо по ободу (замена `ctx.stroke` у внешней дуги). */
export function buildOuterRing(
  radius: number,
  thickness = WHEEL_BORDER_WIDTH,
  color = hexToRgba(WHEEL_BORDER_COLOR),
  step = ARC_STEP,
): GeometryBuffers {
  const geometry = emptyGeometry();
  const half = thickness / 2;
  const steps = stepCount(TWO_PI, step);

  for (let i = 0; i < steps; i++) {
    const a0 = (TWO_PI * i) / steps;
    const a1 = (TWO_PI * (i + 1)) / steps;
    const inner0 = pointAt(a0, radius - half);
    const outer0 = pointAt(a0, radius + half);
    const inner1 = pointAt(a1, radius - half);
    const outer1 = pointAt(a1, radius + half);

    pushTriangle(geometry, inner0, outer0, inner1, color);
    pushTriangle(geometry, inner1, outer0, outer1, color);
  }
  return geometry;
}

/**
 * Ключ статической геометрии: меняется при смене состава, радиуса или
 * погасшего сектора, но не при вращении.
 */
export function geometryKey(
  segments: Segment[],
  radius: number,
  dimmedIndex: number,
): string {
  let key = `${radius}|${dimmedIndex}`;
  for (const segment of segments) {
    key += `|${segment.start},${segment.end},${segment.color}`;
  }
  return key;
}

/** Полная геометрия колеса одним списком треугольников. */
export function buildWheelGeometry(
  segments: Segment[],
  radius: number,
  dimmedIndex: number,
  step = ARC_STEP,
): GeometryBuffers {
  const geometry = emptyGeometry();
  appendGeometry(geometry, buildDisc(radius, hexToRgba(WHEEL_BASE_COLOR), step));
  appendGeometry(geometry, buildSegmentsGeometry(segments, radius, dimmedIndex, step));
  appendGeometry(geometry, buildRadialBorders(segments, radius, WHEEL_BORDER_WIDTH));
  appendGeometry(
    geometry,
    buildOuterRing(radius, WHEEL_BORDER_WIDTH, hexToRgba(WHEEL_BORDER_COLOR), step),
  );
  return geometry;
}

export interface LabelQuad {
  /** Пары x, y в локальных координатах колеса. */
  positions: number[];
  /** Пары u, v на текстуре. */
  uvs: number[];
}

/**
 * Квад подписи, повёрнутый под средний угол сектора. Текстура рисуется с
 * выравниванием по правому краю и базовой линии, поэтому её правый нижний угол
 * (с учётом `padding`) садится в точку (radius, baselineOffset), как в Canvas 2D.
 * UV идут сверху вниз: v=1 — верх текстуры (с учётом UNPACK_FLIP_Y_WEBGL).
 */
export function labelQuad(
  angle: number,
  radius: number,
  width: number,
  height: number,
  padding = 4,
  baselineOffset = 4,
): LabelQuad {
  const bx = width - padding;
  const by = height - padding;

  const corners = [
    { x: -bx, y: -by, u: 0, v: 1 },
    { x: width - bx, y: -by, u: 1, v: 1 },
    { x: width - bx, y: height - by, u: 1, v: 0 },
    { x: -bx, y: height - by, u: 0, v: 0 },
  ];

  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const positions: number[] = [];
  const uvs: number[] = [];

  const emit = (corner: (typeof corners)[number]) => {
    const px = radius + corner.x;
    const py = baselineOffset + corner.y;
    positions.push(px * cos - py * sin, px * sin + py * cos);
    uvs.push(corner.u, corner.v);
  };

  // TL, TR, BL и BL, TR, BR.
  for (const index of [0, 1, 3, 3, 1, 2]) {
    emit(corners[index]);
  }

  return { positions, uvs };
}
