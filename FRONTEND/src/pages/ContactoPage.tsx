import { useEffect, useState, type FormEvent } from 'react'
import {
  CORREO_MAXIMO,
  DESCRIPCION_MAXIMA,
  guardarContacto,
  NOMBRE_MAXIMO,
  obtenerContacto,
  TELEFONO_MAXIMO,
  validarDatosContacto,
  type Contacto,
  type DatosContacto,
} from '../api/contacto'
import '../contacto.css'

interface Props {
  // Solo los administradores ven el botón para editar el contacto.
  esAdmin: boolean
}

// Pantalla "Contacto": cómo comunicarse con el administrador del sistema. Los datos se guardan en la base de datos y los
// edita un administrador.
export default function ContactoPage({ esAdmin }: Props) {
  const [contacto, setContacto] = useState<Contacto | null>(null)
  const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null)
  const [editando, setEditando] = useState(false)
  const [borrador, setBorrador] = useState<DatosContacto | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  useEffect(() => {
    let vigente = true
    obtenerContacto()
      .then((datos) => {
        if (vigente) setContacto(datos)
      })
      .catch((err: Error) => {
        if (vigente) setErrorDeCarga(err.message)
      })
    return () => {
      vigente = false
    }
  }, [])

  function empezarAEditar() {
    if (!contacto) return
    setBorrador({ nombre: contacto.nombre, descripcion: contacto.descripcion, correo: contacto.correo, telefono: contacto.telefono })
    setError(null)
    setAviso(null)
    setEditando(true)
  }

  function cambiar(campo: keyof DatosContacto, valor: string) {
    setBorrador((actual) => (actual ? { ...actual, [campo]: valor } : actual))
  }

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!borrador) return
    setError(null)
    const problema = validarDatosContacto(borrador)
    if (problema) {
      setError(problema)
      return
    }
    setGuardando(true)
    try {
      setContacto(await guardarContacto(borrador))
      setEditando(false)
      setBorrador(null)
      setAviso('Los datos de contacto se guardaron.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error inesperado.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <section className="contacto">
      <header className="contacto-encabezado">
        <h2>Contactar al administrador</h2>
        <p>Si tienes problemas con el sistema, comunícate con el responsable.</p>
      </header>

      {errorDeCarga && <p className="mensaje error" role="alert">{errorDeCarga}</p>}
      {!contacto && !errorDeCarga && <p className="vacio-texto">Cargando…</p>}

      {contacto && !editando && (
        <article className="contacto-tarjeta" aria-label="Datos del administrador">
          <div className="contacto-persona">
            <h3>{contacto.nombre}</h3>
            {contacto.descripcion && <p>{contacto.descripcion}</p>}
          </div>

          <dl className="contacto-datos">
            <dt>Correo</dt>
            <dd>
              <a href={`mailto:${contacto.correo}`}>{contacto.correo}</a>
            </dd>
            <dt>Teléfono</dt>
            <dd>
              <a href={`tel:${contacto.telefono.replace(/[^\d+]/g, '')}`}>{contacto.telefono}</a>
            </dd>
          </dl>

          {esAdmin && (
            <div className="contacto-acciones">
              <button type="button" className="boton-contorno" onClick={empezarAEditar}>
                Editar contacto
              </button>
            </div>
          )}
        </article>
      )}

      {aviso && !editando && <p className="mensaje aviso" role="status">{aviso}</p>}

      {editando && borrador && (
        <form className="contacto-tarjeta contacto-formulario" aria-label="Editar los datos de contacto" onSubmit={guardar} noValidate>
          <label>
            Nombre
            <input
              type="text"
              value={borrador.nombre}
              maxLength={NOMBRE_MAXIMO}
              onChange={(e) => cambiar('nombre', e.target.value)}
              required
            />
          </label>

          <label>
            Descripción
            <textarea
              rows={3}
              placeholder="Por ejemplo, su cargo o cuándo atiende"
              value={borrador.descripcion}
              maxLength={DESCRIPCION_MAXIMA}
              onChange={(e) => cambiar('descripcion', e.target.value)}
            />
          </label>

          <label>
            Correo
            <input
              type="email"
              value={borrador.correo}
              maxLength={CORREO_MAXIMO}
              onChange={(e) => cambiar('correo', e.target.value)}
              required
            />
          </label>

          <label>
            Teléfono
            <input
              type="tel"
              placeholder="+593 99 882 1783"
              value={borrador.telefono}
              maxLength={TELEFONO_MAXIMO}
              onChange={(e) => cambiar('telefono', e.target.value)}
              required
            />
          </label>

          {error && <p className="mensaje error" role="alert">{error}</p>}

          <div className="contacto-acciones">
            <button type="submit" className="boton-principal" disabled={guardando}>
              {guardando ? 'Guardando…' : 'Guardar'}
            </button>
            <button
              type="button"
              className="boton-contorno"
              disabled={guardando}
              onClick={() => {
                setEditando(false)
                setBorrador(null)
                setError(null)
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
