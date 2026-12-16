import { logger } from './logger';

let configuredDsn = '';

export function initServerMonitoring(dsn: string | undefined): void {
  configuredDsn = (dsn ?? '').trim();
  if (configuredDsn.length > 0) {
    logger.info('monitoring_initialized', { provider: 'sentry-compatible', enabled: true });
  }
}

export function isServerMonitoringEnabled(): boolean {
  return configuredDsn.length > 0;
}

export function captureServerException(
  context: string,
  error: unknown,
  meta: Record<string, unknown> = {},
): void {
  const errName = error instanceof Error ? error.name : 'UnknownError';
  const errMessage = error instanceof Error ? error.message : String(error);

  logger.error('captured_exception', {
    context,
    errName,
    errMessage,
    monitoringEnabled: isServerMonitoringEnabled(),
    ...meta,
  });
}
