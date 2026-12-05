import { TWO_PI, type Segment } from '../wheelModel';
import {
  hexToRgba,
  WHEEL_BORDER_COLOR,
  WHEEL_BORDER_WIDTH,
  WHEEL_DIMMED_COLOR,
  WHEEL_RIM_SHADE,
  WHEEL_TOP_EPSILON,
  type WheelColor,
} from '../wheelTheme';
import type { Vec3 } from './webgl2Camera';

export type { Vec3 };

export interface Vec2 {
  x: number;
  y: number;
}

/** Треугольники в локальных координатах колеса (x вправо, y вниз, z — толщина). */
export interface GeometryBuffers {
  /** Тройки x, y, z. */
  positions: number[];
  /** Тройки nx, ny, nz на каждую вершину. */
  normals: number[];
  /** Четвёрки r, g, b, a на каждую вершину. */
  colors: number[];
}

/** Шаг тесселяции дуг: 3° даёт гладкий круг без лишних вершин. */
export const ARC_STEP = (3 * Math.PI) / 180;

export function pointAt(angle: number, radius: number): Vec2 {
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
}

export function emptyGeometry(): GeometryBuffers {
  return { positions: [], normals: [], colors: [] };
}

function pushVertex(
  geometry: GeometryBuffers,
  point: Vec3,
  normal: Vec3,
  color: WheelColor,
): void {
  geometry.positions.push(point.x, point.y, point.z);
  geometry.normals.push(normal.x, normal.y, normal.z);
  geometry.colors.push(color.r, color.g, color.b, color.a);
}

function pushTriangle(
  geometry: GeometryBuffers,
  a: Vec3,
  b: Vec3,
  c: Vec3,
  normal: Vec3,
  color: WheelColor,
): void {
  pushVertex(geometry, a, normal, color);
  pushVertex(geometry, b, normal, color);
  pushVertex(geometry, c, normal, color);
}

export function appendGeometry(target: GeometryBuffers, source: GeometryBuffers): void {
  for (const value of source.positions) target.positions.push(value);
  for (const value of source.normals) target.normals.push(value);
  for (const value of source.colors) target.colors.push(value);
}

function stepCount(span: number, step: number): number {
  return Math.max(1, Math.ceil(Math.abs(span) / step - 1e-9));
}

function shade(color: WheelColor, factor: number): WheelColor {
  return { r: color.r * factor, g: color.g * factor, b: color.b * factor, a: color.a };
}

/** Веер треугольников верхней грани на высоте `z`. */
export function buildFan(
  start: number,
  end: number,
  radius: number,
  z: number,
  color: WheelColor,
  step = ARC_STEP,
): GeometryBuffers {
  const geometry = emptyGeometry();
  const span = end - start;
  const steps = stepCount(span, step);
  const center: Vec3 = { x: 0, y: 0, z };
  const normal: Vec3 = { x: 0, y: 0, z: 1 };

  for (let i = 0; i < steps; i++) {
    const a0 = start + (span * i) / steps;
    const a1 = start + (span * (i + 1)) / steps;
    const p0 = pointAt(a0, radius);
    const p1 = pointAt(a1, radius);
    pushTriangle(
      geometry,
      center,
      { x: p0.x, y: p0.y, z },
      { x: p1.x, y: p1.y, z },
      normal,
      color,
    );
  }
  return geometry;
}

/** Внешняя цилиндрическая стенка сегмента от z=0 до z=height. */
function buildRimSegment(
  start: number,
  end: number,
  radius: number,
  height: number,
  color: WheelColor,
  step = ARC_STEP,
): GeometryBuffers {
  const geometry = emptyGeometry();
  const span = end - start;
  const steps = stepCount(span, step);
  const bottomColor = shade(color, WHEEL_RIM_SHADE * 0.82);
  const topColor = shade(color, WHEEL_RIM_SHADE);

  for (let i = 0; i < steps; i++) {
    const a0 = start + (span * i) / steps;
    const a1 = start + (span * (i + 1)) / steps;
    const p0 = pointAt(a0, radius);
    const p1 = pointAt(a1, radius);
    const n0: Vec3 = { x: Math.cos(a0), y: Math.sin(a0), z: 0 };
    const n1: Vec3 = { x: Math.cos(a1), y: Math.sin(a1), z: 0 };

    const b0: Vec3 = { x: p0.x, y: p0.y, z: 0 };
    const b1: Vec3 = { x: p1.x, y: p1.y, z: 0 };
    const t0: Vec3 = { x: p0.x, y: p0.y, z: height };
    const t1: Vec3 = { x: p1.x, y: p1.y, z: height };

    pushVertex(geometry, b0, n0, bottomColor);
    pushVertex(geometry, b1, n1, bottomColor);
    pushVertex(geometry, t1, n1, topColor);

    pushVertex(geometry, b0, n0, bottomColor);
    pushVertex(geometry, t1, n1, topColor);
    pushVertex(geometry, t0, n0, topColor);
  }
  return geometry;
}

