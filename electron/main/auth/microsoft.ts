

export type AuthErrorCode =
  | 'CLIENT_ID_MISSING'
  | 'CLIENT_ID_INVALID'
  | 'MICROSOFT_ERROR'
  | 'NETWORK'
  | 'SESSION_MISSING'
  | 'NO_LICENSE'
  | 'BANNED'
  | 'UNKNOWN'

export class AuthError extends Error {
  constructor(
    readonly code: AuthErrorCode,
    message: string
  ) {
    super(message)
    this.name = 'AuthError'
  }
}

export function errorCodeOf(err: unknown): AuthErrorCode {
  if (err instanceof AuthError) return err.code
  return 'MICROSOFT_ERROR'
}
