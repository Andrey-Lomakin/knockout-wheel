import {
  WHEEL_EXTRUSION_RATIO,
  WHEEL_TILT,
  WHEEL_VERTICAL_SHIFT,
  wheelRadius,
} from '../wheelTheme';

export interface WheelCameraConfig {
  /** Наклон колеса к камере (рад). */
  tilt: number;
  /** Толщина колеса как доля радиуса. */
  extrusionRatio: number;
}

export const DEFAULT_WHEEL_CAMERA: WheelCameraConfig = {
  tilt: WHEEL_TILT,
  extrusionRatio: WHEEL_EXTRUSION_RATIO,
};

export interface WheelCameraMetrics {
  /** CSS-радиус колеса. */
  radius: number;
  /** Половина CSS-размера канваса (масштаб NDC). */
  halfSize: number;
  /** Толщина колеса в CSS px. */
  height: number;
  /** NDC-координата верхнего края силуэта (как у 2D-круга). */
  topTarget: number;
  /** Вертикальный сдвиг проекции, чтобы верх обода совпал с 2D. */
  offsetY: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ProjectedPoint {
  /** NDC, -1..1. */
  x: number;
  y: number;
  /** NDC-глубина: меньше — ближе к камере. */
  depth: number;
}

/** Метрики проекции; зависят только от размера канваса и конфигурации камеры. */
export function cameraMetrics(
  size: number,
  config: WheelCameraConfig = DEFAULT_WHEEL_CAMERA,
): WheelCameraMetrics {
  const halfSize = size / 2;
  const radius = wheelRadius(size);
  const height = radius * config.extrusionRatio;
  // Сдвиг вниз: 0.02 размера в CSS px = 0.04 в NDC (полный диапазон 2).
  const shiftNdc = WHEEL_VERTICAL_SHIFT * 2;
  const topTarget = halfSize > 0 ? radius / halfSize - shiftNdc : 1 - shiftNdc;
  const cosTilt = Math.cos(config.tilt);
  const sinTilt = Math.sin(config.tilt);
  const top = halfSize > 0 ? (radius * cosTilt + height * sinTilt) / halfSize : 0;
  return {
    radius,
    halfSize,
    height,
    topTarget,
    offsetY: topTarget - top,
  };
}

/**
 * Ортографическая проекция с наклоном `Rx(tilt)` и поворотом колеса `Rz(rotation)`.
 * Матрица в column-major порядке для `uniformMatrix4fv` (WebGL).
 * NDC: `x = x1 / halfSize`, `y = -y2 / halfSize + offsetY`, `z = -z2 / halfSize`
 * (знак z перевёрнут, чтобы больший z2 — ближе к камере — давал меньшую глубину).
 */
export function computeMvp(
  size: number,
  rotation: number,
  config: WheelCameraConfig = DEFAULT_WHEEL_CAMERA,
): Float32Array {
  const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  if (size <= 0) return identity;

  const { halfSize, offsetY } = cameraMetrics(size, config);
  const cosR = Math.cos(rotation);
  const sinR = Math.sin(rotation);
  const cosT = Math.cos(config.tilt);
  const sinT = Math.sin(config.tilt);

  const sx = cosR / halfSize;
  const sy = sinR / halfSize;

  return new Float32Array([
    sx,
    (-cosT * sy),
    (-sinT * sy),
    0,
    -sy,
    (-cosT * sx),
    (-sinT * sx),
    0,
    0,
    sinT / halfSize,
    -cosT / halfSize,
    0,
    0,
    offsetY,
    0,
    1,
  ]);
}

/** Проекция локальной точки колеса в NDC (для тестов и подгонки оверлеев). */
export function projectPoint(
  point: Vec3,
  rotation: number,
  size: number,
  config: WheelCameraConfig = DEFAULT_WHEEL_CAMERA,
): ProjectedPoint {
  const m = computeMvp(size, rotation, config);
  const x = m[0] * point.x + m[4] * point.y + m[8] * point.z + m[12];
  const y = m[1] * point.x + m[5] * point.y + m[9] * point.z + m[13];
  const z = m[2] * point.x + m[6] * point.y + m[10] * point.z + m[14];
  return { x, y, depth: z };
}
