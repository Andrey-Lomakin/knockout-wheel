import { layoutLabels, type LabelLayout } from "../wheelText";
import {
  hexToRgba,
  WHEEL_AMBIENT,
  WHEEL_DIMMED_LABEL_COLOR,
  WHEEL_EXTRUSION_RATIO,
  WHEEL_LABEL_COLOR,
  WHEEL_LABEL_PADDING,
  WHEEL_LIGHT_DIR,
  WHEEL_LIGHT_INTENSITY,
  WHEEL_TILT,
  WHEEL_TOP_EPSILON,
  wheelLabelFont,
  wheelRadius,
  type WheelColor,
} from "../wheelTheme";
import type { WheelRenderer, WheelScene } from "./types";
import { computeMvp } from "./webgl2Camera";
import { buildExtrudedWheel, geometryKey, labelQuad } from "./webgl2Geometry";
import {
  createParticleState,
  stepParticles,
  type ParticleState,
} from "./particles";
import { TextureCache } from "./textureCache";

const SHAPE_VERTEX_SHADER = `#version 300 es
in vec3 a_position;
in vec3 a_normal;
in vec4 a_color;
uniform mat4 u_mvp;
uniform float u_cos;
uniform float u_sin;
uniform float u_tiltCos;
uniform float u_tiltSin;
uniform vec3 u_lightDir;
uniform float u_ambient;
uniform float u_intensity;
uniform float u_casinoGlow;
uniform vec3 u_casinoColor;
out vec4 v_color;
void main() {
  vec3 n = vec3(
    a_normal.x * u_cos - a_normal.y * u_sin,
    a_normal.x * u_sin + a_normal.y * u_cos,
    a_normal.z
  );
  n = vec3(
    n.x,
    n.y * u_tiltCos - n.z * u_tiltSin,
    n.y * u_tiltSin + n.z * u_tiltCos
  );
  float diffuse = max(dot(normalize(n), normalize(u_lightDir)), 0.0);
  float light = u_ambient + diffuse * u_intensity;
  v_color = vec4(a_color.rgb * light + u_casinoColor * u_casinoGlow, a_color.a);
  gl_Position = u_mvp * vec4(a_position, 1.0);
}`;

const SHAPE_FRAGMENT_SHADER = `#version 300 es
precision mediump float;
in vec4 v_color;
out vec4 outColor;
void main() {
  outColor = v_color;
}`;

const LABEL_VERTEX_SHADER = `#version 300 es
in vec3 a_position;
in vec2 a_uv;
uniform mat4 u_mvp;
out vec2 v_uv;
void main() {
  gl_Position = u_mvp * vec4(a_position, 1.0);
  v_uv = a_uv;
}`;

const LABEL_FRAGMENT_SHADER = `#version 300 es
precision mediump float;
in vec2 v_uv;
uniform sampler2D u_texture;
uniform vec4 u_color;
out vec4 outColor;
void main() {
  vec4 tex = texture(u_texture, v_uv);
  // RGB берём из текстуры: так чёрная обводка остаётся чёрной,
  // а u_color лишь тонирует белую заливку (например, для погасшей подписи).
  outColor = vec4(tex.rgb * u_color.rgb, tex.a * u_color.a);
}`;

const PARTICLE_VERTEX_SHADER = `#version 300 es
in vec3 a_position;
in vec2 a_uv;
in float a_alpha;
uniform mat4 u_mvp;
out vec2 v_uv;
out float v_alpha;
void main() {
  gl_Position = u_mvp * vec4(a_position, 1.0);
  v_uv = a_uv;
  v_alpha = a_alpha;
}`;

const PARTICLE_FRAGMENT_SHADER = `#version 300 es
precision mediump float;
in vec2 v_uv;
in float v_alpha;
uniform vec4 u_color;
out vec4 outColor;
void main() {
  float d = distance(v_uv, vec2(0.5));
  float shape = smoothstep(0.5, 0.05, d);
  if (shape <= 0.001) discard;
  outColor = vec4(u_color.rgb, shape * v_alpha * u_color.a);
}`;

