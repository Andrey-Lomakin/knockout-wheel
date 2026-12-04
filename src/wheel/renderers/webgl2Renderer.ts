import { layoutLabels } from '../wheelText';
import {
  hexToRgba,
  WHEEL_DIMMED_LABEL_COLOR,
  WHEEL_LABEL_COLOR,
  wheelLabelFont,
  wheelRadius,
  type WheelColor,
} from '../wheelTheme';
import type { WheelRenderer, WheelScene } from './types';
import { buildWheelGeometry, labelQuad } from './webgl2Geometry';

const SHAPE_VERTEX_SHADER = `#version 300 es
in vec2 a_position;
in vec4 a_color;
uniform float u_cos;
uniform float u_sin;
uniform float u_halfSize;
out vec4 v_color;
void main() {
  vec2 rotated = vec2(
    a_position.x * u_cos - a_position.y * u_sin,
    a_position.x * u_sin + a_position.y * u_cos
  );
  gl_Position = vec4(rotated.x / u_halfSize, -rotated.y / u_halfSize, 0.0, 1.0);
  v_color = a_color;
}`;

const SHAPE_FRAGMENT_SHADER = `#version 300 es
precision mediump float;
in vec4 v_color;
out vec4 outColor;
void main() {
  outColor = v_color;
}`;

const LABEL_VERTEX_SHADER = `#version 300 es
in vec2 a_position;
in vec2 a_uv;
uniform float u_cos;
uniform float u_sin;
uniform float u_halfSize;
out vec2 v_uv;
void main() {
  vec2 rotated = vec2(
    a_position.x * u_cos - a_position.y * u_sin,
    a_position.x * u_sin + a_position.y * u_cos
  );
  gl_Position = vec4(rotated.x / u_halfSize, -rotated.y / u_halfSize, 0.0, 1.0);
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
  outColor = vec4(u_color.rgb, tex.a * u_color.a);
}`;

const WHITE: WheelColor = hexToRgba(WHEEL_LABEL_COLOR);
const DIMMED_LABEL: WheelColor = WHEEL_DIMMED_LABEL_COLOR;
const MAX_LABEL_TEXTURES = 200;

interface RotationUniforms {
  cos: WebGLUniformLocation;
  sin: WebGLUniformLocation;
  halfSize: WebGLUniformLocation;
}

interface ShapeResources extends RotationUniforms {
  program: WebGLProgram;
  buffer: WebGLBuffer;
  position: number;
  color: number;
}

interface LabelResources extends RotationUniforms {
  program: WebGLProgram;
  buffer: WebGLBuffer;
  position: number;
  uv: number;
  texture: WebGLUniformLocation;
  color: WebGLUniformLocation;
}

interface Resources {
  shape: ShapeResources;
  label: LabelResources;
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
  return must(gl.getUniformLocation(program, name), `Не найден uniform ${name}`);
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader {
  const shader = must(gl.createShader(type), 'Не удалось создать шейдер');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(log ?? 'Ошибка компиляции шейдера');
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
  const program = must(gl.createProgram(), 'Не удалось создать программу');
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(log ?? 'Ошибка линковки программы');
  }
  return program;
}

