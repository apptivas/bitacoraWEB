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

export function IconoPanel(props: Props) {
  return (
    <Base {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <path d="M15 4v16" />
    </Base>
  )
}

export function IconoConsultas(props: Props) {
  return (
    <Base {...props}>
      <rect x="5.5" y="4.5" width="13" height="16" rx="2" />
      <path d="M9 4.5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v.5" />
      <path d="M9 10h6M9 13.5h6M9 17h3.5" />
    </Base>
  )
}

export function IconoSolicitud(props: Props) {
  return (
    <Base {...props}>
      <path d="M14 3H7.5A1.5 1.5 0 0 0 6 4.5v15A1.5 1.5 0 0 0 7.5 21h9a1.5 1.5 0 0 0 1.5-1.5V7z" />
      <path d="M14 3v4h4" />
      <path d="M12 11v6M9 14h6" />
    </Base>
  )
}

export function IconoAdministracion(props: Props) {
  return (
    <Base {...props}>
      <path d="M12 3l7 3v5.5c0 4.4-3 7.8-7 9.5-4-1.7-7-5.1-7-9.5V6z" />
      <path d="M9 12l2.2 2.2L15.5 10" />
    </Base>
  )
}

export function IconoContacto(props: Props) {
  return (
    <Base {...props}>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M3.5 7.5l8.5 6 8.5-6" />
    </Base>
  )
}

export function IconoDescarga(props: Props) {
  return (
    <Base {...props}>
      <path d="M12 4v10.5M8 11l4 4 4-4" />
      <path d="M5 19.5h14" />
    </Base>
  )
}

export function IconoVolver(props: Props) {
  return (
    <Base {...props}>
      <path d="M19 12H5.5M11 6l-6 6 6 6" />
    </Base>
  )
}

export function IconoCerrar(props: Props) {
  return (
    <Base {...props}>
      <path d="M6 6l12 12M18 6L6 18" />
    </Base>
  )
}

export function IconoMarcador(props: Props) {
  return (
    <Base {...props}>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.4" />
    </Base>
  )
}
