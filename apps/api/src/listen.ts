import { serve } from '@hono/node-server';
import type { Core } from '@myseries/core';
import type { Hono } from 'hono';

/** Uygulamayı yalnız bu bilgisayardan erişilebilecek şekilde açar; pencere kapanınca veritabanını düzgün kapatır. */
export function listen(app: Hono, core: Core, port: number): void {
  const server = serve({ fetch: app.fetch, hostname: '127.0.0.1', port }, () => {
    console.log(`Portal hazır: http://localhost:${port}`);
  });

  const portErrors: Record<string, string> = {
    EADDRINUSE: `${port} portu kullanımda. Portal zaten açık olabilir; değilse .env dosyasında başka bir PORT verin.`,
    EACCES: `${port} portu açılamadı; Windows bu portu ayırmış olabilir. .env dosyasında başka bir PORT verin.`,
  };
  server.on('error', (error: NodeJS.ErrnoException) => {
    console.error(portErrors[error.code ?? ''] ?? error);
    process.exit(1);
  });

  let closing = false;
  const stop = () => {
    if (closing) return;
    closing = true;
    server.close();
    void core.close().finally(() => process.exit(0));
  };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'] as const) process.on(signal, stop);
}
