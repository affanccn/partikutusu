export type LogLevel = 'info' | 'warn' | 'error';

export interface StructuredLogEntry {
  ts: string;
  level: LogLevel;
  event: string;
  [key: string]: unknown;
}

export interface LoggerOptions {
  silent?: boolean;
  sink?: (line: string, level: LogLevel) => void;
}

export interface AppLogger {
  info(event: string, meta?: Record<string, unknown>): void;
  warn(event: string, meta?: Record<string, unknown>): void;
  error(event: string, meta?: Record<string, unknown>): void;
}

export function createLogger(options: LoggerOptions = {}): AppLogger {
  const isTestSilent =
    options.silent ?? (process.env.NODE_ENV === 'test' && process.env.PARTI_LOG_IN_TEST !== 'true');

  const emit = (level: LogLevel, event: string, meta?: Record<string, unknown>) => {
    if (isTestSilent && !options.sink) {
      return;
    }

    const entry: StructuredLogEntry = {
      ts: new Date().toISOString(),
      level,
      event,
      ...(meta ?? {}),
    };
    const line = JSON.stringify(entry);

    if (options.sink) {
      options.sink(line, level);
      return;
    }

    if (level === 'error') {
      console.error(line);
    } else if (level === 'warn') {
      console.warn(line);
    } else {
      console.log(line);
    }
  };

  return {
    info: (event, meta) => emit('info', event, meta),
    warn: (event, meta) => emit('warn', event, meta),
    error: (event, meta) => emit('error', event, meta),
  };
}

export const logger = createLogger();
