import {
  DEFAULT_ERROR_MESSAGES,
  ERROR_CODES,
  SERVER_EVENTS,
  type AckResponse,
  type ErrorPayload,
} from '@parti/shared';
import type { Socket } from 'socket.io';
import type { ZodType, ZodTypeDef } from 'zod';
import { AppError } from '../rooms/roomService';
import type { RateLimiter } from './rateLimiter';

export type AckCallback<T> = (response: AckResponse<T>) => void;

function toErrorPayload(error: unknown): ErrorPayload {
  if (error instanceof AppError) {
    return {
      code: error.code,
      message: error.message,
    };
  }
  return {
    code: ERROR_CODES.INTERNAL_ERROR,
    message: DEFAULT_ERROR_MESSAGES.INTERNAL_ERROR,
  };
}

function sendError<T>(socket: Socket, ack: unknown, payload: ErrorPayload): void {
  if (typeof ack === 'function') {
    (ack as AckCallback<T>)({ ok: false, error: payload });
    return;
  }
  socket.emit(SERVER_EVENTS.SERVER_ERROR, payload);
}

export interface ValidatedHandlerHooks {
  onRateLimited?: (eventName: string) => void;
  onUnexpectedError?: (eventName: string, error: unknown) => void;
}

export function registerValidatedHandler<TInput, TResult = undefined>(
  socket: Socket,
  rateLimiter: RateLimiter,
  eventName: string,
  schema: ZodType<TInput, ZodTypeDef, unknown>,
  handler: (input: TInput) => TResult,
  hooks?: ValidatedHandlerHooks,
): void {
  socket.on(eventName, (rawPayload: unknown, maybeAck?: unknown) => {
    const ack = typeof rawPayload === 'function' ? rawPayload : maybeAck;
    const payload = typeof rawPayload === 'function' ? undefined : rawPayload;

    if (!rateLimiter.consume(socket.id)) {
      hooks?.onRateLimited?.(eventName);
      sendError<TResult>(socket, ack, {
        code: ERROR_CODES.RATE_LIMITED,
        message: DEFAULT_ERROR_MESSAGES.RATE_LIMITED,
      });
      return;
    }

    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      sendError<TResult>(socket, ack, {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: parsed.error.issues[0]?.message ?? DEFAULT_ERROR_MESSAGES.VALIDATION_ERROR,
      });
      return;
    }

    try {
      const data = handler(parsed.data);
      if (typeof ack === 'function') {
        (ack as AckCallback<TResult>)({ ok: true, data });
      }
    } catch (error) {
      if (!(error instanceof AppError)) {
        if (hooks?.onUnexpectedError) {
          hooks.onUnexpectedError(eventName, error);
        } else {
          console.error(`[socket:${eventName}] Beklenmeyen hata:`, error);
        }
      }
      sendError<TResult>(socket, ack, toErrorPayload(error));
    }
  });
}