const WHITE: WheelColor = hexToRgba(WHEEL_LABEL_COLOR);
const DIMMED_LABEL: WheelColor = WHEEL_DIMMED_LABEL_COLOR;
/** Тёплый оттенок casino-свечения колеса. */
const CASINO_GLOW_COLOR = hexToRgba("#fde68a");
/** Цвет искр, вылетающих из обода. */
const PARTICLE_COLOR = hexToRgba("#fbbf24");
const MAX_LABEL_TEXTURES = 200;
const MAX_ANISOTROPY = 4;
const MAX_RESTORE_ATTEMPTS = 3;
/** Столько разных подписей без текстуры считаем систематическим сбоем. */
const MAX_TEXTURE_FAILURES = 8;

interface MvpUniform {
  mvp: WebGLUniformLocation;
}

interface ShapeResources extends MvpUniform {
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

interface LabelResources extends MvpUniform {
  program: WebGLProgram;
  buffer: WebGLBuffer;
  position: number;
  uv: number;
  texture: WebGLUniformLocation;
  color: WebGLUniformLocation;
}

interface ParticleResources extends MvpUniform {
  program: WebGLProgram;
  buffer: WebGLBuffer;
  position: number;
  uv: number;
  alpha: number;
  color: WebGLUniformLocation;
}

interface Resources {
  shape: ShapeResources;
  label: LabelResources;
  particles: ParticleResources;
}

interface LabelTexture {
  texture: WebGLTexture;
  /** Ширина в CSS px. */
  width: number;
  /** Высота в CSS px. */
  height: number;
  /** Отступ текстуры в CSS px. */
  padding: number;
}

interface Anisotropy {
  constant: number;
  value: number;
}

interface RendererOptions {
  /** Вызывается один раз, если восстановить потерянный контекст не удалось. */
  onFatalError?: () => void;
}

function must<T>(value: T | null, message: string): T {
  if (value === null) throw new Error(message);
  return value;
}

function attribLocation(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  name: string,
): number {
  const location = gl.getAttribLocation(program, name);
  if (location < 0) throw new Error(`Не найден атрибут ${name}`);
  return location;
}

function uniformLocation(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  name: string,
): WebGLUniformLocation {
  return must(
    gl.getUniformLocation(program, name),
    `Не найден uniform ${name}`,
  );
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader {
  const shader = must(gl.createShader(type), "Не удалось создать шейдер");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(log ?? "Ошибка компиляции шейдера");
  }
  return shader;
}

function createProgram(
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
): WebGLProgram {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = must(gl.createProgram(), "Не удалось создать программу");
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(log ?? "Ошибка линковки программы");
  }
  return program;
}

function detectAnisotropy(gl: WebGL2RenderingContext): Anisotropy | null {
  const ext = gl.getExtension("EXT_texture_filter_anisotropic");
  if (!ext) return null;
  const max = gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number;
  return {
    constant: ext.TEXTURE_MAX_ANISOTROPY_EXT,
    value: Math.min(max, MAX_ANISOTROPY),
  };
}

function createLabelTexture(
  gl: WebGL2RenderingContext,
  text: string,
  fontSize: number,
  dpr: number,
  anisotropy: Anisotropy | null,
): LabelTexture | null {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const font = wheelLabelFont(fontSize * dpr);
  ctx.font = font;
  const metrics = ctx.measureText(text);
  const paddingDevice = WHEEL_LABEL_PADDING * dpr;
  const widthDevice = Math.max(1, Math.ceil(metrics.width + paddingDevice * 2));
  const heightDevice = Math.max(
    1,
    Math.ceil(fontSize * dpr * 1.3 + paddingDevice * 2),
  );

  canvas.width = widthDevice;
  canvas.height = heightDevice;
  // Установка размеров сбрасывает состояние контекста — шрифт задаём заново.
  ctx.font = font;
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  const textX = widthDevice - paddingDevice;
  const textY = heightDevice - paddingDevice;
  // Тонкая чёрная обводка отделяет имя от яркого сектора.
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.lineWidth = Math.max(1, fontSize * dpr * 0.18);
  ctx.strokeStyle = "#000000";
  ctx.strokeText(text, textX, textY);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(text, textX, textY);

  const texture = gl.createTexture();
  if (!texture) return null;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  // Mipmap-ы убирают мерцание и «мыло» при уменьшении и повороте.
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (anisotropy) {
    gl.texParameterf(gl.TEXTURE_2D, anisotropy.constant, anisotropy.value);
  }

  return {
    texture,
    width: widthDevice / dpr,
    height: heightDevice / dpr,
    padding: paddingDevice / dpr,
  };
}