function createLabelTexture(
  gl: WebGL2RenderingContext,
  text: string,
  fontSize: number,
  dpr: number,
): LabelTexture | null {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const font = wheelLabelFont(fontSize * dpr);
  ctx.font = font;
  const metrics = ctx.measureText(text);
  const paddingDevice = 4 * dpr;
  const widthDevice = Math.max(1, Math.ceil(metrics.width + paddingDevice * 2));
  const heightDevice = Math.max(
    1,
    Math.ceil(fontSize * dpr * 1.3 + paddingDevice * 2),
  );

  canvas.width = widthDevice;
  canvas.height = heightDevice;
  // Установка размеров сбрасывает состояние контекста — шрифт задаём заново.
  ctx.font = font;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, widthDevice - paddingDevice, heightDevice - paddingDevice);

  const texture = gl.createTexture();
  if (!texture) return null;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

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
): WheelRenderer | null {
  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    premultipliedAlpha: false,
  });
  if (!context) return null;
  const gl = context;

  let resources: Resources | null = null;
  let disposed = false;
  let contextLost = false;
  let lastScene: WheelScene | null = null;
  const textures = new Map<string, LabelTexture>();
  let textureFontSize: number | null = null;
  let textureDpr: number | null = null;

  function initResources(): Resources {
    const shapeProgram = createProgram(gl, SHAPE_VERTEX_SHADER, SHAPE_FRAGMENT_SHADER);
    const labelProgram = createProgram(gl, LABEL_VERTEX_SHADER, LABEL_FRAGMENT_SHADER);

    return {
      shape: {
        program: shapeProgram,
        buffer: must(gl.createBuffer(), 'Не удалось создать буфер'),
        position: attribLocation(gl, shapeProgram, 'a_position'),
        color: attribLocation(gl, shapeProgram, 'a_color'),
        cos: uniformLocation(gl, shapeProgram, 'u_cos'),
        sin: uniformLocation(gl, shapeProgram, 'u_sin'),
        halfSize: uniformLocation(gl, shapeProgram, 'u_halfSize'),
      },
      label: {
        program: labelProgram,
        buffer: must(gl.createBuffer(), 'Не удалось создать буфер'),
        position: attribLocation(gl, labelProgram, 'a_position'),
        uv: attribLocation(gl, labelProgram, 'a_uv'),
        cos: uniformLocation(gl, labelProgram, 'u_cos'),
        sin: uniformLocation(gl, labelProgram, 'u_sin'),
        halfSize: uniformLocation(gl, labelProgram, 'u_halfSize'),
        texture: uniformLocation(gl, labelProgram, 'u_texture'),
        color: uniformLocation(gl, labelProgram, 'u_color'),
      },
    };
  }

  function deleteTextures(): void {
    for (const entry of textures.values()) gl.deleteTexture(entry.texture);
    textures.clear();
    textureFontSize = null;
    textureDpr = null;
  }

  function destroyResources(): void {
    if (resources) {
      gl.deleteProgram(resources.shape.program);
      gl.deleteProgram(resources.label.program);
      gl.deleteBuffer(resources.shape.buffer);
      gl.deleteBuffer(resources.label.buffer);
      resources = null;
    }
    deleteTextures();
  }

  function setRotationUniforms(
    uniforms: RotationUniforms,
    rotation: number,
    size: number,
  ): void {
    gl.uniform1f(uniforms.cos, Math.cos(rotation));
    gl.uniform1f(uniforms.sin, Math.sin(rotation));
    gl.uniform1f(uniforms.halfSize, size / 2);
  }

  function drawShapes(scene: WheelScene): void {
    if (!resources) return;
    const geometry = buildWheelGeometry(
      scene.segments,
      wheelRadius(scene.size),
      scene.dimmedIndex,
    );
    const vertexCount = geometry.positions.length / 2;
    const data = new Float32Array(vertexCount * 6);
    for (let i = 0; i < vertexCount; i++) {
      data[i * 6] = geometry.positions[i * 2];
      data[i * 6 + 1] = geometry.positions[i * 2 + 1];
      data[i * 6 + 2] = geometry.colors[i * 4];
      data[i * 6 + 3] = geometry.colors[i * 4 + 1];
      data[i * 6 + 4] = geometry.colors[i * 4 + 2];
      data[i * 6 + 5] = geometry.colors[i * 4 + 3];
    }

    const { shape } = resources;
    gl.useProgram(shape.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, shape.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(shape.position);
    gl.vertexAttribPointer(shape.position, 2, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(shape.color);
    gl.vertexAttribPointer(shape.color, 4, gl.FLOAT, false, 24, 8);
    setRotationUniforms(shape, scene.rotation, scene.size);
    gl.drawArrays(gl.TRIANGLES, 0, vertexCount);
  }

  function getLabelTexture(text: string, fontSize: number, dpr: number): LabelTexture | null {
    if (fontSize !== textureFontSize || dpr !== textureDpr) {
      // При ресайзе/смене DPR старые текстуры бесполезны — не копим их.
      deleteTextures();
      textureFontSize = fontSize;
      textureDpr = dpr;
    }

    const key = `${text}|${fontSize}|${dpr}`;
    const cached = textures.get(key);
    if (cached) return cached;
    const created = createLabelTexture(gl, text, fontSize, dpr);
    if (!created) return null;

    textures.set(key, created);
    if (textures.size > MAX_LABEL_TEXTURES) {
      const oldestKey = textures.keys().next().value;
      if (oldestKey !== undefined) {
        const oldest = textures.get(oldestKey);
        if (oldest) gl.deleteTexture(oldest.texture);
        textures.delete(oldestKey);
      }
    }
    return created;
  }

  function drawLabels(scene: WheelScene, dpr: number): void {
    if (!resources) return;
    const labels = layoutLabels(
      scene.size,
      scene.segments,
      scene.names,
      scene.dimmedIndex,
    );
    if (labels.length === 0) return;

    const { label } = resources;
    gl.useProgram(label.program);
    setRotationUniforms(label, scene.rotation, scene.size);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(label.texture, 0);

    for (const item of labels) {
      const entry = getLabelTexture(item.text, item.fontSize, dpr);
      if (!entry) continue;
      const quad = labelQuad(
        item.angle,
        item.radius,
        entry.width,
        entry.height,
        entry.padding,
      );

      const data = new Float32Array(6 * 4);
      for (let i = 0; i < 6; i++) {
        data[i * 4] = quad.positions[i * 2];
        data[i * 4 + 1] = quad.positions[i * 2 + 1];
        data[i * 4 + 2] = quad.uvs[i * 2];
        data[i * 4 + 3] = quad.uvs[i * 2 + 1];
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, label.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(label.position);
      gl.vertexAttribPointer(label.position, 2, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(label.uv);
      gl.vertexAttribPointer(label.uv, 2, gl.FLOAT, false, 16, 8);
      gl.bindTexture(gl.TEXTURE_2D, entry.texture);

      const color = item.dimmed ? DIMMED_LABEL : WHITE;
      gl.uniform4f(label.color, color.r, color.g, color.b, color.a);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }

  function draw(scene: WheelScene): void {
    lastScene = scene;
    if (disposed || contextLost || !resources) return;
    if (scene.size <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const pixels = Math.round(scene.size * dpr);
    if (canvas.width !== pixels || canvas.height !== pixels) {
      canvas.width = pixels;
      canvas.height = pixels;
    }
    gl.viewport(0, 0, pixels, pixels);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (scene.segments.length === 0) return;

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    drawShapes(scene);
    drawLabels(scene, dpr);
  }

  function handleContextLost(event: Event): void {
    event.preventDefault();
    contextLost = true;
    // Ресурсы контекста уже недействительны — просто забываем ссылки.
    resources = null;
    textures.clear();
    textureFontSize = null;
    textureDpr = null;
  }

  function handleContextRestored(): void {
    contextLost = false;
    try {
      resources = initResources();
      if (lastScene) draw(lastScene);
    } catch {
      resources = null;
    }
  }

  try {
    resources = initResources();
  } catch {
    return null;
  }

  canvas.addEventListener('webglcontextlost', handleContextLost);
  canvas.addEventListener('webglcontextrestored', handleContextRestored);

  return {
    draw,
    dispose() {
      if (disposed) return;
      disposed = true;
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      destroyResources();
      lastScene = null;
    },
  };
}
