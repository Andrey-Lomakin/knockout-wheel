import { describe, expect, it } from 'vitest';
import {
  WHEEL_EXTRUSION_RATIO,
  WHEEL_TILT,
  WHEEL_VERTICAL_SHIFT,
  wheelRadius,
} from '../wheelTheme';
import {
  cameraMetrics,
  computeMvp,
  DEFAULT_WHEEL_CAMERA,
  projectPoint,
  type Vec3,
} from './webgl2Camera';

const SIZE = 680;
const metrics = cameraMetrics(SIZE);
const R = wheelRadius(SIZE);
const H = R * WHEEL_EXTRUSION_RATIO;

function rimPoint(angle: number, z: number): Vec3 {
  return { x: Math.cos(angle) * R, y: Math.sin(angle) * R, z };
}

describe('cameraMetrics', () => {
  it('считает толщину как долю радиуса и верхний край со сдвигом вниз', () => {
    expect(metrics.radius).toBeCloseTo(R);
    expect(metrics.height).toBeCloseTo(H);
    expect(metrics.topTarget).toBeCloseTo(1 - 4 / SIZE - WHEEL_VERTICAL_SHIFT * 2);
  });
});

describe('projectPoint', () => {
  it('верх обода на z=H совпадает с верхним краем 2D-круга', () => {
    const point = projectPoint(rimPoint(-Math.PI / 2, H), 0, SIZE);
    expect(point.y).toBeCloseTo(metrics.topTarget, 6);
  });

  it('держит все точки обода по горизонтали в [-1, 1]', () => {
    for (let i = 0; i < 360; i++) {
      const angle = (i * Math.PI) / 180;
      for (const z of [0, H]) {
        const projected = projectPoint(rimPoint(angle, z), 0.7, SIZE);
        expect(Math.abs(projected.x)).toBeLessThanOrEqual(1 + 1e-9);
        expect(Math.abs(projected.y)).toBeLessThanOrEqual(1 + 1e-9);
      }
    }
  });

  it('при нулевом наклоне повторяет 2D-круг', () => {
    const config = { tilt: 0, extrusionRatio: WHEEL_EXTRUSION_RATIO };
    const top = projectPoint({ x: 0, y: -R, z: 0 }, 0, SIZE, config);
    const bottom = projectPoint({ x: 0, y: R, z: 0 }, 0, SIZE, config);
    expect(top.y).toBeCloseTo(metrics.topTarget, 6);
    // Низ круга на 2R/halfSize ниже верха (сдвиг уже учтён в topTarget).
    expect(bottom.y).toBeCloseTo(metrics.topTarget - (2 * R) / (SIZE / 2), 6);
  });

  it('верхняя грань лежит ближе к камере, чем нижний край стенки', () => {
    const top = projectPoint({ x: 0, y: 0, z: H }, 0, SIZE);
    const side = projectPoint({ x: 0, y: 0, z: 0 }, 0, SIZE);
    expect(top.depth).toBeLessThan(side.depth);
  });

  it('силуэт не зависит от поворота колеса', () => {
    function bounds(rotation: number) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < 360; i++) {
        const angle = (i * Math.PI) / 180;
        for (const z of [0, H]) {
          const p = projectPoint(rimPoint(angle, z), rotation, SIZE);
          minX = Math.min(minX, p.x);
          maxX = Math.max(maxX, p.x);
          minY = Math.min(minY, p.y);
          maxY = Math.max(maxY, p.y);
        }
      }
      return { minX, maxX, minY, maxY };
    }

    const a = bounds(0);
    const b = bounds(1.234);
    // Сетка углов дискретна, поэтому допускаем расхождение в пределах шага.
    expect(b.minX).toBeCloseTo(a.minX, 4);
    expect(b.maxX).toBeCloseTo(a.maxX, 4);
    expect(b.minY).toBeCloseTo(a.minY, 4);
    expect(b.maxY).toBeCloseTo(a.maxY, 4);
  });
});

describe('computeMvp', () => {
  it('возвращает единичную матрицу для нулевого размера', () => {
    expect(Array.from(computeMvp(0, 1))).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  });

  it('использует наклон камеры по умолчанию', () => {
    expect(DEFAULT_WHEEL_CAMERA.tilt).toBeCloseTo(WHEEL_TILT);
  });
});
