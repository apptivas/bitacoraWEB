import { useEffect, useRef, useState } from 'react'
import './menu-principal.css'

export interface OpcionMenu {
  id: string
  etiqueta: string
}

export interface GrupoMenu {
  titulo: string
  opciones: OpcionMenu[]
}

interface Props {
  grupos: GrupoMenu[]
  vistaActiva: string
  onElegir: (id: string) => void
}

// Menú de navegación con grupos desplegables: al pulsar un grupo se muestran sus opciones.
export default function MenuPrincipal({ grupos, vistaActiva, onElegir }: Props) {
  const [abierto, setAbierto] = useState<string | null>(null)
  const contenedor = useRef<HTMLElement>(null)

  // Cierra el desplegable al hacer clic fuera o al pulsar Escape.
  useEffect(() => {
    if (!abierto) return
    function alClicFuera(evento: MouseEvent) {
      if (contenedor.current && !contenedor.current.contains(evento.target as Node)) {
        setAbierto(null)
      }
    }
    function alPulsarTecla(evento: KeyboardEvent) {
      if (evento.key === 'Escape') setAbierto(null)
    }
    document.addEventListener('mousedown', alClicFuera)
    document.addEventListener('keydown', alPulsarTecla)
    return () => {
      document.removeEventListener('mousedown', alClicFuera)
      document.removeEventListener('keydown', alPulsarTecla)
    }
  }, [abierto])

  function elegir(id: string) {
    onElegir(id)
    setAbierto(null)
  }

  return (
    <nav className="menu-desplegable" aria-label="Secciones" ref={contenedor}>
      {grupos.map((grupo) => {
        const estaAbierto = abierto === grupo.titulo
        const tieneVistaActiva = grupo.opciones.some((o) => o.id === vistaActiva)
        return (
          <div key={grupo.titulo} className="menu-grupo">
            <button
              type="button"
              className={`menu-titulo ${tieneVistaActiva ? 'activo' : ''}`}
              aria-haspopup="menu"
              aria-expanded={estaAbierto}
              onClick={() => setAbierto(estaAbierto ? null : grupo.titulo)}
            >
              {grupo.titulo}
              <span aria-hidden="true"> ▾</span>
            </button>

            {estaAbierto && (
              <ul className="menu-desplegado" role="menu">
                {grupo.opciones.map((opcion) => (
                  <li key={opcion.id} role="none">
                    <button
                      type="button"
                      role="menuitem"
                      className={opcion.id === vistaActiva ? 'opcion activa' : 'opcion'}
                      aria-current={opcion.id === vistaActiva ? 'page' : undefined}
                      onClick={() => elegir(opcion.id)}
                    >
                      {opcion.etiqueta}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      })}
    </nav>
  )
}
