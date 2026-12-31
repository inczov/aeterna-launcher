

export type AuthAnimState = 'waiting' | 'success' | 'error'

export function AuthAnimation({
  state,
  size = 132
}: {
  state: AuthAnimState
  size?: number
}): JSX.Element {
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="-60 -60 120 120" fill="none">
        {state === 'waiting' && (
          <circle
            className="auth-ring-spin"
            cx="0"
            cy="0"
            r="42"
            stroke="var(--accent)"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray="72 192"
          />
        )}

        {state === 'success' && (
          <>
            <circle
              className="auth-ring-in"
              cx="0"
              cy="0"
              r="42"
              stroke="var(--success)"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray="72 192"
            />
            <path
              className="auth-check"
              pathLength={100}
              d="M -22 2 L -6 16 L 22 -14"
              stroke="var(--success)"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {state === 'error' && (
          <>
            <circle cx="0" cy="0" r="42" stroke="var(--danger)" strokeWidth="6" opacity="0.9" />
            <path
              className="auth-check"
              pathLength={100}
              d="M -16 -16 L 16 16 M 16 -16 L -16 16"
              stroke="var(--danger)"
              strokeWidth="6"
              strokeLinecap="round"
            />
          </>
        )}
      </svg>
    </div>
  )
}
