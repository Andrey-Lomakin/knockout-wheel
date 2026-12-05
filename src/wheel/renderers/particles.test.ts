import { describe, expect, it } from 'vitest';
import {
  createParticleState,
  PARTICLE_MAX,
  PARTICLE_RATE,
  stepParticles,
} from './particles';

const R = 300;
const Z = 0;

/** Детерминированный RNG: всегда одно и то же число. */
const fixed = (value: number) => () => value;

describe('stepParticles', () => {
  it('рождает частицы с частотой, не зависящей от дробного шага', () => {
    const state = createParticleState();
    stepParticles(state, 0.1, R, Z, true, fixed(0.5));
    expect(state.particles).toHaveLength(Math.floor(PARTICLE_RATE * 0.1));
    expect(state.accumulator).toBeCloseTo(0);
  });

  it('не рождает частиц, когда мерцание выключено', () => {
    const state = createParticleState();
    stepParticles(state, 1, R, Z, false, fixed(0.5));
    expect(state.particles).toHaveLength(0);
    expect(state.accumulator).toBe(0);
  });

  it('выпускает частицы наружу от обода', () => {
    const state = createParticleState();
    stepParticles(state, 0.1, R, Z, true, fixed(0.5));
    for (const particle of state.particles) {
      expect(Math.hypot(particle.x, particle.y)).toBeCloseTo(R);
      const radial = (particle.x * particle.vx + particle.y * particle.vy) / R;
      expect(radial).toBeGreaterThan(0);
      expect(particle.z).toBe(Z);
    }
  });

  it('стареет и убирает частицы по истечении жизни', () => {
    const state = createParticleState();
    stepParticles(state, 0.1, R, Z, true, fixed(0.5));
    expect(state.particles.length).toBeGreaterThan(0);
    stepParticles(state, 2, R, Z, false, fixed(0.5));
    expect(state.particles).toHaveLength(0);
  });

  it('ограничивает пул частиц', () => {
    const state = createParticleState();
    stepParticles(state, 10, R, Z, true, fixed(0.5));
    expect(state.particles).toHaveLength(PARTICLE_MAX);
  });
});
