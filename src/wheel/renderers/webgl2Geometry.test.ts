import { describe, expect, it } from 'vitest';
import { TWO_PI, type Segment } from '../wheelModel';
import {
  ARC_STEP,
  buildExtrudedWheel,
  buildFan,
  buildOuterRing,
  buildRadialBorders,
  geometryKey,
  labelQuad,
  pointAt,
} from './webgl2Geometry';
import {
  hexToRgba,
  WHEEL_BORDER_COLOR,
  WHEEL_DIMMED_COLOR,
  WHEEL_RIM_SHADE,
  WHEEL_TOP_EPSILON,
} from '../wheelTheme';

const color = { r: 1, g: 0.5, b: 0, a: 1 };

function vertexCount(positions: number[]): number {
  return positions.length / 3;
}

function expectFinite(values: number[]): void {
  for (const value of values) expect(Number.isFinite(value)).toBe(true);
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
    const geometry = buildFan(0, Math.PI / 2, 100, 5, color, Math.PI / 4);
    expect(vertexCount(geometry.positions)).toBe(2 * 3);

    for (let i = 0; i < 2; i++) {
      const offset = i * 9;
      expect(geometry.positions[offset]).toBe(0);
      expect(geometry.positions[offset + 1]).toBe(0);
      expect(geometry.positions[offset + 2]).toBe(5);
      for (let vertex = 1; vertex < 3; vertex++) {
        const x = geometry.positions[offset + vertex * 3];
        const y = geometry.positions[offset + vertex * 3 + 1];
        const z = geometry.positions[offset + vertex * 3 + 2];
        expect(Math.hypot(x, y)).toBeCloseTo(100);
        expect(z).toBe(5);
      }
    }
  });
});

describe('buildRadialBorders', () => {
  it('строит по кваду на каждую границу на верхней грани', () => {
    const segments: Segment[] = [
      { start: 0, end: Math.PI, color: '#fff' },
      { start: Math.PI, end: TWO_PI, color: '#fff' },
    ];
    const z = 12.5;
    const geometry = buildRadialBorders(segments, 100, z, 2);
    expect(vertexCount(geometry.positions)).toBe(2 * 2 * 3);
    // Первая граница идёт по углу 0: x от 0 до радиуса, y = ±толщина/2.
    const firstQuad = geometry.positions
      .slice(0, 18)
      .map((value) => (Object.is(value, -0) ? 0 : value));
    expect(firstQuad).toEqual([
      0, 1, z, 100, 1, z, 0, -1, z, 0, -1, z, 100, 1, z, 100, -1, z,
    ]);
    for (let i = 2; i < geometry.positions.length; i += 3) {
      expect(geometry.positions[i]).toBe(z);
    }
  });
});

describe('buildOuterRing', () => {
  it('кольцо лежит между radius ± толщина/2 на верхней грани', () => {
    const z = 9;
    const geometry = buildOuterRing(100, z, 2);
    for (let i = 0; i < geometry.positions.length; i += 3) {
      const radius = Math.hypot(geometry.positions[i], geometry.positions[i + 1]);
      expect(radius).toBeGreaterThanOrEqual(99 - 1e-6);
      expect(radius).toBeLessThanOrEqual(101 + 1e-6);
      expect(geometry.positions[i + 2]).toBe(z);
    }
  });
});

