/**
 * LRU-кэш значений с колбэком вытеснения. Не знает про WebGL: удаление
 * GPU-ресурсов делает переданный `onEvict`.
 */
export class TextureCache<T> {
  private readonly entries = new Map<string, T>();

  constructor(
    private readonly max: number,
    private readonly onEvict?: (value: T) => void,
  ) {}

  get size(): number {
    return this.entries.size;
  }

  /** Возвращает значение и делает его самым свежим в порядке вытеснения. */
  get(key: string): T | undefined {
    const value = this.entries.get(key);
    if (value === undefined) return undefined;
    this.entries.delete(key);
    this.entries.set(key, value);
    return value;
  }

  set(key: string, value: T): void {
    const existing = this.entries.get(key);
    if (existing !== undefined) {
      this.entries.delete(key);
      this.onEvict?.(existing);
    }
    this.entries.set(key, value);

    while (this.entries.size > this.max) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      const oldest = this.entries.get(oldestKey);
      this.entries.delete(oldestKey);
      if (oldest !== undefined) this.onEvict?.(oldest);
    }
  }

  /**
   * Очищает кэш. `evict = false` — для потерянного контекста: удалять уже
   * недействительные ресурсы не нужно.
   */
  clear(evict = true): void {
    if (evict) {
      for (const value of this.entries.values()) this.onEvict?.(value);
    }
    this.entries.clear();
  }
}
