import { useEffect, useState, type FormEvent } from 'react'
import {
  DESTINOS_SOLICITUD,
  ISLAS,
  TIPOS_SOLICITUD,
  crearSolicitud,
  listarSolicitudes,
  listarSolicitudesDelSistema,
  type DestinoSolicitud,
  type NuevaSolicitud,
  type Solicitud,
  type TipoSolicitud,
} from '../api/solicitudes'
import { descargarManualEtiquetado } from '../api/manuales'
import '../solicitudes.css'

const ETIQUETAS_TIPO: Record<TipoSolicitud, string> = {
  poste: 'Poste',
  transformador: 'Transformador',
  gabinete: 'Gabinete',
  pozo: 'Pozo',
}

const ETIQUETAS_DESTINO: Record<DestinoSolicitud, string> = {
  stock: 'Stock de bodega',
  proyecto: 'Proyecto de red',
  cliente: 'Cliente (diseño privado)',
}

const CANTIDAD_MAXIMA = 1000
const FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' })

const FORMULARIO_VACIO: NuevaSolicitud = {
  tipoElemento: 'poste',
  nombre: '',
  isla: 'Santa Cruz',
  cantidad: 1,
  destino: 'stock',
  proyecto: '',
  ubicacion: '',
  observaciones: '',
}

