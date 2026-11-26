import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  CATEGORIAS,
  ETIQUETAS_CATEGORIA,
  SUBCATEGORIAS,
  etiquetaSubcategoria,
  type Categoria,
} from '../api/elementos'
import {
  ISLAS,
  TIPOS_SOLICITUD,
  crearSolicitud,
  eliminarSolicitud,
  listarSolicitudes,
  listarSolicitudesDelSistema,
  type NuevaSolicitud,
  type Solicitud,
  type TipoSolicitud,
} from '../api/solicitudes'
import { descargarManualEtiquetado } from '../api/manuales'
import FiltroCategorias from '../components/FiltroCategorias'
import '../solicitudes.css'

const ETIQUETAS_TIPO: Record<TipoSolicitud, string> = {
  poste: 'Poste',
  transformador: 'Transformador',
  gabinete: 'Gabinete',
  pozo: 'Pozo',
}

const CANTIDAD_MAXIMA = 1000
const FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' })

const FORMULARIO_VACIO: NuevaSolicitud = {
  tipoElemento: 'poste',
  categoria: 'poste',
  subcategoria: null,
  nombre: '',
  isla: 'Santa Cruz',
  cantidad: 1,
  destino: '',
}

// Formato de las tablas del historial: código, cantidad, fecha, nombre, isla, destino y ubicación.
// La tabla siempre se muestra con sus columnas, aunque no tenga registros todavía.
function TablaSolicitudes({
  solicitudes,
  mensajeVacio,
  accion,
}: {
  solicitudes: Solicitud[] | null
  mensajeVacio: string
  // Columna extra de acciones (solo para administradores en el historial del sistema).
  accion?: (s: Solicitud) => ReactNode
}) {
  const columnas = accion ? 9 : 8
  return (
    <table>
      <thead>
        <tr>
          <th>Código</th>
          <th className="numero">Cantidad</th>
          <th>Fecha de la solicitud</th>
          <th>Nombre</th>
          <th>Categoría</th>
          <th>Isla</th>
          <th>Destino (dirección)</th>
          <th>Ubicación (coordenadas)</th>
          {accion && <th>Acciones</th>}
        </tr>
      </thead>
      <tbody>
        {solicitudes === null && (
          <tr><td colSpan={columnas} className="vacio-texto">Cargando…</td></tr>
        )}
        {solicitudes?.length === 0 && (
          <tr><td colSpan={columnas} className="vacio-texto">{mensajeVacio}</td></tr>
        )}
        {solicitudes?.map((s) => (
          <tr key={s.id}>
            <td>{s.codigo ?? <span className="sub">Pendiente</span>}</td>
            <td className="numero">{s.cantidad}</td>
            <td>{FECHA.format(new Date(s.creadoEn))}</td>
            <td>{s.nombre || '—'}</td>
            <td>
              {s.categoria
                ? `${ETIQUETAS_CATEGORIA[s.categoria as Categoria] ?? s.categoria}${
                    s.subcategoria ? ` · ${etiquetaSubcategoria(s.subcategoria)}` : ''
                  }`
                : '—'}
            </td>
            <td>{s.isla || '—'}</td>
            <td>{s.destino}</td>
            <td>{s.ubicacion ?? <span className="sub">Por marcar en el mapa</span>}</td>
            {accion && <td className="acciones">{accion(s)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

interface Props {
  vista: 'solicitar' | 'historial'
  // Solo los administradores ven el botón de eliminar en el historial del sistema.
  esAdmin?: boolean
}

export default function SolicitudesPage({ vista, esAdmin = false }: Props) {
  const [formulario, setFormulario] = useState<NuevaSolicitud>(FORMULARIO_VACIO)
  const [enviando, setEnviando] = useState(false)
  const [mensaje, setMensaje] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null)
  const [solicitudes, setSolicitudes] = useState<Solicitud[] | null>(null)
  const [errorLista, setErrorLista] = useState<string | null>(null)
  const [descargando, setDescargando] = useState(false)
  const [recargar, setRecargar] = useState(0)
  const [confirmandoId, setConfirmandoId] = useState<number | null>(null)
  const [eliminando, setEliminando] = useState<number | null>(null)
  const [avisoEliminar, setAvisoEliminar] = useState<string | null>(null)

  // Solo el servidor decide si una solicitud se puede eliminar (puedeEliminar); la pantalla solo lo muestra.
  async function eliminar(id: number) {
    setEliminando(id)
    setAvisoEliminar(null)
    try {
      await eliminarSolicitud(id)
      setConfirmandoId(null)
      setAvisoEliminar(`Solicitud #${id} eliminada.`)
      // Al eliminarla, la anterior del mismo tipo pasa a ser la más reciente: se vuelve a consultar.
      setRecargar((n) => n + 1)
    } catch (err) {
      setAvisoEliminar(err instanceof Error ? err.message : 'No se pudo eliminar la solicitud.')
    } finally {
      setEliminando(null)
    }
  }

  function accionEliminar(s: Solicitud): ReactNode {
    if (!s.puedeEliminar) return <span className="sub">—</span>
    if (confirmandoId !== s.id) {
      return (
        <button
          type="button"
          className="boton-eliminar"
          onClick={() => setConfirmandoId(s.id)}
          disabled={eliminando !== null}
        >
          Eliminar
        </button>
      )
    }
    return (
      <div className="confirmacion">
        <span>¿Eliminar esta solicitud?</span>
        <div className="botones">
          <button
            type="button"
            className="boton-eliminar"
            onClick={() => eliminar(s.id)}
            disabled={eliminando !== null}
          >
            {eliminando === s.id ? 'Eliminando…' : 'Sí, eliminar'}
          </button>
          <button
            type="button"
            className="boton-texto"
            onClick={() => setConfirmandoId(null)}
            disabled={eliminando !== null}
          >
            Cancelar
          </button>
        </div>
      </div>
    )
  }
  const [delSistema, setDelSistema] = useState<Solicitud[] | null>(null)
  const [errorDelSistema, setErrorDelSistema] = useState<string | null>(null)
  // Filtro de categorías del historial (mismo criterio que el inventario).
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [subcategorias, setSubcategorias] = useState<string[]>([])

  // Historial completo del sistema: solo se carga en la vista de historial.
  useEffect(() => {
    if (vista !== 'historial') return
    let vigente = true
    listarSolicitudesDelSistema({ categorias, subcategorias })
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
  }, [vista, recargar, categorias, subcategorias])

  useEffect(() => {
    let vigente = true
    listarSolicitudes({ categorias, subcategorias })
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
  }, [recargar, categorias, subcategorias])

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
    if (!formulario.destino.trim()) {
      setMensaje({ tipo: 'error', texto: 'Indica la dirección de destino.' })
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
                  Categoría
                  <select
                    value={formulario.categoria}
                    onChange={(e) => {
                      const nueva = e.target.value as Categoria
                      setFormulario((actual) => ({ ...actual, categoria: nueva, subcategoria: null }))
                    }}
                  >
                    {CATEGORIAS.map((c) => (
                      <option key={c} value={c}>{ETIQUETAS_CATEGORIA[c]}</option>
                    ))}
                  </select>
                </label>

                {(SUBCATEGORIAS[formulario.categoria] ?? []).length > 0 && (
                  <label>
                    Subcategoría
                    <select
                      value={formulario.subcategoria ?? ''}
                      onChange={(e) => actualizar('subcategoria', e.target.value || null)}
                    >
                      <option value="">Sin subcategoría</option>
                      {(SUBCATEGORIAS[formulario.categoria] ?? []).map((s) => (
                        <option key={s.valor} value={s.valor}>{s.etiqueta}</option>
                      ))}
                    </select>
                  </label>
                )}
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

              <label>
                Destino (dirección)
                <input
                  type="text"
                  placeholder="Ej.: Barrio Albatros"
                  value={formulario.destino}
                  onChange={(e) => actualizar('destino', e.target.value)}
                  maxLength={200}
                />
              </label>

              <p className="sub">
                La ubicación geográfica se marcará en el mapa, que se habilitará más adelante.
              </p>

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

          {vista === 'historial' && (
            <div className="tarjeta-lista">
              <h3>Filtrar por categoría</h3>
              <FiltroCategorias
                categorias={categorias}
                subcategorias={subcategorias}
                onCambiar={(nuevasCategorias, nuevasSubcategorias) => {
                  setCategorias(nuevasCategorias)
                  setSubcategorias(nuevasSubcategorias)
                }}
              />
            </div>
          )}

          <div className="tarjeta-lista">
            <h3>Mis solicitudes</h3>
            {errorLista && <p className="mensaje error" role="alert">{errorLista}</p>}
            <TablaSolicitudes
              solicitudes={errorLista ? [] : solicitudes}
              mensajeVacio="Todavía no has enviado solicitudes."
            />
          </div>

          {vista === 'historial' && (
            <div className="tarjeta-lista">
              <h3>Todas las solicitudes del sistema</h3>
              {errorDelSistema && <p className="mensaje error" role="alert">{errorDelSistema}</p>}
              {avisoEliminar && <p className="mensaje aviso" role="status">{avisoEliminar}</p>}
              <TablaSolicitudes
                solicitudes={errorDelSistema ? [] : delSistema}
                mensajeVacio="Todavía no hay solicitudes registradas en el sistema."
                accion={esAdmin ? accionEliminar : undefined}
              />
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
