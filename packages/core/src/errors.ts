import type { ErrorCode } from './contract.ts';

/** Kullanıcıya gösterilebilecek hata. message Türkçedir ve ne yapılacağını söyler. */
export class PortalError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'PortalError';
    this.code = code;
  }
}