// Formato de las tablas del historial: código, cantidad, fecha, nombre, isla, destino y ubicación.
function TablaSolicitudes({ solicitudes }: { solicitudes: Solicitud[] }) {
  return (
    <table>
      <thead>
        <tr>
          <th>Código</th>
          <th className="numero">Cantidad</th>
          <th>Fecha de la solicitud</th>
          <th>Nombre</th>
          <th>Isla</th>
          <th>Destino</th>
          <th>Ubicación geográfica</th>
        </tr>
      </thead>
      <tbody>
        {solicitudes.map((s) => (
          <tr key={s.id}>
            <td>{s.codigo ?? <span className="sub">Pendiente</span>}</td>
            <td className="numero">{s.cantidad}</td>
            <td>{FECHA.format(new Date(s.creadoEn))}</td>
            <td>{s.nombre || '—'}</td>
            <td>{s.isla || '—'}</td>
            <td>{s.proyecto}</td>
            <td>{s.ubicacion}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

interface Props {
  vista: 'solicitar' | 'historial'
}

export default function SolicitudesPage({ vista }: Props) {
  const [formulario, setFormulario] = useState<NuevaSolicitud>(FORMULARIO_VACIO)
  const [enviando, setEnviando] = useState(false)
  const [mensaje, setMensaje] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null)
  const [solicitudes, setSolicitudes] = useState<Solicitud[] | null>(null)
  const [errorLista, setErrorLista] = useState<string | null>(null)
  const [descargando, setDescargando] = useState(false)
  const [recargar, setRecargar] = useState(0)
  const [delSistema, setDelSistema] = useState<Solicitud[] | null>(null)
  const [errorDelSistema, setErrorDelSistema] = useState<string | null>(null)

  // Historial completo del sistema: solo se carga en la vista de historial.
  useEffect(() => {
    if (vista !== 'historial') return
    let vigente = true
    listarSolicitudesDelSistema()
      .then((datos) => {
        if (!vigente) return
        setDelSistema(datos)
        setErrorDelSistema(null)
      })
      .catch((err: Error) => {
        if (vigente) setErrorDelSistema(err.message)
      })
    return () => {
      vigente = false
    }
  }, [vista, recargar])

  useEffect(() => {
    let vigente = true
    listarSolicitudes()
      .then((datos) => {
        if (!vigente) return
        setSolicitudes(datos)
        setErrorLista(null)
      })
      .catch((err: Error) => {
        if (vigente) setErrorLista(err.message)
      })
    return () => {
      vigente = false
    }
  }, [recargar])

  function actualizar<K extends keyof NuevaSolicitud>(campo: K, valor: NuevaSolicitud[K]) {
    setFormulario((actual) => ({ ...actual, [campo]: valor }))
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setMensaje(null)

    if (!formulario.nombre.trim()) {
      setMensaje({ tipo: 'error', texto: 'Indica el nombre del elemento.' })
      return
    }
    if (!formulario.proyecto.trim() || !formulario.ubicacion.trim()) {
      setMensaje({ tipo: 'error', texto: 'Indica para qué se va a usar y la ubicación geográfica.' })
      return
    }
    if (!Number.isInteger(formulario.cantidad) || formulario.cantidad < 1 || formulario.cantidad > CANTIDAD_MAXIMA) {
      setMensaje({ tipo: 'error', texto: `La cantidad debe ser un número entero entre 1 y ${CANTIDAD_MAXIMA}.` })
      return
    }

    setEnviando(true)
    try {
      await crearSolicitud(formulario)
      setFormulario(FORMULARIO_VACIO)
      setMensaje({ tipo: 'exito', texto: 'Solicitud enviada. Quedó pendiente de atención por Geomática.' })
      setRecargar((n) => n + 1)
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err instanceof Error ? err.message : 'Error inesperado.' })
    } finally {
      setEnviando(false)
    }
  }

  async function descargar() {
    setDescargando(true)
    setMensaje(null)
    try {
      await descargarManualEtiquetado()
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err instanceof Error ? err.message : 'No se pudo descargar el manual.' })
    } finally {
      setDescargando(false)
    }
  }

  return (
    <section className="solicitudes">
      <header className="solicitudes-encabezado">
        <h2>{vista === 'solicitar' ? 'Solicitar elementos' : 'Historial de solicitudes'}</h2>
        <p>
          {vista === 'solicitar'
            ? 'Pide códigos secuenciales para postes, transformadores, gabinetes y pozos nuevos.'
            : 'Solicitudes que has enviado y las de todo el sistema, de la más reciente a la más antigua.'}
        </p>
      </header>

      <div
        className="solicitudes-cuerpo"
        style={vista === 'historial' ? { gridTemplateColumns: '1fr' } : undefined}
      >
        {vista === 'solicitar' && (
          <aside className="guia">
            <span className="guia-icono" aria-hidden="true">📘</span>
            <h3>Antes de solicitar</h3>
            <p>
              El manual explica cómo debe ser el código, dónde se coloca y qué datos necesita
              Geomática para asignar el rango.
            </p>
            <ul>
              <li>Los postes llevan placa metálica con el código de 6 dígitos.</li>
              <li>Los transformadores y gabinetes llevan código de 4 dígitos en el frente o lateral.</li>
              <li>Los pozos se marcan en el exterior de la tapa, en rojo y en bajo relieve.</li>
            </ul>
            <button type="button" className="boton-principal" onClick={descargar} disabled={descargando}>
              {descargando ? 'Descargando…' : 'Descargar manual (PDF)'}
            </button>
          </aside>
        )}

        <div className="columna-principal">
          {vista === 'solicitar' && (
            <form className="tarjeta-form" onSubmit={enviar} noValidate>
              <h3>Nueva solicitud</h3>

              <div className="fila">
                <label>
                  Tipo de elemento
                  <select
                    value={formulario.tipoElemento}
                    onChange={(e) => actualizar('tipoElemento', e.target.value as TipoSolicitud)}
                  >
                    {TIPOS_SOLICITUD.map((t) => (
                      <option key={t} value={t}>{ETIQUETAS_TIPO[t]}</option>
                    ))}
                  </select>
                </label>

                <label>
                  Nombre del elemento
                  <input
                    type="text"
                    placeholder="Ej.: Poste de hormigón 12 m"
                    value={formulario.nombre}
                    onChange={(e) => actualizar('nombre', e.target.value)}
                    maxLength={120}
                  />
                </label>
              </div>

              <div className="fila">
                <label>
                  Isla
                  <select
                    value={formulario.isla}
                    onChange={(e) => actualizar('isla', e.target.value as NuevaSolicitud['isla'])}
                  >
                    {ISLAS.map((i) => (
                      <option key={i} value={i}>{i}</option>
                    ))}
                  </select>
                </label>

                <label>
                  Cantidad
                  <input
                    type="number"
                    min={1}
                    max={CANTIDAD_MAXIMA}
                    value={formulario.cantidad}
                    onChange={(e) => actualizar('cantidad', Number(e.target.value))}
                  />
                </label>
              </div>

              <fieldset className="destinos">
                <legend>Tipo de destino</legend>
                {DESTINOS_SOLICITUD.map((d) => (
                  <label key={d} className={formulario.destino === d ? 'opcion activa' : 'opcion'}>
                    <input
                      type="radio"
                      name="destino"
                      value={d}
                      checked={formulario.destino === d}
                      onChange={() => actualizar('destino', d)}
                    />
                    {ETIQUETAS_DESTINO[d]}
                  </label>
                ))}
              </fieldset>

              <label>
                Destino (para qué se va a usar)
                <input
                  type="text"
                  placeholder="Ej.: Repotenciación sector Norte"
                  value={formulario.proyecto}
                  onChange={(e) => actualizar('proyecto', e.target.value)}
                  maxLength={200}
                />
              </label>

              <label>
                Ubicación geográfica
                <input
                  type="text"
                  placeholder="Ej.: Av. Charles Darwin, frente al parque"
                  value={formulario.ubicacion}
                  onChange={(e) => actualizar('ubicacion', e.target.value)}
                  maxLength={200}
                />
              </label>

              <label>
                Observaciones <span className="opcional">(opcional)</span>
                <textarea
                  rows={3}
                  value={formulario.observaciones}
                  onChange={(e) => actualizar('observaciones', e.target.value)}
                />
              </label>

              {mensaje && (
                <p className={`mensaje ${mensaje.tipo === 'error' ? 'error' : 'exito'}`} role={mensaje.tipo === 'error' ? 'alert' : 'status'}>
                  {mensaje.texto}
                </p>
              )}

              <button type="submit" className="boton-principal" disabled={enviando}>
                {enviando ? 'Enviando…' : 'Enviar solicitud'}
              </button>
            </form>
          )}

          <div className="tarjeta-lista">
            <h3>Mis solicitudes</h3>
            {errorLista && <p className="mensaje error" role="alert">{errorLista}</p>}
            {!errorLista && solicitudes === null && <p className="vacio-texto">Cargando…</p>}
            {solicitudes && solicitudes.length === 0 && (
              <p className="vacio-texto">Todavía no has enviado solicitudes.</p>
            )}
            {solicitudes && solicitudes.length > 0 && <TablaSolicitudes solicitudes={solicitudes} />}
          </div>

          {vista === 'historial' && (
            <div className="tarjeta-lista">
              <h3>Todas las solicitudes del sistema</h3>
              {errorDelSistema && <p className="mensaje error" role="alert">{errorDelSistema}</p>}
              {!errorDelSistema && delSistema === null && <p className="vacio-texto">Cargando…</p>}
              {delSistema && delSistema.length === 0 && (
                <p className="vacio-texto">Todavía no hay solicitudes registradas en el sistema.</p>
              )}
              {delSistema && delSistema.length > 0 && <TablaSolicitudes solicitudes={delSistema} />}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
