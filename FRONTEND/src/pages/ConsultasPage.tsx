import { useEffect, useState } from 'react'
import {
  ESTADOS,
  ETIQUETAS_CATEGORIA,
  cambiarEstadoElemento,
  consultarElementos,
  etiquetaSubcategoria,
  type Categoria,
  type Elemento,
  type Estado,
} from '../api/elementos'
import FiltroCategorias from '../components/FiltroCategorias'
import '../consultas.css'

const FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' })

// Texto que muestra la categoría de un elemento, con su subcategoría si la tiene.
function textoCategoria(e: Elemento): string {
  const base = ETIQUETAS_CATEGORIA[e.categoria]
  return e.subcategoria ? `${base} · ${etiquetaSubcategoria(e.subcategoria)}` : base
}

interface Props {
  // Solo los administradores pueden cambiar el estado de un elemento.
  esAdmin?: boolean
}

export default function ConsultasPage({ esAdmin = false }: Props) {
  const [texto, setTexto] = useState('')
  const [cambiandoEstado, setCambiandoEstado] = useState(false)
  const [avisoEstado, setAvisoEstado] = useState<string | null>(null)
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [subcategorias, setSubcategorias] = useState<string[]>([])
  const [estado, setEstado] = useState<Estado | ''>('')
  const [resultados, setResultados] = useState<Elemento[]>([])
  const [seleccionado, setSeleccionado] = useState<Elemento | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Busca al cambiar los filtros, con una pequeña espera para no llamar en cada tecla.
  useEffect(() => {
    let vigente = true
    const espera = setTimeout(() => {
      setCargando(true)
      consultarElementos({ texto, categorias, subcategorias, estado })
        .then((datos) => {
          if (!vigente) return
          setResultados(datos)
          setError(null)
          setSeleccionado((actual) => datos.find((e) => e.id === actual?.id) ?? null)
        })
        .catch((err: Error) => {
          if (vigente) setError(err.message)
        })
        .finally(() => {
          if (vigente) setCargando(false)
        })
    }, 250)

    return () => {
      vigente = false
      clearTimeout(espera)
    }
  }, [texto, categorias, subcategorias, estado])

  const hayFiltros = texto !== '' || categorias.length > 0 || subcategorias.length > 0 || estado !== ''

  function limpiarFiltros() {
    setTexto('')
    setCategorias([])
    setSubcategorias([])
    setEstado('')
  }

  return (
    <section className="consultas">
      <header className="consultas-encabezado">
        <div>
          <h2>Inventario de bodega</h2>
          <p>Busca postes, pozos, transformadores y demás elementos registrados.</p>
        </div>
      </header>

      <div className="filtros" role="search">
        <label className="campo-buscar">
          <span className="icono-lupa" aria-hidden="true">⌕</span>
          <input
            type="search"
            placeholder="Buscar por código, nombre, descripción o ubicación"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            aria-label="Buscar elementos"
          />
        </label>

        <FiltroCategorias
          categorias={categorias}
          subcategorias={subcategorias}
          onCambiar={(nuevasCategorias, nuevasSubcategorias) => {
            setCategorias(nuevasCategorias)
            setSubcategorias(nuevasSubcategorias)
          }}
        />

        <label>
          <span>Estado</span>
          <select value={estado} onChange={(e) => setEstado(e.target.value as Estado | '')}>
            <option value="">Todos</option>
            {ESTADOS.map((e) => (
              <option key={e} value={e}>{e}</option>
            ))}
          </select>
        </label>

        {hayFiltros && (
          <button type="button" className="boton-texto" onClick={limpiarFiltros}>
            Limpiar
          </button>
        )}
      </div>

      <div className="resumen">
        {cargando
          ? 'Buscando…'
          : resultados.length === 1
            ? '1 elemento encontrado'
            : `${resultados.length} elementos encontrados`}
      </div>

      {error && <p className="mensaje error" role="alert">{error}</p>}

      <div className="consultas-cuerpo">
        <div className="tabla-contenedor">
          {/* La tabla siempre se muestra con sus columnas, aunque no haya resultados. */}
          <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Categoría</th>
                  <th className="numero">Cant.</th>
                  <th>Estado</th>
                  <th>Ubicación</th>
                </tr>
              </thead>
              <tbody>
                {cargando && (
                  <tr><td colSpan={5} className="vacio-texto">Buscando…</td></tr>
                )}
                {!cargando && resultados.length === 0 && (
                  <tr>
                    <td colSpan={5} className="vacio-texto">
                      No hay elementos que coincidan con la búsqueda.
                      {hayFiltros && (
                        <>
                          {' '}
                          <button type="button" className="boton-texto" onClick={limpiarFiltros}>
                            Quitar filtros
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                )}
                {!cargando && resultados.map((e) => (
                  <tr
                    key={e.id}
                    onClick={() => setSeleccionado(e)}
                    className={seleccionado?.id === e.id ? 'seleccionada' : ''}
                    tabIndex={0}
                    onKeyDown={(evento) => {
                      if (evento.key === 'Enter') setSeleccionado(e)
                    }}
                  >
                    <td>{e.nombre}</td>
                    <td><span className="etiqueta">{textoCategoria(e)}</span></td>
                    <td className="numero">{e.cantidad}</td>
                    <td><span className={`estado estado-${e.estado.replace(/ /g, '-')}`}>{e.estado}</span></td>
                    <td>{e.ubicacion || '—'}</td>
                  </tr>
                ))}
              </tbody>
          </table>
        </div>

        <aside className="detalle" aria-live="polite">
          {seleccionado ? (
            <>
              <p className="detalle-codigo">{seleccionado.codigo}</p>
              <h3>{seleccionado.nombre}</h3>
              <span className={`estado estado-${seleccionado.estado.replace(/ /g, '-')}`}>
                {seleccionado.estado}
              </span>

              {esAdmin && (
                <div className="cambio-estado">
                  <button
                    type="button"
                    className="boton-texto"
                    disabled={cambiandoEstado}
                    onClick={async () => {
                      const nuevo = seleccionado.estado === 'usado' ? 'disponible' : 'usado'
                      setCambiandoEstado(true)
                      setAvisoEstado(null)
                      try {
                        const actualizado = await cambiarEstadoElemento(seleccionado.id, nuevo)
                        setSeleccionado(actualizado)
                        setResultados((lista) => lista.map((e) => (e.id === actualizado.id ? actualizado : e)))
                      } catch (err) {
                        setAvisoEstado(err instanceof Error ? err.message : 'No se pudo cambiar el estado.')
                      } finally {
                        setCambiandoEstado(false)
                      }
                    }}
                  >
                    {seleccionado.estado === 'usado' ? 'Marcar como disponible' : 'Marcar como usado'}
                  </button>
                  {avisoEstado && <p className="mensaje error" role="alert">{avisoEstado}</p>}
                </div>
              )}

              <dl>
                <dt>Categoría</dt>
                <dd>{textoCategoria(seleccionado)}</dd>
                <dt>Cantidad</dt>
                <dd>{seleccionado.cantidad}</dd>
                <dt>Ubicación</dt>
                <dd>{seleccionado.ubicacion || 'Sin ubicación registrada'}</dd>
                <dt>Motivo de uso</dt>
                <dd>{seleccionado.motivoUso || 'Sin motivo registrado'}</dd>
                <dt>Descripción</dt>
                <dd>{seleccionado.descripcion || 'Sin descripción'}</dd>
                <dt>Registrado</dt>
                <dd>{FECHA.format(new Date(seleccionado.creadoEn))}</dd>
              </dl>
            </>
          ) : (
            <div className="detalle-vacio">
              <p>Selecciona un elemento de la lista para ver sus datos.</p>
            </div>
          )}
        </aside>
      </div>
    </section>
  )
}
