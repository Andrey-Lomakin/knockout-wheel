import { TWO_PI } from '../wheelModel';

/** Одна искра в локальных координатах колеса (px, z — высота над верхней гранью). */
export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
}

export interface ParticleState {
  particles: Particle[];
  /** Накопитель дробных частиц, чтобы частота не зависела от FPS. */
  accumulator: number;
}

export const PARTICLE_MAX = 220;
/** Сколько искр рождается в секунду, пока колесо мерцает. */
export const PARTICLE_RATE = 130;
export const PARTICLE_LIFE_MIN = 1;
export const PARTICLE_LIFE_MAX = 2;
export const PARTICLE_GRAVITY = 180;
/** Экспоненциальное затухание скорости (1/с). */
export const PARTICLE_DRAG = 1.6;
export const PARTICLE_SPEED_MIN = 90;
export const PARTICLE_SPEED_MAX = 230;
export const PARTICLE_LIFT_MIN = 40;
export const PARTICLE_LIFT_MAX = 140;
export const PARTICLE_SIZE_MIN = 4;
export const PARTICLE_SIZE_MAX = 8;

export function createParticleState(): ParticleState {
  return { particles: [], accumulator: 0 };
}

function spawnParticle(
  state: ParticleState,
  radius: number,
  z: number,
  rng: () => number,
): void {
  const angle = rng() * TWO_PI;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const speed = PARTICLE_SPEED_MIN + rng() * (PARTICLE_SPEED_MAX - PARTICLE_SPEED_MIN);
  // Небольшая касательная составляющая, чтобы поток не был идеально радиальным.
  const tangential = (rng() - 0.5) * 80;

  state.particles.push({
    x: cos * radius,
    y: sin * radius,
    z,
    vx: cos * speed - sin * tangential,
    vy: sin * speed + cos * tangential,
    vz: PARTICLE_LIFT_MIN + rng() * (PARTICLE_LIFT_MAX - PARTICLE_LIFT_MIN),
    age: 0,
    life: PARTICLE_LIFE_MIN + rng() * (PARTICLE_LIFE_MAX - PARTICLE_LIFE_MIN),
    size: PARTICLE_SIZE_MIN + rng() * (PARTICLE_SIZE_MAX - PARTICLE_SIZE_MIN),
  });
}

/**
 * Шаг симуляции: двигает живые искры и (пока `glowing`) рождает новые на ободе.
 * Мутирует `state` — рендереру нужен стабильный пул между кадрами.
 */
export function stepParticles(
  state: ParticleState,
  dt: number,
  radius: number,
  z: number,
  glowing: boolean,
  rng: () => number = Math.random,
): void {
  if (dt > 0) {
    const drag = Math.exp(-PARTICLE_DRAG * dt);
    for (const particle of state.particles) {
      particle.age += dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.z += particle.vz * dt;
      particle.vx *= drag;
      particle.vy *= drag;
      particle.vz -= PARTICLE_GRAVITY * dt;
    }
    state.particles = state.particles.filter((particle) => particle.age < particle.life);
  }

  if (!glowing) {
    state.accumulator = 0;
    return;
  }

  state.accumulator += PARTICLE_RATE * dt;
  while (state.accumulator >= 1) {
    state.accumulator -= 1;
    if (state.particles.length >= PARTICLE_MAX) {
      state.accumulator = 0;
      break;
    }
    spawnParticle(state, radius, z, rng);
  }
}
