/**
 * Canonical NakoPay error envelope returned by the API.
 * See https://nakopay.com/docs/errors
 */
export interface NakoPayErrorEnvelope {
  code: string;
  message: string;
  type?: string;
  param?: string;
  doc_url?: string;
  request_id?: string;
}

export class NakoPayError extends Error {
  readonly code: string;
  readonly type: string;
  readonly param?: string;
  readonly requestId?: string;
  readonly httpStatus?: number;
  readonly docUrl?: string;

  constructor(env: NakoPayErrorEnvelope, httpStatus?: number) {
    super(env.message || env.code);
    this.name = "NakoPayError";
    this.code = env.code;
    this.type = env.type || "api_error";
    this.param = env.param;
    this.requestId = env.request_id;
    this.docUrl = env.doc_url;
    this.httpStatus = httpStatus;
  }
}

export class NakoPayConnectionError extends NakoPayError {
  constructor(message: string) {
    super({ code: "connection_error", message, type: "connection_error" });
    this.name = "NakoPayConnectionError";
  }
}

export class NakoPayAuthenticationError extends NakoPayError {
  constructor(env: NakoPayErrorEnvelope) {
    super(env, 401);
    this.name = "NakoPayAuthenticationError";
  }
}

export class NakoPayRateLimitError extends NakoPayError {
  readonly retryAfter?: number;

  constructor(env: NakoPayErrorEnvelope, retryAfter?: number) {
    super(env, 429);
    this.name = "NakoPayRateLimitError";
    this.retryAfter = retryAfter;
  }
}

export class NakoPayIdempotencyError extends NakoPayError {
  constructor(env: NakoPayErrorEnvelope) {
    super(env, 409);
    this.name = "NakoPayIdempotencyError";
  }
}
