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

/** Толщина колеса как доля радиуса (WebGL2-вид). */
export const WHEEL_EXTRUSION_RATIO = 0.1;

/** Наклон камеры от вертикали (рад). */
export const WHEEL_TILT = (25 * Math.PI) / 180;

/**
 * Небольшой сдвиг WebGL-колеса вниз, доля размера канваса.
 * Наклон сжимает силуэт по вертикали и прижимает его к верху, поэтому без сдвига
 * колесо выглядит смещённым вверх; 0.02 ≈ 14px при колесе 680px — визуально центрирует
 * и оставляет указатель касающимся верхнего края.
 */
export const WHEEL_VERTICAL_SHIFT = 0.02;

/** Затемнение внешней боковой стенки относительно цвета сегмента. */
export const WHEEL_RIM_SHADE = 0.68;

/** Направленный свет (вид сверху-слева) в координатах камеры. */
export const WHEEL_LIGHT_DIR: readonly [number, number, number] = [-0.35, -0.5, 0.8];

/** Ambient-составляющая освещения. */
export const WHEEL_AMBIENT = 0.75;

/** Интенсивность направленного света (ambient + intensity ≤ 1). */
export const WHEEL_LIGHT_INTENSITY = 0.55;

/** Смещение границ/подписей над верхней гранью, чтобы не z-fight-ить. */
export const WHEEL_TOP_EPSILON = 0.5;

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
