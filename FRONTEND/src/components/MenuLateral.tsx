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
  // Botón "Descargar GBD": pide que se envíe el enlace de descarga al correo de la cuenta.
  onDescargarGbd: () => void
  enviandoGbd: boolean
  // Resultado del último pedido, que se muestra debajo del botón.
  avisoGbd: { tipo: 'exito' | 'error'; texto: string } | null
}

// Barra lateral a la derecha: el mapa principal, los grupos de Consultas, Solicitudes y Administración, Contacto y el
// botón para recibir por correo el enlace de la GBD.
export default function MenuLateral({ grupos, vistaActiva, onElegir, onDescargarGbd, enviandoGbd, avisoGbd }: Props) {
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
              <svg className={`menu-lateral-flecha ${estaAbierto ? 'abierta' : ''}`} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 9l6 6 6-6" />
              </svg>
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

      <button type="button" className="menu-lateral-item" disabled={enviandoGbd} onClick={onDescargarGbd}>
        {enviandoGbd ? 'Enviando…' : 'Descargar GBD'}
      </button>
      {avisoGbd && (
        <p className={`menu-lateral-aviso ${avisoGbd.tipo}`} role={avisoGbd.tipo === 'error' ? 'alert' : 'status'}>
          {avisoGbd.texto}
        </p>
      )}
    </nav>
  )
}
