import { useState, type ReactNode } from 'react'
import { IconoAdministracion, IconoConsultas, IconoContacto, IconoDescarga, IconoFlecha, IconoPanel, IconoSolicitud } from './Iconos'
import '../lobby.css'

export interface OpcionLateral {
  id: string
  etiqueta: string
}

export type IconoGrupo = 'consultas' | 'solicitudes' | 'administracion'

export interface GrupoLateral {
  titulo: string
  icono: IconoGrupo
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

const ICONOS_GRUPO: Record<IconoGrupo, ReactNode> = {
  consultas: <IconoConsultas />,
  solicitudes: <IconoSolicitud />,
  administracion: <IconoAdministracion />,
}

const CLAVE_ESTADO = 'bitacora.menuLateral'

function leerContraido(): boolean {
  try {
    return localStorage.getItem(CLAVE_ESTADO) === 'contraido'
  } catch {
    return false
  }
}

// Barra lateral a la derecha, con un botón para contraerla a una columna de iconos o desplegarla. Tiene los grupos de
// Consultas, Solicitudes y Administración, Contacto y el botón para recibir por correo el enlace de la GBD. Al mapa se
// vuelve con el logotipo de la barra superior.
export default function MenuLateral({ grupos, vistaActiva, onElegir, onDescargarGbd, enviandoGbd, avisoGbd }: Props) {
  const [abierto, setAbierto] = useState<string | null>(null)
  const [contraido, setContraido] = useState(leerContraido)

  function cambiarContraido(valor: boolean) {
    setContraido(valor)
    if (valor) setAbierto(null)
    try {
      localStorage.setItem(CLAVE_ESTADO, valor ? 'contraido' : 'abierto')
    } catch {
      // Sin almacenamiento local, el estado solo dura mientras la página está abierta.
    }
  }

  // Con la barra contraída solo se ven los iconos: el nombre pasa a ser el nombre accesible y la ayuda emergente.
  function nombre(etiqueta: string) {
    return contraido ? { 'aria-label': etiqueta, title: etiqueta } : {}
  }

  const textoGbd = enviandoGbd ? 'Enviando…' : 'Descargar GBD'

  return (
    <nav id="menu-lateral" className={`menu-lateral ${contraido ? 'contraido' : ''}`} aria-label="Secciones">
      <div className="menu-lateral-cabecera">
        <button
          type="button"
          className="menu-lateral-conmutar"
          aria-expanded={!contraido}
          aria-controls="menu-lateral"
          aria-label={contraido ? 'Desplegar menú' : 'Contraer menú'}
          title={contraido ? 'Desplegar menú' : 'Contraer menú'}
          onClick={() => cambiarContraido(!contraido)}
        >
          <IconoPanel />
        </button>
        <span className="menu-lateral-nombre">Sistema de Etiquetado</span>
      </div>

      {grupos.map((grupo) => {
        const estaAbierto = abierto === grupo.titulo && !contraido
        return (
          <div key={grupo.titulo} className="menu-lateral-grupo">
            <button
              type="button"
              className="menu-lateral-titulo"
              aria-expanded={estaAbierto}
              {...nombre(grupo.titulo)}
              onClick={() => {
                if (contraido) {
                  // Desde la columna de iconos, un grupo se abre desplegando primero la barra.
                  cambiarContraido(false)
                  setAbierto(grupo.titulo)
                } else {
                  setAbierto(estaAbierto ? null : grupo.titulo)
                }
              }}
            >
              <span className="menu-lateral-icono">{ICONOS_GRUPO[grupo.icono]}</span>
              <span className="menu-lateral-texto">{grupo.titulo}</span>
              <IconoFlecha tamano={16} className={`menu-lateral-flecha ${estaAbierto ? 'abierta' : ''}`} />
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
        {...nombre('Contacto')}
        onClick={() => {
          setAbierto(null)
          onElegir('contacto')
        }}
      >
        <span className="menu-lateral-icono">
          <IconoContacto />
        </span>
        <span className="menu-lateral-texto">Contacto</span>
      </button>

      <button
        type="button"
        className="menu-lateral-item"
        disabled={enviandoGbd}
        {...nombre(textoGbd)}
        onClick={onDescargarGbd}
      >
        <span className="menu-lateral-icono">
          <IconoDescarga />
        </span>
        <span className="menu-lateral-texto">{textoGbd}</span>
      </button>
      {avisoGbd && (
        <p className={`menu-lateral-aviso ${avisoGbd.tipo}`} role={avisoGbd.tipo === 'error' ? 'alert' : 'status'}>
          {avisoGbd.texto}
        </p>
      )}
    </nav>
  )
}
