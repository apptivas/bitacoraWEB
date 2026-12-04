import { useId } from 'react'

interface Props {
  // Ancho en píxeles; el alto sigue la proporción del dibujo.
  ancho: number
  // Con el nombre debajo (ingreso) o solo la silueta (barra superior).
  conNombre?: boolean
  className?: string
}

// Silueta de ElecGalápagos S.A.: el sol con el rayo recortado y tres olas, en azul marino. Dibujo propio a partir del
// logotipo, sin el lema. Usa los tokens de color y la fuente Satoshi de la página, por eso va en línea y no como imagen.
export default function Logo({ ancho, conNombre = false, className }: Props) {
  const id = useId()
  const mascara = `${id}-sol`
  const vista = conNombre ? '36 14 340 262' : '36 14 340 214'
  const [, , w, h] = vista.split(' ').map(Number)

  const olas = [
    'M52 172C112 150 196 186 334 162C204 198 112 178 52 172Z',
    'M72 193C152 176 242 206 362 188C252 218 150 199 72 193Z',
    'M104 213C174 201 252 222 340 211C262 234 178 217 104 213Z',
  ]

  return (
    <svg
      className={className}
      width={ancho}
      height={(ancho * h) / w}
      viewBox={vista}
      role="img"
      aria-label="ElecGalápagos S.A."
    >
      <defs>
        {/* El rayo y un hueco alrededor de las olas se recortan del sol para que se lean como siluetas separadas. */}
        <mask id={mascara} maskUnits="userSpaceOnUse" x="0" y="0" width="420" height="260">
          <rect width="420" height="260" fill="#fff" />
          <path d="M184 30L116 110H150L126 172L198 86H162Z" fill="#000" />
          {olas.map((d) => (
            <path key={d} d={d} fill="#000" stroke="#000" strokeWidth="11" strokeLinejoin="round" />
          ))}
        </mask>
      </defs>
      <circle cx="150" cy="100" r="82" fill="var(--navy-600)" mask={`url(#${mascara})`} />
      {olas.map((d) => (
        <path key={d} d={d} fill="var(--navy-600)" />
      ))}
      {conNombre && (
        <text
          x="206"
          y="262"
          textAnchor="middle"
          fill="var(--ink)"
          style={{ font: '700 25px var(--font-sans)', letterSpacing: '0.14em' }}
        >
          ELECGALAPAGOS S.A.
        </text>
      )}
    </svg>
  )
}
