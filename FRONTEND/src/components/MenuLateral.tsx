import { useState } from 'react'
import '../lobby.css'

export interface OpcionLateral {
  id: string
  etiqueta: string
}

export interface GrupoLateral {
  titulo: string
  opciones: OpcionLateral[]
}

interface Props {
  grupos: GrupoLateral[]
  vistaActiva: string
  onElegir: (id: string) => void
}

// Barra lateral a la derecha: el mapa principal, los grupos de Consultas, Solicitudes y Administración, y Contacto.
export default function MenuLateral({ grupos, vistaActiva, onElegir }: Props) {
  const [abierto, setAbierto] = useState<string | null>(null)

  return (
    <nav className="menu-lateral" aria-label="Secciones">
      <button
        type="button"
        className={`menu-lateral-item ${vistaActiva === 'mapa' ? 'activo' : ''}`}
        onClick={() => {
          setAbierto(null)
          onElegir('mapa')
        }}
      >
        Mapa Principal
      </button>

      {grupos.map((grupo) => {
        const estaAbierto = abierto === grupo.titulo
        return (
          <div key={grupo.titulo} className="menu-lateral-grupo">
            <button
              type="button"
              className="menu-lateral-titulo"
              aria-expanded={estaAbierto}
              onClick={() => setAbierto(estaAbierto ? null : grupo.titulo)}
            >
              {grupo.titulo}
              <span aria-hidden="true">{estaAbierto ? '▴' : '▾'}</span>
            </button>
            {estaAbierto &&
              grupo.opciones.map((opcion) => (
                <button
                  key={opcion.id}
                  type="button"
                  className={`menu-lateral-opcion ${vistaActiva === opcion.id ? 'activo' : ''}`}
                  onClick={() => {
                    setAbierto(null)
                    onElegir(opcion.id)
                  }}
                >
                  {opcion.etiqueta}
                </button>
              ))}
          </div>
        )
      })}

      <button
        type="button"
        className={`menu-lateral-item ${vistaActiva === 'contacto' ? 'activo' : ''}`}
        onClick={() => {
          setAbierto(null)
          onElegir('contacto')
        }}
      >
        Contacto
      </button>
    </nav>
  )
}
