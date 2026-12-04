import type { ReactNode } from 'react'

// Iconos de contorno de 1.75px (sistema de diseño de Bitácora). Heredan el color del texto.
interface Props {
  tamano?: number
  className?: string
}

function Base({ tamano = 18, className, children }: Props & { children: ReactNode }) {
  return (
    <svg
      className={className}
      width={tamano}
      height={tamano}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

export function IconoFlecha(props: Props) {
  return (
    <Base {...props}>
      <path d="M6 9l6 6 6-6" />
    </Base>
  )
}

export function IconoLupa(props: Props) {
  return (
    <Base {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </Base>
  )
}

export function IconoLibro(props: Props) {
  return (
    <Base {...props}>
      <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z" />
      <path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3" />
    </Base>
  )
}
