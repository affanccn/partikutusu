import { logger } from './logger';
import { captureServerException, initServerMonitoring } from './monitoring';
import { createAppServer, type AppServer } from './server';

initServerMonitoring(process.env.SENTRY_DSN);

process.on('uncaughtException', (error) => {
  captureServerException('process.uncaughtException', error);
});

process.on('unhandledRejection', (reason) => {
  captureServerException('process.unhandledRejection', reason);
});

let app: AppServer;
try {
  app = createAppServer();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  logger.error('server_config_invalid', { message });
  console.error(`[parti-server] Yapılandırma hatası: ${message}`);
  process.exit(1);
}

app.start().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  logger.error('server_start_failed', { message });
  console.error('[parti-server] Sunucu başlatılamadı:', error);
  process.exit(1);
});

let isShuttingDown = false;
const shutdown = (signal: string) => {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  logger.info('server_shutdown_requested', { signal });

  const forceTimer = setTimeout(() => {
    logger.warn('server_shutdown_forced_timeout');
    process.exit(1);
  }, 10_000);
  forceTimer.unref();

  void app
    .close({ notifyClients: true, timeoutMs: 8_000 })
    .then(() => {
      clearTimeout(forceTimer);
      process.exit(0);
    })
    .catch((error) => {
      logger.error('server_shutdown_error', {
        message: error instanceof Error ? error.message : String(error),
      });
      clearTimeout(forceTimer);
      process.exit(1);
    });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