/** Тонкий квад вдоль радиальной границы на верхней грани. */
export function buildRadialBorders(
  segments: Segment[],
  radius: number,
  z: number,
  thickness = WHEEL_BORDER_WIDTH,
  color = hexToRgba(WHEEL_BORDER_COLOR),
): GeometryBuffers {
  const geometry = emptyGeometry();
  const half = thickness / 2;
  const normal: Vec3 = { x: 0, y: 0, z: 1 };

  for (const segment of segments) {
    const angle = segment.start;
    const side: Vec2 = { x: -Math.sin(angle), y: Math.cos(angle) };
    const rim = pointAt(angle, radius);

    const c0: Vec3 = { x: side.x * half, y: side.y * half, z };
    const c1: Vec3 = { x: -side.x * half, y: -side.y * half, z };
    const r0: Vec3 = { x: rim.x + side.x * half, y: rim.y + side.y * half, z };
    const r1: Vec3 = { x: rim.x - side.x * half, y: rim.y - side.y * half, z };

    pushTriangle(geometry, c0, r0, c1, normal, color);
    pushTriangle(geometry, c1, r0, r1, normal, color);
  }
  return geometry;
}

/** Тонкое кольцо по ободу на верхней грани. */
export function buildOuterRing(
  radius: number,
  z: number,
  thickness = WHEEL_BORDER_WIDTH,
  color = hexToRgba(WHEEL_BORDER_COLOR),
  step = ARC_STEP,
): GeometryBuffers {
  const geometry = emptyGeometry();
  const half = thickness / 2;
  const steps = stepCount(TWO_PI, step);
  const normal: Vec3 = { x: 0, y: 0, z: 1 };

  for (let i = 0; i < steps; i++) {
    const a0 = (TWO_PI * i) / steps;
    const a1 = (TWO_PI * (i + 1)) / steps;
    const inner0 = pointAt(a0, radius - half);
    const outer0 = pointAt(a0, radius + half);
    const inner1 = pointAt(a1, radius - half);
    const outer1 = pointAt(a1, radius + half);

    pushTriangle(
      geometry,
      { x: inner0.x, y: inner0.y, z },
      { x: outer0.x, y: outer0.y, z },
      { x: inner1.x, y: inner1.y, z },
      normal,
      color,
    );
    pushTriangle(
      geometry,
      { x: inner1.x, y: inner1.y, z },
      { x: outer0.x, y: outer0.y, z },
      { x: outer1.x, y: outer1.y, z },
      normal,
      color,
    );
  }
  return geometry;
}

/**
 * Ключ статической геометрии: меняется при смене состава, радиуса, толщины или
 * погасшего сектора, но не при вращении.
 */
export function geometryKey(
  segments: Segment[],
  radius: number,
  height: number,
  dimmedIndex: number,
): string {
  let key = `${radius}|${height}|${dimmedIndex}`;
  for (const segment of segments) {
    key += `|${segment.start},${segment.end},${segment.color}`;
  }
  return key;
}

/** Полная 3D-геометрия колеса: верхняя грань, внешняя стенка, границы и обод. */
export function buildExtrudedWheel(
  segments: Segment[],
  radius: number,
  height: number,
  dimmedIndex: number,
  step = ARC_STEP,
): GeometryBuffers {
  const geometry = emptyGeometry();
  if (segments.length === 0) return geometry;
  const topZ = height + WHEEL_TOP_EPSILON;

  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    const color = hexToRgba(i === dimmedIndex ? WHEEL_DIMMED_COLOR : segment.color);
    appendGeometry(geometry, buildFan(segment.start, segment.end, radius, height, color, step));
    appendGeometry(
      geometry,
      buildRimSegment(segment.start, segment.end, radius, height, color, step),
    );
  }

  appendGeometry(geometry, buildRadialBorders(segments, radius, topZ));
  appendGeometry(geometry, buildOuterRing(radius, topZ));
  return geometry;
}

export interface LabelQuad {
  /** Тройки x, y, z в локальных координатах колеса. */
  positions: number[];
  /** Пары u, v на текстуре. */
  uvs: number[];
}

/**
 * Квад подписи, повёрнутый под средний угол сектора и лежащий на верхней грани.
 * Текстура рисуется с выравниванием по правому краю и базовой линии, поэтому её
 * правый нижний угол (с учётом `padding`) садится в точку (radius, baselineOffset).
 * UV идут сверху вниз: v=1 — верх текстуры (с учётом UNPACK_FLIP_Y_WEBGL).
 */
export function labelQuad(
  angle: number,
  radius: number,
  width: number,
  height: number,
  padding = 4,
  baselineOffset = 4,
  z = 0,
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
    positions.push(px * cos - py * sin, px * sin + py * cos, z);
    uvs.push(corner.u, corner.v);
  };

  // TL, TR, BL и BL, TR, BR.
  for (const index of [0, 1, 3, 3, 1, 2]) {
    emit(corners[index]);
  }

  return { positions, uvs };
}
