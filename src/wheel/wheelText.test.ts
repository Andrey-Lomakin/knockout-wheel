import { describe, expect, it } from 'vitest';
import { layoutLabels, truncate, wheelFontSize } from './wheelText';
import { TWO_PI, type Segment } from './wheelModel';

const segment = (start: number, end: number): Segment => ({ start, end, color: '#fff' });

describe('truncate', () => {
  it('короткий текст не меняет', () => {
    expect(truncate('Аня', 14)).toBe('Аня');
  });

  it('длинный текст обрезает с многоточием', () => {
    expect(truncate('Очень длинное имя', 5)).toBe('Очен…');
  });
});

describe('wheelFontSize', () => {
  it('масштабируется от размера колеса', () => {
    expect(wheelFontSize(1000)).toBe(35);
  });

  it('не опускается ниже 14px', () => {
    expect(wheelFontSize(100)).toBe(14);
    expect(wheelFontSize(0)).toBe(14);
  });
});

describe('layoutLabels', () => {
  it('пустой размер или состав даёт пустую раскладку', () => {
    expect(layoutLabels(0, [segment(0, TWO_PI)], ['Аня'])).toEqual([]);
    expect(layoutLabels(400, [], [])).toEqual([]);
  });

  it('ставит подпись на средний угол сектора', () => {
    const segments = [segment(0, Math.PI), segment(Math.PI, TWO_PI)];
    const labels = layoutLabels(400, segments, ['Аня', 'Боря']);

    expect(labels).toHaveLength(2);
    expect(labels[0]).toMatchObject({
      text: 'Аня',
      angle: Math.PI / 2,
      fontSize: 14,
      dimmed: false,
    });
    expect(labels[1].angle).toBeCloseTo((3 * Math.PI) / 2);
    // Радиус текста = радиус колеса минус 12.
    expect(labels[0].radius).toBe(400 / 2 - 2 - 12);
  });

  it('обрезает длинные имена и помечает погасший сектор', () => {
    const labels = layoutLabels(400, [segment(0, Math.PI), segment(Math.PI, TWO_PI)], [
      'Очень длинное имя',
      'Боря',
    ], 1);

    expect(labels[0].text).toBe('Очень длинное…');
    expect(labels[0].dimmed).toBe(false);
    expect(labels[1].dimmed).toBe(true);
  });

  it('пропускает слишком узкий сектор', () => {
    expect(layoutLabels(400, [segment(0, 0.01)], ['Аня'])).toEqual([]);
  });
});
