export interface WheelColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function hexToRgba(hex: string): WheelColor {
  const value = hex.replace('#', '');
  const full =
    value.length === 3
      ? value
          .split('')
          .map((char) => char + char)
          .join('')
      : value;
  const int = Number.parseInt(full, 16);
  return {
    r: ((int >> 16) & 0xff) / 255,
    g: ((int >> 8) & 0xff) / 255,
    b: (int & 0xff) / 255,
    a: 1,
  };
}

export function rgbaToCss(color: WheelColor): string {
  return `rgba(${Math.round(color.r * 255)}, ${Math.round(color.g * 255)}, ${Math.round(
    color.b * 255,
  )}, ${color.a})`;
}

/** Отступ обода от края канваса. */
export const WHEEL_RADIUS_INSET = 2;

export const wheelRadius = (size: number): number => size / 2 - WHEEL_RADIUS_INSET;

export const WHEEL_BASE_COLOR = '#1e293b';
export const WHEEL_DIMMED_COLOR = '#334155';
export const WHEEL_BORDER_COLOR = '#0f172a';
export const WHEEL_BORDER_WIDTH = 2;
export const WHEEL_LABEL_COLOR = '#ffffff';
export const WHEEL_DIMMED_LABEL_COLOR: WheelColor = {
  r: 226 / 255,
  g: 232 / 255,
  b: 240 / 255,
  a: 0.45,
};

/** Отступ вокруг текста в текстуре подписи (CSS px); запас для mipmap-ов. */
export const WHEEL_LABEL_PADDING = 8;

export const wheelLabelFont = (fontSize: number): string => `600 ${fontSize}px system-ui`;

export const wheelLabelFill = (dimmed: boolean): string =>
  dimmed ? rgbaToCss(WHEEL_DIMMED_LABEL_COLOR) : WHEEL_LABEL_COLOR;