describe('buildExtrudedWheel', () => {
  const segments: Segment[] = [
    { start: 0, end: Math.PI, color: '#ef4444' },
    { start: Math.PI, end: TWO_PI, color: '#22c55e' },
  ];
  const radius = 100;
  const height = 3.5;

  it('пустой список сегментов даёт пустую геометрию', () => {
    const geometry = buildExtrudedWheel([], radius, height, -1);
    expect(geometry.positions).toHaveLength(0);
    expect(geometry.normals).toHaveLength(0);
    expect(geometry.colors).toHaveLength(0);
  });

  it('содержит верхнюю грань, стенку и границы на ожидаемых высотах', () => {
    const geometry = buildExtrudedWheel(segments, radius, height, -1);
    const count = vertexCount(geometry.positions);
    expect(count).toBeGreaterThan(0);
    expect(geometry.normals).toHaveLength(count * 3);
    expect(geometry.colors).toHaveLength(count * 4);

    const zs = new Set<number>();
    for (let i = 2; i < geometry.positions.length; i += 3) {
      zs.add(Number(geometry.positions[i].toFixed(6)));
    }
    expect(zs.has(0)).toBe(true);
    expect(zs.has(Number(height.toFixed(6)))).toBe(true);
    expect(zs.has(Number((height + WHEEL_TOP_EPSILON).toFixed(6)))).toBe(true);
  });

  it('нормали единичные, цвета в [0, 1], координат без NaN', () => {
    const geometry = buildExtrudedWheel(segments, radius, height, -1);
    expectFinite(geometry.positions);
    expectFinite(geometry.normals);
    expectFinite(geometry.colors);

    for (let i = 0; i < geometry.normals.length; i += 3) {
      const length = Math.hypot(
        geometry.normals[i],
        geometry.normals[i + 1],
        geometry.normals[i + 2],
      );
      expect(length).toBeCloseTo(1, 6);
    }
    for (const value of geometry.colors) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });

  it('затемняет внешнюю стенку относительно цвета сегмента', () => {
    const geometry = buildExtrudedWheel(segments, radius, height, -1);
    const side = hexToRgba('#ef4444');
    const expected = side.r * WHEEL_RIM_SHADE;
    let found = false;
    for (let i = 0; i < geometry.colors.length; i += 4) {
      if (Math.abs(geometry.colors[i] - expected) < 1e-6) found = true;
    }
    expect(found).toBe(true);
  });

  it('красит погасший сегмент в серый на верхней грани', () => {
    const geometry = buildExtrudedWheel(segments, radius, height, 1);
    const dimmed = hexToRgba(WHEEL_DIMMED_COLOR);
    let found = false;
    for (let i = 0; i < geometry.colors.length; i += 4) {
      if (
        Math.abs(geometry.colors[i] - dimmed.r) < 1e-6 &&
        Math.abs(geometry.colors[i + 1] - dimmed.g) < 1e-6 &&
        Math.abs(geometry.colors[i + 2] - dimmed.b) < 1e-6
      ) {
        found = true;
      }
    }
    expect(found).toBe(true);
  });

  it('количество вершин растёт с тесселяцией стенки', () => {
    const coarse = buildExtrudedWheel(segments, radius, height, -1, Math.PI / 4);
    const fine = buildExtrudedWheel(segments, radius, height, -1, Math.PI / 36);
    expect(vertexCount(fine.positions)).toBeGreaterThan(vertexCount(coarse.positions));
  });

  it('границы лежат на высоте height + epsilon', () => {
    const borders = buildRadialBorders(segments, radius, height + WHEEL_TOP_EPSILON);
    const expected = hexToRgba(WHEEL_BORDER_COLOR);
    expect(borders.colors[0]).toBeCloseTo(expected.r);
  });
});

describe('geometryKey', () => {
  const segments: Segment[] = [
    { start: 0, end: Math.PI, color: '#ef4444' },
    { start: Math.PI, end: TWO_PI, color: '#22c55e' },
  ];

  it('стабилен для одинакового состава', () => {
    expect(geometryKey(segments, 100, 3.5, -1)).toBe(
      geometryKey([...segments], 100, 3.5, -1),
    );
  });

  it('различается при смене цвета, погасшего сектора, радиуса и толщины', () => {
    const base = geometryKey(segments, 100, 3.5, -1);
    expect(
      geometryKey([{ ...segments[0], color: '#000' }, segments[1]], 100, 3.5, -1),
    ).not.toBe(base);
    expect(geometryKey(segments, 100, 3.5, 0)).not.toBe(base);
    expect(geometryKey(segments, 101, 3.5, -1)).not.toBe(base);
    expect(geometryKey(segments, 100, 4, -1)).not.toBe(base);
  });
});

describe('labelQuad', () => {
  it('сажает правый край и базовую линию в точку подписи на заданной высоте', () => {
    const z = 12;
    const quad = labelQuad(0, 100, 50, 20, 4, 4, z);
    expect(quad.positions).toEqual([
      54, -12, z, 104, -12, z, 54, 8, z, 54, 8, z, 104, -12, z, 104, 8, z,
    ]);
    expect(quad.uvs).toEqual([0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 0]);
  });

  it('поворачивает квад под угол сектора', () => {
    const quad = labelQuad(Math.PI / 2, 100, 50, 20, 4, 4, 3);
    expect(quad.positions[0]).toBeCloseTo(12);
    expect(quad.positions[1]).toBeCloseTo(54);
    expect(quad.positions[2]).toBe(3);
    expect(quad.positions[3]).toBeCloseTo(12);
    expect(quad.positions[4]).toBeCloseTo(104);
    expect(quad.positions[5]).toBe(3);
    expect(quad.positions[6]).toBeCloseTo(-8);
    expect(quad.positions[7]).toBeCloseTo(54);
    expect(quad.positions[8]).toBe(3);
  });
});

describe('ARC_STEP', () => {
  it('достаточно мелкий для гладкого обода', () => {
    expect(ARC_STEP).toBeLessThan(Math.PI / 32);
  });
});
