export const SHAPE_VERTEX_SHADER = `#version 300 es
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

export const SHAPE_FRAGMENT_SHADER = `#version 300 es
precision mediump float;
in vec4 v_color;
out vec4 outColor;
void main() {
  outColor = v_color;
}`;

export const LABEL_VERTEX_SHADER = `#version 300 es
in vec3 a_position;
in vec2 a_uv;
uniform mat4 u_mvp;
out vec2 v_uv;
void main() {
  gl_Position = u_mvp * vec4(a_position, 1.0);
  v_uv = a_uv;
}`;

export const LABEL_FRAGMENT_SHADER = `#version 300 es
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

export const PARTICLE_VERTEX_SHADER = `#version 300 es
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

export const PARTICLE_FRAGMENT_SHADER = `#version 300 es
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
