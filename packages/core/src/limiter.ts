export type Limiter = <T>(task: () => Promise<T>) => Promise<T>;

/** Aynı anda en çok max iş çalıştırır; fazlası sırada bekler. */
export function createLimiter(max: number): Limiter {
  let active = 0;
  const waiting: (() => void)[] = [];

  return async (task) => {
    if (active >= max) await new Promise<void>((resolve) => waiting.push(resolve));
    else active++;
    try {
      return await task();
    } finally {
      // Yer, sıradakine devredilir; sırada kimse yoksa boşalır.
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  };
}
