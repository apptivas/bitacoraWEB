import { useEffect, useState, type FormEvent } from 'react'
import { ENLACE_MAXIMO, guardarEnlaceGbd, obtenerEnlaceGbd, validarEnlaceGbd, type EnlaceGbd } from '../api/gbd'
import '../contacto.css'

const FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' })

// Apartado del administrador para descargar la GBD y para cambiar su enlace, el que reciben por correo los usuarios que
// pulsan "Descargar GBD". El administrador llega aquí desde ese mismo botón o desde el menú Administración (él no recibe
// el enlace por correo); el servidor rechaza a quien no es administrador.
export default function GbdAdminPage() {
  const [datos, setDatos] = useState<EnlaceGbd | null>(null)
  const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null)
  const [editando, setEditando] = useState(false)
  const [borrador, setBorrador] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  useEffect(() => {
    let vigente = true
    obtenerEnlaceGbd()
      .then((respuesta) => {
        if (vigente) setDatos(respuesta)
      })
      .catch((err: Error) => {
        if (vigente) setErrorDeCarga(err.message)
      })
    return () => {
      vigente = false
    }
  }, [])

  function empezarAEditar() {
    if (!datos) return
    setBorrador(datos.enlace)
    setError(null)
    setAviso(null)
    setEditando(true)
  }

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setError(null)
    const problema = validarEnlaceGbd(borrador)
    if (problema) {
      setError(problema)
      return
    }
    setGuardando(true)
    try {
      setDatos(await guardarEnlaceGbd(borrador.trim()))
      setEditando(false)
      setAviso('El enlace se guardó. Desde ahora se envía en el correo de "Descargar GBD".')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error inesperado.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <section className="contacto">
      <header className="contacto-encabezado">
        <h2>Enlace de descarga de la GBD</h2>
        <p>
          Los usuarios reciben este enlace por correo al pulsar «Descargar GBD». Como administrador, descargas la GBD aquí
          mismo y puedes cargar un enlace nuevo.
        </p>
      </header>

      {errorDeCarga && <p className="mensaje error" role="alert">{errorDeCarga}</p>}
      {!datos && !errorDeCarga && <p className="vacio-texto">Cargando…</p>}

      {datos && !editando && (
        <article className="contacto-tarjeta" aria-label="Enlace actual de la GBD">
          <dl className="contacto-datos">
            <dt>Enlace</dt>
            <dd>
              <a href={datos.enlace} target="_blank" rel="noopener noreferrer">{datos.enlace}</a>
            </dd>
            <dt>Origen</dt>
            <dd>
              {datos.personalizado && datos.actualizadoEn
                ? `Cambiado el ${FECHA.format(new Date(datos.actualizadoEn))} por ${datos.actualizadoPor}`
                : 'Enlace por defecto del sistema (todavía no se ha cambiado)'}
            </dd>
          </dl>
          <div className="contacto-acciones">
            <a className="boton-principal" href={datos.enlace} target="_blank" rel="noopener noreferrer">
              Descargar GBD
            </a>
            <button type="button" className="boton-contorno" onClick={empezarAEditar}>
              Editar enlace
            </button>
          </div>
        </article>
      )}

      {aviso && !editando && <p className="mensaje aviso" role="status">{aviso}</p>}

      {datos && editando && (
        <form className="contacto-tarjeta contacto-formulario" aria-label="Editar el enlace de la GBD" onSubmit={guardar} noValidate>
          <label>
            Enlace de descarga
            <input
              type="url"
              placeholder="https://drive.google.com/file/d/…"
              value={borrador}
              maxLength={ENLACE_MAXIMO}
              onChange={(e) => setBorrador(e.target.value)}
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
