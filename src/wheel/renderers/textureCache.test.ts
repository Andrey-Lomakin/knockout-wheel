import { describe, expect, it } from 'vitest';
import { TextureCache } from './textureCache';

function createCache(max: number) {
  const evicted: string[] = [];
  const cache = new TextureCache<string>(max, (value) => evicted.push(value));
  return { cache, evicted };
}

describe('TextureCache', () => {
  it('вытесняет самый давно использованный, а не самый старый по вставке', () => {
    const { cache, evicted } = createCache(2);
    cache.set('a', 'a');
    cache.set('b', 'b');
    // «a» снова становится самым свежим.
    expect(cache.get('a')).toBe('a');
    cache.set('c', 'c');

    expect(evicted).toEqual(['b']);
    expect(cache.get('a')).toBe('a');
    expect(cache.get('c')).toBe('c');
    expect(cache.get('b')).toBeUndefined();
  });

  it('повторный get обновляет порядок вытеснения', () => {
    const { cache, evicted } = createCache(2);
    cache.set('a', 'a');
    cache.set('b', 'b');
    cache.get('a');
    cache.set('c', 'c');
    // После вставки «c» порядок: a, c; повторный get снова делает «a» свежим.
    cache.get('a');
    cache.set('d', 'd');

    expect(evicted).toEqual(['b', 'c']);
    expect(cache.get('a')).toBe('a');
    expect(cache.get('d')).toBe('d');
  });

  it('при перезаписи ключа вытесняет старое значение', () => {
    const { cache, evicted } = createCache(4);
    cache.set('a', 'old');
    cache.set('a', 'new');

    expect(evicted).toEqual(['old']);
    expect(cache.get('a')).toBe('new');
    expect(cache.size).toBe(1);
  });

  it('clear без evict не трогает колбэк', () => {
    const { cache, evicted } = createCache(4);
    cache.set('a', 'a');
    cache.clear(false);

    expect(evicted).toEqual([]);
    expect(cache.size).toBe(0);
  });

  it('clear с evict удаляет все значения', () => {
    const { cache, evicted } = createCache(4);
    cache.set('a', 'a');
    cache.set('b', 'b');
    cache.clear();

    expect(evicted).toEqual(['a', 'b']);
    expect(cache.size).toBe(0);
  });
});
