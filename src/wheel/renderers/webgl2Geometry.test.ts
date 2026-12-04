import { describe, expect, it } from 'vitest';
import { TWO_PI, type Segment } from '../wheelModel';
import {
  ARC_STEP,
  buildDisc,
  buildFan,
  buildOuterRing,
  buildRadialBorders,
  buildSegmentsGeometry,
  buildWheelGeometry,
  geometryKey,
  labelQuad,
  pointAt,
} from './webgl2Geometry';
import {
  hexToRgba,
  WHEEL_BASE_COLOR,
  WHEEL_DIMMED_COLOR,
} from '../wheelTheme';

const color = { r: 1, g: 0.5, b: 0, a: 1 };

function triangleArea(positions: number[], index: number): number {
  const offset = index * 6;
  const ax = positions[offset];
  const ay = positions[offset + 1];
  const bx = positions[offset + 2];
  const by = positions[offset + 3];
  const cx = positions[offset + 4];
  const cy = positions[offset + 5];
  return Math.abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2;
}

describe('hexToRgba', () => {
  it('разбирает #rrggbb и короткий #rgb', () => {
    expect(hexToRgba('#ff8000')).toEqual({ r: 1, g: 128 / 255, b: 0, a: 1 });
    expect(hexToRgba('#f00')).toEqual({ r: 1, g: 0, b: 0, a: 1 });
  });
});

describe('pointAt', () => {
  it('ставит точку на окружность', () => {
    const point = pointAt(0, 10);
    expect(point.x).toBeCloseTo(10);
    expect(point.y).toBeCloseTo(0);
    expect(Math.hypot(point.x, point.y)).toBeCloseTo(10);
  });
});

describe('buildFan', () => {
  it('каждый треугольник начинается в центре и заканчивается на дуге', () => {
    const geometry = buildFan(0, Math.PI / 2, 100, color, Math.PI / 4);
    expect(geometry.positions).toHaveLength(2 * 3 * 2);
    expect(geometry.colors).toHaveLength(2 * 3 * 4);

    for (let i = 0; i < 2; i++) {
      const offset = i * 6;
      expect(geometry.positions[offset]).toBe(0);
      expect(geometry.positions[offset + 1]).toBe(0);
      for (let vertex = 1; vertex < 3; vertex++) {
        const x = geometry.positions[offset + vertex * 2];
        const y = geometry.positions[offset + vertex * 2 + 1];
        expect(Math.hypot(x, y)).toBeCloseTo(100);
      }
    }
  });

  it('мелкий шаг даёт площадь, близкую к площади сектора', () => {
    const radius = 100;
    const geometry = buildFan(0, Math.PI / 2, radius, color, Math.PI / 180);
    const triangles = geometry.positions.length / 6;
    let area = 0;
    for (let i = 0; i < triangles; i++) area += triangleArea(geometry.positions, i);
    expect(area).toBeCloseTo((Math.PI * radius * radius) / 4, 0);
  });
});

describe('buildDisc', () => {
  it('полный круг тесселируется без пропусков', () => {
    const geometry = buildDisc(100, color);
    const steps = Math.ceil(TWO_PI / ARC_STEP - 1e-9);
    expect(geometry.positions).toHaveLength(steps * 6);
  });
});

describe('buildSegmentsGeometry', () => {
  it('красит погасший сегмент в серый', () => {
    const segments: Segment[] = [
      { start: 0, end: Math.PI, color: '#ef4444' },
      { start: Math.PI, end: TWO_PI, color: '#22c55e' },
    ];
    const geometry = buildSegmentsGeometry(segments, 100, 1);
    const lastVertex = geometry.colors.length - 4;
    const dimmed = hexToRgba(WHEEL_DIMMED_COLOR);
    expect(geometry.colors[lastVertex]).toBeCloseTo(dimmed.r);
    expect(geometry.colors[lastVertex + 1]).toBeCloseTo(dimmed.g);
    expect(geometry.colors[lastVertex + 2]).toBeCloseTo(dimmed.b);
  });
});

describe('buildRadialBorders', () => {
  it('строит по кваду на каждую границу', () => {
    const segments: Segment[] = [
      { start: 0, end: Math.PI, color: '#fff' },
      { start: Math.PI, end: TWO_PI, color: '#fff' },
    ];
    const geometry = buildRadialBorders(segments, 100, 2);
    expect(geometry.positions).toHaveLength(2 * 2 * 3 * 2);
    // Первая граница идёт по углу 0: x от 0 до радиуса, y = ±толщина/2.
    expect(geometry.positions.slice(0, 12)).toEqual([0, 1, 100, 1, 0, -1, 0, -1, 100, 1, 100, -1]);
  });
});

describe('buildOuterRing', () => {
  it('кольцо лежит между radius ± толщина/2', () => {
    const geometry = buildOuterRing(100, 2);
    for (let i = 0; i < geometry.positions.length; i += 2) {
      const radius = Math.hypot(geometry.positions[i], geometry.positions[i + 1]);
      expect(radius).toBeGreaterThanOrEqual(99 - 1e-6);
      expect(radius).toBeLessThanOrEqual(101 + 1e-6);
    }
  });
});

describe('buildWheelGeometry', () => {
  it('объединяет круг, сегменты, границы и обод', () => {
    const segments: Segment[] = [
      { start: 0, end: Math.PI, color: '#ef4444' },
      { start: Math.PI, end: TWO_PI, color: '#22c55e' },
    ];
    const geometry = buildWheelGeometry(segments, 100, -1);
    expect(geometry.positions.length).toBeGreaterThan(0);
    expect(geometry.colors).toHaveLength((geometry.positions.length / 2) * 4);
    const base = hexToRgba(WHEEL_BASE_COLOR);
    expect(geometry.colors[0]).toBeCloseTo(base.r);
    expect(geometry.colors[1]).toBeCloseTo(base.g);
    expect(geometry.colors[2]).toBeCloseTo(base.b);
  });
});

describe('geometryKey', () => {
  const segments: Segment[] = [
    { start: 0, end: Math.PI, color: '#ef4444' },
    { start: Math.PI, end: TWO_PI, color: '#22c55e' },
  ];

  it('стабилен для одинакового состава', () => {
    expect(geometryKey(segments, 100, -1)).toBe(geometryKey([...segments], 100, -1));
  });

  it('различается при смене цвета, погасшего сектора и радиуса', () => {
    const base = geometryKey(segments, 100, -1);
    expect(geometryKey([{ ...segments[0], color: '#000' }, segments[1]], 100, -1)).not.toBe(base);
    expect(geometryKey(segments, 100, 0)).not.toBe(base);
    expect(geometryKey(segments, 101, -1)).not.toBe(base);
  });
});

describe('labelQuad', () => {
  it('сажает правый край и базовую линию в точку подписи', () => {
    const quad = labelQuad(0, 100, 50, 20, 4, 4);
    expect(quad.positions).toEqual([54, -12, 104, -12, 54, 8, 54, 8, 104, -12, 104, 8]);
    expect(quad.uvs).toEqual([0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 0]);
  });

  it('поворачивает квад под угол сектора', () => {
    const quad = labelQuad(Math.PI / 2, 100, 50, 20, 4, 4);
    expect(quad.positions[0]).toBeCloseTo(12);
    expect(quad.positions[1]).toBeCloseTo(54);
    expect(quad.positions[2]).toBeCloseTo(12);
    expect(quad.positions[3]).toBeCloseTo(104);
    expect(quad.positions[4]).toBeCloseTo(-8);
    expect(quad.positions[5]).toBeCloseTo(54);
  });
});
