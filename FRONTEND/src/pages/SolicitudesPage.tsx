import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  categoriasCatalogo,
  etiquetaCategoria,
  etiquetaSubcategoria,
  gruposDeCategoria,
  mapaGrupos,
  useCatalogo,
  type Categoria,
} from '../api/catalogo'
import {
  crearSolicitud,
  descargarComprobante,
  eliminarSolicitud,
  listarSolicitudes,
  listarSolicitudesDelSistema,
  type ElementoSolicitud,
  type Solicitud,
} from '../api/solicitudes'
import { descargarManualEtiquetado } from '../api/manuales'
import MapaSolicitud from '../components/MapaSolicitud'
import FiltroCategorias from '../components/FiltroCategorias'
import '../solicitudes.css'

const CANTIDAD_MAXIMA = 1000
const FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' })

// Una línea del formulario: un tipo de elemento y su cantidad. La clave identifica la línea al agregar y quitar.
interface LineaElemento extends ElementoSolicitud {
  clave: number
}

interface FormularioSolicitud {
  detalles: string
  elementos: LineaElemento[]
}

let ultimaClave = 0
function lineaNueva(categoria: Categoria = 'poste', subcategoria: string | null = null): LineaElemento {
  return { clave: ++ultimaClave, categoria, subcategoria, cantidad: 1 }
}

// Formulario vacío, con una sola línea (la del tipo elegido en el catálogo, si lo hay).
function crearFormulario(inicial?: { categoria: Categoria; subcategoria: string | null }): FormularioSolicitud {
  return { detalles: '', elementos: [inicial ? lineaNueva(inicial.categoria, inicial.subcategoria) : lineaNueva()] }
}