/** WebGL2-рендерер колеса; при отсутствии контекста возвращает `null`. */
export function createWebgl2Renderer(
  canvas: HTMLCanvasElement,
  options: RendererOptions = {},
): WheelRenderer | null {
  const context = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    premultipliedAlpha: false,
  });
  if (!context) return null;
  const gl = context;

  let resources: Resources | null = null;
  let anisotropy: Anisotropy | null = null;
  let disposed = false;
  let contextLost = false;
  let fatal = false;
  let restoreAttempts = 0;
  let lastScene: WheelScene | null = null;

  const textures = new TextureCache<LabelTexture>(MAX_LABEL_TEXTURES, (entry) =>
    gl.deleteTexture(entry.texture),
  );
  const failedTextureKeys = new Set<string>();
  let textureFailureReported = false;
  let textureFailuresFatal = false;

  let geometryCacheKey: string | null = null;
  let geometryVertexCount = 0;

  let particleState: ParticleState = createParticleState();
  let lastParticleMs: number | null = null;
  let particleSize = 0;

  let layoutSize = -1;
  let layoutDimmedIndex = -2;
  let layoutSegments: WheelScene["segments"] | null = null;
  let layoutNames: string[] | null = null;
  let layoutCache: LabelLayout[] = [];

  function initResources(): Resources {
    const shapeProgram = createProgram(
      gl,
      SHAPE_VERTEX_SHADER,
      SHAPE_FRAGMENT_SHADER,
    );
    const labelProgram = createProgram(
      gl,
      LABEL_VERTEX_SHADER,
      LABEL_FRAGMENT_SHADER,
    );
    const particleProgram = createProgram(
      gl,
      PARTICLE_VERTEX_SHADER,
      PARTICLE_FRAGMENT_SHADER,
    );

    const shape: ShapeResources = {
      program: shapeProgram,
      buffer: must(gl.createBuffer(), "Не удалось создать буфер"),
      position: attribLocation(gl, shapeProgram, "a_position"),
      normal: attribLocation(gl, shapeProgram, "a_normal"),
      color: attribLocation(gl, shapeProgram, "a_color"),
      mvp: uniformLocation(gl, shapeProgram, "u_mvp"),
      cos: uniformLocation(gl, shapeProgram, "u_cos"),
      sin: uniformLocation(gl, shapeProgram, "u_sin"),
      tiltCos: uniformLocation(gl, shapeProgram, "u_tiltCos"),
      tiltSin: uniformLocation(gl, shapeProgram, "u_tiltSin"),
      lightDir: uniformLocation(gl, shapeProgram, "u_lightDir"),
      ambient: uniformLocation(gl, shapeProgram, "u_ambient"),
      intensity: uniformLocation(gl, shapeProgram, "u_intensity"),
      casinoGlow: uniformLocation(gl, shapeProgram, "u_casinoGlow"),
      casinoColor: uniformLocation(gl, shapeProgram, "u_casinoColor"),
    };

    // Освещение и наклон постоянны — задаём один раз на программу.
    gl.useProgram(shapeProgram);
    gl.uniform1f(shape.tiltCos, Math.cos(WHEEL_TILT));
    gl.uniform1f(shape.tiltSin, Math.sin(WHEEL_TILT));
    gl.uniform3f(
      shape.lightDir,
      WHEEL_LIGHT_DIR[0],
      WHEEL_LIGHT_DIR[1],
      WHEEL_LIGHT_DIR[2],
    );
    gl.uniform1f(shape.ambient, WHEEL_AMBIENT);
    gl.uniform1f(shape.intensity, WHEEL_LIGHT_INTENSITY);
    gl.uniform3f(
      shape.casinoColor,
      CASINO_GLOW_COLOR.r,
      CASINO_GLOW_COLOR.g,
      CASINO_GLOW_COLOR.b,
    );

    return {
      shape,
      label: {
        program: labelProgram,
        buffer: must(gl.createBuffer(), "Не удалось создать буфер"),
        position: attribLocation(gl, labelProgram, "a_position"),
        uv: attribLocation(gl, labelProgram, "a_uv"),
        mvp: uniformLocation(gl, labelProgram, "u_mvp"),
        texture: uniformLocation(gl, labelProgram, "u_texture"),
        color: uniformLocation(gl, labelProgram, "u_color"),
      },
      particles: {
        program: particleProgram,
        buffer: must(gl.createBuffer(), "Не удалось создать буфер"),
        position: attribLocation(gl, particleProgram, "a_position"),
        uv: attribLocation(gl, particleProgram, "a_uv"),
        alpha: attribLocation(gl, particleProgram, "a_alpha"),
        mvp: uniformLocation(gl, particleProgram, "u_mvp"),
        color: uniformLocation(gl, particleProgram, "u_color"),
      },
    };
  }

  function destroyResources(): void {
    if (resources) {
      gl.deleteProgram(resources.shape.program);
      gl.deleteProgram(resources.label.program);
      gl.deleteProgram(resources.particles.program);
      gl.deleteBuffer(resources.shape.buffer);
      gl.deleteBuffer(resources.label.buffer);
      gl.deleteBuffer(resources.particles.buffer);
      resources = null;
    }
    textures.clear();
    failedTextureKeys.clear();
    textureFailuresFatal = false;
    geometryCacheKey = null;
    geometryVertexCount = 0;
    particleState = createParticleState();
    lastParticleMs = null;
    particleSize = 0;
    layoutCache = [];
    layoutSegments = null;
    layoutNames = null;
  }

  function fail(message: string): void {
    if (fatal || disposed) return;
    fatal = true;
    resources = null;
    if (import.meta.env.DEV) console.warn(`WebGL2: ${message}`);
    options.onFatalError?.();
  }

  function setMvp(uniforms: MvpUniform, scene: WheelScene): void {
    gl.uniformMatrix4fv(
      uniforms.mvp,
      false,
      computeMvp(scene.size, scene.rotation),
    );
  }

  function drawShapes(scene: WheelScene): void {
    if (!resources) return;
    const radius = wheelRadius(scene.size);
    const height = radius * WHEEL_EXTRUSION_RATIO;
    const key = geometryKey(scene.segments, radius, height, scene.dimmedIndex);
    const { shape } = resources;

    gl.useProgram(shape.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, shape.buffer);
    if (key !== geometryCacheKey) {
      const geometry = buildExtrudedWheel(
        scene.segments,
        radius,
        height,
        scene.dimmedIndex,
      );
      const vertexCount = geometry.positions.length / 3;
      // position(3) + normal(3) + color(4) = 10 float на вершину.
      const data = new Float32Array(vertexCount * 10);
      for (let i = 0; i < vertexCount; i++) {
        const offset = i * 10;
        data[offset] = geometry.positions[i * 3];
        data[offset + 1] = geometry.positions[i * 3 + 1];
        data[offset + 2] = geometry.positions[i * 3 + 2];
        data[offset + 3] = geometry.normals[i * 3];
        data[offset + 4] = geometry.normals[i * 3 + 1];
        data[offset + 5] = geometry.normals[i * 3 + 2];
        data[offset + 6] = geometry.colors[i * 4];
        data[offset + 7] = geometry.colors[i * 4 + 1];
        data[offset + 8] = geometry.colors[i * 4 + 2];
        data[offset + 9] = geometry.colors[i * 4 + 3];
      }
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      geometryCacheKey = key;
      geometryVertexCount = vertexCount;
    }

    const stride = 40;
    gl.enableVertexAttribArray(shape.position);
    gl.vertexAttribPointer(shape.position, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(shape.normal);
    gl.vertexAttribPointer(shape.normal, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(shape.color);
    gl.vertexAttribPointer(shape.color, 4, gl.FLOAT, false, stride, 24);
    gl.uniform1f(shape.cos, Math.cos(scene.rotation));
    gl.uniform1f(shape.sin, Math.sin(scene.rotation));
    // Casino: тёплое свечение колеса, плавно пульсирующее от фазы.
    const pulse = scene.casinoGlow
      ? 0.12 + 0.38 * (0.5 + 0.5 * Math.sin(scene.glowPhase ?? 0))
      : 0;
    gl.uniform1f(shape.casinoGlow, pulse);
    setMvp(shape, scene);
    gl.drawArrays(gl.TRIANGLES, 0, geometryVertexCount);
  }

  function getLabelTexture(
    text: string,
    fontSize: number,
    dpr: number,
  ): LabelTexture | null {
    const key = `${text}|${fontSize}|${dpr}|${WHEEL_LABEL_PADDING}`;
    if (failedTextureKeys.has(key)) return null;

    const cached = textures.get(key);
    if (cached) return cached;

    const created = createLabelTexture(gl, text, fontSize, dpr, anisotropy);
    if (!created) {
      failedTextureKeys.add(key);
      if (failedTextureKeys.size >= MAX_TEXTURE_FAILURES)
        textureFailuresFatal = true;
      if (!textureFailureReported) {
        textureFailureReported = true;
        if (import.meta.env.DEV) {
          console.warn("WebGL2: не удалось создать текстуру подписи");
        }
      }
      return null;
    }
    textures.set(key, created);
    return created;
  }

  function getLabels(scene: WheelScene): LabelLayout[] {
    if (
      scene.size === layoutSize &&
      scene.dimmedIndex === layoutDimmedIndex &&
      scene.segments === layoutSegments &&
      scene.names === layoutNames
    ) {
      return layoutCache;
    }
    layoutSize = scene.size;
    layoutDimmedIndex = scene.dimmedIndex;
    layoutSegments = scene.segments;
    layoutNames = scene.names;
    layoutCache = layoutLabels(
      scene.size,
      scene.segments,
      scene.names,
      scene.dimmedIndex,
    );
    return layoutCache;
  }

  function drawLabels(scene: WheelScene, dpr: number): void {
    if (!resources) return;
    const labels = getLabels(scene);
    if (labels.length === 0) return;

    const drawable: { item: LabelLayout; entry: LabelTexture }[] = [];
    for (const item of labels) {
      const entry = getLabelTexture(item.text, item.fontSize, dpr);
      if (entry) drawable.push({ item, entry });
    }
    if (drawable.length === 0) return;
    if (textureFailuresFatal) {
      // Текстуры не создаются систематически — безопаснее уйти на Canvas 2D.
      fail("не удалось создать текстуры подписей");
      return;
    }

    const radius = wheelRadius(scene.size);
    const topZ = radius * WHEEL_EXTRUSION_RATIO + WHEEL_TOP_EPSILON;

    // Все квады подписей — в один буфер и один upload за кадр.
    // position(3) + uv(2) = 5 float на вершину.
    const data = new Float32Array(drawable.length * 6 * 5);
    let offset = 0;
    for (const { item, entry } of drawable) {
      const quad = labelQuad(
        item.angle,
        item.radius,
        entry.width,
        entry.height,
        entry.padding,
        4,
        topZ,
      );
      for (let i = 0; i < 6; i++) {
        data[offset++] = quad.positions[i * 3];
        data[offset++] = quad.positions[i * 3 + 1];
        data[offset++] = quad.positions[i * 3 + 2];
        data[offset++] = quad.uvs[i * 2];
        data[offset++] = quad.uvs[i * 2 + 1];
      }
    }

    const { label } = resources;
    gl.useProgram(label.program);
    setMvp(label, scene);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(label.texture, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, label.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    const stride = 20;
    gl.enableVertexAttribArray(label.position);
    gl.vertexAttribPointer(label.position, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(label.uv);
    gl.vertexAttribPointer(label.uv, 2, gl.FLOAT, false, stride, 12);

    gl.depthMask(false);
    for (let i = 0; i < drawable.length; i++) {
      gl.bindTexture(gl.TEXTURE_2D, drawable[i].entry.texture);
      const color = drawable[i].item.dimmed ? DIMMED_LABEL : WHITE;
      gl.uniform4f(label.color, color.r, color.g, color.b, color.a);
      gl.drawArrays(gl.TRIANGLES, i * 6, 6);
    }
    gl.depthMask(true);
  }

  function updateParticles(scene: WheelScene): void {
    if (!scene.casinoParticles) {
      if (particleState.particles.length > 0)
        particleState = createParticleState();
      lastParticleMs = null;
      return;
    }

    if (scene.size !== particleSize) {
      particleState = createParticleState();
      particleSize = scene.size;
      lastParticleMs = null;
    }

    const now = scene.timeMs ?? performance.now();
    const previous = lastParticleMs;
    lastParticleMs = now;
    if (previous === null) return;

    // Ограничиваем шаг: после сворачивания вкладки не должно быть взрыва частиц.
    const dt = Math.min(Math.max((now - previous) / 1000, 0), 0.05);
    if (dt <= 0) return;

    const radius = wheelRadius(scene.size);
    const z = 0;
    stepParticles(particleState, dt, radius, z, true);
  }

  /** Искры — мягкие квады с аддитивным свечением поверх колеса. */
  function drawParticles(scene: WheelScene): void {
    if (!resources || particleState.particles.length === 0) return;
    const list = particleState.particles;
    const res = resources.particles;
    const stride = 24;
    // position(3) + uv(2) + alpha(1) = 6 float на вершину, 6 вершин на искру.
    const data = new Float32Array(list.length * 6 * 6);
    let offset = 0;
    // TL, TR, BL и BL, TR, BR.
    const corners: readonly [number, number, number, number][] = [
      [-1, -1, 0, 0],
      [1, -1, 1, 0],
      [-1, 1, 0, 1],
      [-1, 1, 0, 1],
      [1, -1, 1, 0],
      [1, 1, 1, 1],
    ];

    for (const particle of list) {
      const fade = 1 - particle.age / particle.life;
      const alpha = fade * fade;
      for (const [ox, oy, u, v] of corners) {
        data[offset++] = particle.x + ox * particle.size;
        data[offset++] = particle.y + oy * particle.size;
        data[offset++] = particle.z;
        data[offset++] = u;
        data[offset++] = v;
        data[offset++] = alpha;
      }
    }

    gl.useProgram(res.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, res.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(res.position);
    gl.vertexAttribPointer(res.position, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(res.uv);
    gl.vertexAttribPointer(res.uv, 2, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(res.alpha);
    gl.vertexAttribPointer(res.alpha, 1, gl.FLOAT, false, stride, 20);
    // Искры не вращаются вместе с колесом — только наклон камеры.
    gl.uniformMatrix4fv(res.mvp, false, computeMvp(scene.size, 0));
    gl.uniform4f(
      res.color,
      PARTICLE_COLOR.r,
      PARTICLE_COLOR.g,
      PARTICLE_COLOR.b,
      PARTICLE_COLOR.a,
    );

    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, list.length * 6);
    gl.depthMask(true);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  function draw(scene: WheelScene): void {
    lastScene = scene;
    if (disposed || contextLost || fatal || !resources) return;
    if (scene.size <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const pixels = Math.round(scene.size * dpr);
    if (canvas.width !== pixels || canvas.height !== pixels) {
      canvas.width = pixels;
      canvas.height = pixels;
    }
    gl.viewport(0, 0, pixels, pixels);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (scene.segments.length === 0) return;

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    updateParticles(scene);
    if (!scene.debugHideWheel) {
      drawShapes(scene);
      drawLabels(scene, dpr);
    }
    drawParticles(scene);
  }

  function handleContextLost(event: Event): void {
    event.preventDefault();
    contextLost = true;
    // Ресурсы контекста уже недействительны — просто забываем ссылки.
    resources = null;
    textures.clear(false);
    failedTextureKeys.clear();
    textureFailuresFatal = false;
    textureFailureReported = false;
    geometryCacheKey = null;
    geometryVertexCount = 0;
    particleState = createParticleState();
    lastParticleMs = null;
    particleSize = 0;
    layoutCache = [];
    layoutSegments = null;
    layoutNames = null;
  }

  function handleContextRestored(): void {
    if (disposed || fatal) return;
    contextLost = false;
    try {
      anisotropy = detectAnisotropy(gl);
      resources = initResources();
      geometryCacheKey = null;
      restoreAttempts = 0;
      if (lastScene) draw(lastScene);
    } catch {
      resources = null;
      restoreAttempts += 1;
      if (restoreAttempts >= MAX_RESTORE_ATTEMPTS) {
        fail("не удалось восстановить контекст");
      }
    }
  }

  try {
    anisotropy = detectAnisotropy(gl);
    resources = initResources();
  } catch {
    return null;
  }

  canvas.addEventListener("webglcontextlost", handleContextLost);
  canvas.addEventListener("webglcontextrestored", handleContextRestored);

  return {
    draw,
    dispose() {
      if (disposed) return;
      disposed = true;
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      canvas.removeEventListener("webglcontextrestored", handleContextRestored);
      if (contextLost) {
        // У потерянного контекста удалять нечего.
        resources = null;
        textures.clear(false);
      } else {
        destroyResources();
      }
      failedTextureKeys.clear();
      lastScene = null;
    },
  };
}
