export interface MvpUniform {
  mvp: WebGLUniformLocation;
}

export interface ShapeResources extends MvpUniform {
  program: WebGLProgram;
  buffer: WebGLBuffer;
  position: number;
  normal: number;
  color: number;
  cos: WebGLUniformLocation;
  sin: WebGLUniformLocation;
  tiltCos: WebGLUniformLocation;
  tiltSin: WebGLUniformLocation;
  lightDir: WebGLUniformLocation;
  ambient: WebGLUniformLocation;
  intensity: WebGLUniformLocation;
  casinoGlow: WebGLUniformLocation;
  casinoColor: WebGLUniformLocation;
}

export interface LabelResources extends MvpUniform {
  program: WebGLProgram;
  buffer: WebGLBuffer;
  position: number;
  uv: number;
  texture: WebGLUniformLocation;
  color: WebGLUniformLocation;
}

export interface ParticleResources extends MvpUniform {
  program: WebGLProgram;
  buffer: WebGLBuffer;
  position: number;
  uv: number;
  alpha: number;
  color: WebGLUniformLocation;
}

export interface Resources {
  shape: ShapeResources;
  label: LabelResources;
  particles: ParticleResources;
}

export interface LabelTexture {
  texture: WebGLTexture;
  /** Ширина в CSS px. */
  width: number;
  /** Высота в CSS px. */
  height: number;
  /** Отступ текстуры в CSS px. */
  padding: number;
}

export interface Anisotropy {
  constant: number;
  value: number;
}

export interface RendererOptions {
  /** Вызывается один раз, если восстановить потерянный контекст не удалось. */
  onFatalError?: () => void;
}