// Formato de las tablas del historial: código, cantidad, fecha, motivo, categoría y ubicación.
// La tabla siempre se muestra con sus columnas, aunque no tenga registros todavía.
function TablaSolicitudes({
  solicitudes,
  mensajeVacio,
  accion,
  seleccionada,
  onSeleccionar,
}: {
  solicitudes: Solicitud[] | null
  mensajeVacio: string
  // Fila elegida (solo en el historial propio).
  seleccionada?: number | null
  onSeleccionar?: (s: Solicitud) => void
  // Columna extra de acciones (solo para administradores en el historial del sistema).
  accion?: (s: Solicitud) => ReactNode
}) {
  const [errorComprobante, setErrorComprobante] = useState<string | null>(null)
  // Un botón de comprobante por número: se muestra en la primera fila de cada solicitud.
  const primerasIds = new Set<number>()
  const numerosVistos = new Set<string>()
  for (const s of solicitudes ?? []) {
    const clave = s.numero ?? `#${s.id}`
    if (!numerosVistos.has(clave)) {
      numerosVistos.add(clave)
      primerasIds.add(s.id)
    }
  }
  async function descargarDesde(numero: string) {
    setErrorComprobante(null)
    try {
      await descargarComprobante(numero)
    } catch (err) {
      setErrorComprobante(err instanceof Error ? err.message : 'No se pudo descargar el comprobante.')
    }
  }
  const columnas = accion ? 11 : 10

  // Las unidades de una misma solicitud (mismo número) se pintan del mismo color.
  // Solo se colorean los números que aparecen más de una vez. Los colores se alternan entre
  // solicitudes consecutivas, así cada grupo se distingue del que está justo encima o debajo.
  const cuantas = new Map<string, number>()
  for (const s of solicitudes ?? []) {
    if (s.numero) cuantas.set(s.numero, (cuantas.get(s.numero) ?? 0) + 1)
  }
  const indicePorNumero = new Map<string, number>()
  for (const s of solicitudes ?? []) {
    if (s.numero && (cuantas.get(s.numero) ?? 0) > 1 && !indicePorNumero.has(s.numero)) {
      indicePorNumero.set(s.numero, indicePorNumero.size)
    }
  }
  const claseGrupo = (numero: string | null): string => {
    if (!numero) return ''
    const indice = indicePorNumero.get(numero)
    return indice === undefined ? '' : `grupo-solicitud grupo-${indice % 2}`
  }

  return (
    <>
    {errorComprobante && <p className="mensaje error" role="alert">{errorComprobante}</p>}
    <table>
      <thead>
        <tr>
          <th>Nº solicitud</th>
          <th>Código</th>
          <th className="numero">Cantidad</th>
          <th>Fecha de la solicitud</th>
          <th>Motivo</th>
          <th>Categoría</th>
          <th>Ubicación (coordenadas)</th>
          <th>Comprobante</th>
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
          <tr
            key={s.id}
            className={`${claseGrupo(s.numero)} ${seleccionada === s.id ? 'seleccionada' : ''}`}
            onClick={onSeleccionar ? () => onSeleccionar(s) : undefined}
          >
            <td>{s.numero ?? `#${s.id}`}</td>
            <td>{s.codigo ?? <span className="sub">Pendiente</span>}</td>
            <td className="numero">{s.cantidad}</td>
            <td>{FECHA.format(new Date(s.creadoEn))}</td>
            <td>{s.detalles || '—'}</td>
            <td>
              {s.categoria
                ? `${etiquetaCategoria(s.categoria)}${
                    s.subcategoria ? ` · ${etiquetaSubcategoria(s.subcategoria)}` : ''
                  }`
                : '—'}
            </td>
            <td>{s.poligono?.length ? `${s.poligono.length} puntos` : <span className="sub">Por marcar en el mapa</span>}</td>
            <td>
              {s.numero && primerasIds.has(s.id) ? (
                <button type="button" className="boton-texto" onClick={() => void descargarDesde(s.numero as string)}>
                  Descargar PDF
                </button>
              ) : null}
            </td>
            {accion && <td className="acciones">{accion(s)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
    </>
  )
}

// Opción elegida dentro de un grupo, dentro del texto de subcategoría (opciones separadas por coma).
function valorDeGrupo(subcategoria: string | null, grupo: string): string {
  return (subcategoria ?? '').split(',').find((v) => v !== '' && mapaGrupos()[v] === grupo) ?? ''
}

// Cambia la opción de un grupo y devuelve el nuevo texto de subcategoría (o null si no queda ninguna).
function cambiarGrupo(subcategoria: string | null, grupo: string, valor: string): string | null {
  const otros = (subcategoria ?? '').split(',').filter((v) => v !== '' && mapaGrupos()[v] !== grupo)
  const todos = valor ? [...otros, valor] : otros
  return todos.length > 0 ? todos.join(',') : null
}

interface Props {
  vista: 'solicitar' | 'historial'
  // Abre el área de una solicitud en el mapa principal.
  onVerEnMapa?: (poligono: [number, number][]) => void
  // Solo los administradores ven el botón de eliminar en el historial del sistema.
  esAdmin?: boolean
  // Tipo de material elegido en el catálogo: rellena categoría y subcategoría al abrir el formulario.
  inicial?: { categoria: Categoria; subcategoria: string | null }
  // Área de trabajo marcada en el mapa principal (vértices [latitud, longitud]). Se envía con la solicitud.
  areaMarcada?: [number, number][] | null
  // Lleva al mapa principal para marcar o cambiar el área.
  onMarcarArea?: () => void
  // Se avisa cuando la solicitud se registró, para limpiar el área marcada.
  onEnviada?: () => void
}

export default function SolicitudesPage({ vista, esAdmin = false, inicial, onVerEnMapa, areaMarcada, onMarcarArea, onEnviada }: Props) {
  const { listo: catalogoListo } = useCatalogo()
  const [formulario, setFormulario] = useState<FormularioSolicitud>(() => crearFormulario(inicial))
  const [enviando, setEnviando] = useState(false)
  const [mensaje, setMensaje] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null)
  // Número de la última solicitud registrada, para descargar su comprobante.
  const [ultimoNumero, setUltimoNumero] = useState<string | null>(null)
  // Solicitud elegida en el historial, para verla en el mapa.
  const [seleccionadaId, setSeleccionadaId] = useState<number | null>(null)
  // Al registrar una solicitud, la pantalla baja hasta el mensaje y el botón del comprobante.
  useEffect(() => {
    if (mensaje?.tipo === 'exito' && ultimoNumero) {
      document.querySelector('.mensaje.exito')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [mensaje, ultimoNumero])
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
        <span>¿Eliminar esta solicitud? Sus códigos volverán a estar disponibles.</span>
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
  const [busquedaCodigo, setBusquedaCodigo] = useState('')
  const [errorDelSistema, setErrorDelSistema] = useState<string | null>(null)
  // Filtro de categorías del historial (mismo criterio que el inventario).
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [subcategorias, setSubcategorias] = useState<string[]>([])

  // Historial completo del sistema: solo lo ve el administrador, y solo se carga en la vista de historial.
  useEffect(() => {
    if (vista !== 'historial' || !esAdmin) return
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
  }, [vista, recargar, categorias, subcategorias, esAdmin])

  // Las solicitudes propias solo se muestran (y se cargan) en el historial.
  useEffect(() => {
    if (vista !== 'historial') return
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
  }, [vista, recargar, categorias, subcategorias])

  function actualizar<K extends keyof FormularioSolicitud>(campo: K, valor: FormularioSolicitud[K]) {
    setFormulario((actual) => ({ ...actual, [campo]: valor }))
  }

  // Cambia una línea de elementos sin tocar las demás.
  function cambiarLinea(clave: number, cambios: Partial<ElementoSolicitud>) {
    setFormulario((actual) => ({
      ...actual,
      elementos: actual.elementos.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)),
    }))
  }

  // Agrega otra línea para pedir otro tipo de elemento en la misma solicitud.
  function agregarLinea() {
    setFormulario((actual) => ({ ...actual, elementos: [...actual.elementos, lineaNueva()] }))
  }

  // Quita la línea de un tipo de elemento. Siempre queda al menos una.
  function quitarLinea(clave: number) {
    setFormulario((actual) =>
      actual.elementos.length > 1 ? { ...actual, elementos: actual.elementos.filter((l) => l.clave !== clave) } : actual,
    )
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setMensaje(null)

    if (!formulario.detalles.trim()) {
      setMensaje({ tipo: 'error', texto: 'Escribe el motivo de la solicitud.' })
      return
    }
    if (formulario.elementos.some((l) => !Number.isInteger(l.cantidad) || l.cantidad < 1 || l.cantidad > CANTIDAD_MAXIMA)) {
      setMensaje({ tipo: 'error', texto: `La cantidad de cada elemento debe ser un número entero entre 1 y ${CANTIDAD_MAXIMA}.` })
      return
    }

    setEnviando(true)
    try {
      const registradas = await crearSolicitud({
        detalles: formulario.detalles,
        elementos: formulario.elementos.map(({ categoria, subcategoria, cantidad }) => ({ categoria, subcategoria, cantidad })),
        poligono: areaMarcada ?? null,
      })
      setFormulario(crearFormulario())
      onEnviada?.()
      // Todas las unidades comparten el número de la solicitud.
      const numero = registradas[0]?.numero ?? ''
      const codigos = registradas.map((s) => s.codigo ?? 'pendiente').join(', ')
      setMensaje({
        tipo: 'exito',
        texto:
          registradas.length === 1
            ? `Tu solicitud ${numero} ha sido registrada. Código asignado: ${codigos}. Te enviamos el detalle por correo.`
            : `Tu solicitud ${numero} ha sido registrada con ${registradas.length} unidades. Códigos asignados: ${codigos}. Te enviamos el detalle por correo.`,
      })
      setUltimoNumero(numero || null)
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

  const solicitudSeleccionada = solicitudes?.find((s) => s.id === seleccionadaId) ?? null

  if (!catalogoListo) {
    return (
      <section className="solicitudes">
        <p className="vacio-texto">Cargando catálogo…</p>
      </section>
    )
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

              <div className="elementos-solicitados">
                {formulario.elementos.map((linea, indice) => (
                  <div key={linea.clave} className="elemento-linea" role="group" aria-label={`Elemento ${indice + 1}`}>
                    <div className="elemento-cabecera">
                      <h4>Elemento {indice + 1}</h4>
                      <button
                        type="button"
                        className="boton-texto"
                        aria-label={`Quitar el elemento ${indice + 1}`}
                        title={formulario.elementos.length > 1 ? 'Quitar este tipo de elemento' : 'Debe quedar al menos un elemento'}
                        disabled={formulario.elementos.length === 1}
                        onClick={() => quitarLinea(linea.clave)}
                      >
                        Quitar
                      </button>
                    </div>

                    <div className="fila">
                      <label>
                        Categoría
                        <select
                          value={linea.categoria}
                          onChange={(e) => cambiarLinea(linea.clave, { categoria: e.target.value as Categoria, subcategoria: null })}
                        >
                          {categoriasCatalogo().filter((c) => c.activa).map((c) => (
                            <option key={c.clave} value={c.clave}>{c.etiqueta}</option>
                          ))}
                        </select>
                      </label>

                      {gruposDeCategoria(linea.categoria).map((g) => (
                        <label key={g.id}>
                          {g.etiqueta}
                          <select
                            required
                            value={valorDeGrupo(linea.subcategoria, String(g.id))}
                            onChange={(e) =>
                              cambiarLinea(linea.clave, { subcategoria: cambiarGrupo(linea.subcategoria, String(g.id), e.target.value) })
                            }
                          >
                            <option value="" disabled>Elige una opción</option>
                            {g.opciones.map((o) => (
                              <option key={o.valor} value={o.valor}>{o.etiqueta}</option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>

                    <label>
                      Cantidad
                      <input
                        type="number"
                        min={1}
                        max={CANTIDAD_MAXIMA}
                        value={linea.cantidad}
                        onChange={(e) => cambiarLinea(linea.clave, { cantidad: Number(e.target.value) })}
                      />
                    </label>
                  </div>
                ))}

                <button type="button" className="boton-contorno" onClick={agregarLinea}>
                  + Agregar otro elemento
                </button>
              </div>

              <label>
                Motivo
                <textarea
                  rows={3}
                  placeholder="Explica por qué se solicitan estos materiales"
                  value={formulario.detalles}
                  onChange={(e) => actualizar('detalles', e.target.value)}
                  maxLength={500}
                />
              </label>

              <div className="tarjeta-lista">
                <h3>Área de trabajo</h3>
                {areaMarcada && areaMarcada.length >= 3 ? (
                  <>
                    <p className="sub">Área marcada en el mapa principal: {areaMarcada.length} puntos.</p>
                    <MapaSolicitud poligono={areaMarcada} onCambiar={() => undefined} />
                    <button type="button" className="boton-contorno" onClick={() => onMarcarArea?.()}>
                      Cambiar el área en el mapa principal
                    </button>
                  </>
                ) : (
                  <>
                    <p className="sub">Todavía no marcaste un área de trabajo. Se marca en el mapa principal.</p>
                    <button type="button" className="boton-contorno" onClick={() => onMarcarArea?.()}>
                      Marcar el área en el mapa principal
                    </button>
                  </>
                )}
              </div>

              {mensaje && (
                <p className={`mensaje ${mensaje.tipo === 'error' ? 'error' : 'exito'}`} role={mensaje.tipo === 'error' ? 'alert' : 'status'}>
                  {mensaje.texto}
                </p>
              )}

              {ultimoNumero && mensaje?.tipo === 'exito' && (
                <button
                  type="button"
                  className="boton-contorno"
                  onClick={() =>
                    void descargarComprobante(ultimoNumero).catch((err: Error) =>
                      setMensaje({ tipo: 'error', texto: err.message }),
                    )
                  }
                >
                  Descargar comprobante PDF
                </button>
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

          {vista === 'historial' && (
            <div className="tarjeta-lista">
              <h3>Mis solicitudes</h3>
              {errorLista && <p className="mensaje error" role="alert">{errorLista}</p>}
              <div className="ver-mapa">
                {solicitudSeleccionada ? (
                  solicitudSeleccionada.poligono?.length ? (
                    <button
                      type="button"
                      className="boton-principal"
                      onClick={() => onVerEnMapa?.(solicitudSeleccionada.poligono as [number, number][])}
                    >
                      Ver {solicitudSeleccionada.numero ?? ''} en el mapa
                    </button>
                  ) : (
                    <p className="sub">Esta solicitud no tiene área marcada en el mapa.</p>
                  )
                ) : (
                  <p className="sub">Haz clic en una solicitud para verla en el mapa.</p>
                )}
              </div>
              <TablaSolicitudes
                solicitudes={errorLista ? [] : solicitudes}
                mensajeVacio="Todavía no has enviado solicitudes."
                seleccionada={seleccionadaId}
                onSeleccionar={(s) => setSeleccionadaId(s.id)}
              />
            </div>
          )}

          {vista === 'historial' && esAdmin && (
            <div className="tarjeta-lista">
              <h3>Todas las solicitudes del sistema</h3>
              {errorDelSistema && <p className="mensaje error" role="alert">{errorDelSistema}</p>}
              {avisoEliminar && <p className="mensaje aviso" role="status">{avisoEliminar}</p>}
              <label>
                Buscar por código serial
                <input
                  type="search"
                  value={busquedaCodigo}
                  onChange={(e) => setBusquedaCodigo(e.target.value)}
                  placeholder="Por ejemplo, EEPG2062"
                />
              </label>
              <TablaSolicitudes
                solicitudes={
                  errorDelSistema
                    ? []
                    : (delSistema ?? []).filter((s) =>
                        (s.codigo ?? '').toLowerCase().includes(busquedaCodigo.trim().toLowerCase()),
                      )
                }
                mensajeVacio={
                  busquedaCodigo.trim() === ''
                    ? 'Todavía no hay solicitudes registradas en el sistema.'
                    : 'Ningún código coincide con la búsqueda.'
                }
                accion={esAdmin ? accionEliminar : undefined}
              />
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
