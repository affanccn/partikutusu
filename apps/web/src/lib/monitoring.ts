let clientDsnChecked = false;
let hasClientDsn = false;

export function isClientMonitoringEnabled(): boolean {
  if (!clientDsnChecked) {
    clientDsnChecked = true;
    hasClientDsn = Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN?.trim());
  }
  return hasClientDsn;
}

export function captureClientException(context: string, error: unknown): void {
  if (process.env.NODE_ENV !== 'production' || isClientMonitoringEnabled()) {
    console.error(`[parti-web] ${context}:`, error);
  }
}
