interface Props {
  className?: string

  size?: number
}

export function MicrosoftIcon({ className, size = 16 }: Props): JSX.Element {
  return (
    <svg
      viewBox="0 0 23 23"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path fill="#F25022" d="M1 1h10v10H1z" />
      <path fill="#7FBA00" d="M12 1h10v10H12z" />
      <path fill="#00A4EF" d="M1 12h10v10H1z" />
      <path fill="#FFB900" d="M12 12h10v10H12z" />
    </svg>
  )
}
