import { useEffect, useState } from 'react'
import {
  CATEGORIAS,
  ESTADOS,
  consultarElementos,
  type Categoria,
  type Elemento,
  type Estado,
} from '../api/elementos'
import '../consultas.css'

const FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' })

export default function ConsultasPage() {
  const [texto, setTexto] = useState('')
  const [categoria, setCategoria] = useState<Categoria | ''>('')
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
      consultarElementos({ texto, categoria, estado })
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
  }, [texto, categoria, estado])

  const hayFiltros = texto !== '' || categoria !== '' || estado !== ''

  function limpiarFiltros() {
    setTexto('')
    setCategoria('')
    setEstado('')
  }

  return (
    <section className="consultas">
      <header className="consultas-encabezado">
        <div>
          <h2>Consulta de elementos</h2>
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

        <label>
          <span>Categoría</span>
          <select value={categoria} onChange={(e) => setCategoria(e.target.value as Categoria | '')}>
            <option value="">Todas</option>
            {CATEGORIAS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>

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
          {!cargando && resultados.length === 0 && !error ? (
            <div className="vacio">
              <p>No hay elementos que coincidan con la búsqueda.</p>
              {hayFiltros && (
                <button type="button" className="boton-texto" onClick={limpiarFiltros}>
                  Quitar filtros
                </button>
              )}
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Nombre</th>
                  <th>Categoría</th>
                  <th className="numero">Cant.</th>
                  <th>Estado</th>
                  <th>Ubicación</th>
                </tr>
              </thead>
              <tbody>
                {resultados.map((e) => (
                  <tr
                    key={e.id}
                    onClick={() => setSeleccionado(e)}
                    className={seleccionado?.id === e.id ? 'seleccionada' : ''}
                    tabIndex={0}
                    onKeyDown={(evento) => {
                      if (evento.key === 'Enter') setSeleccionado(e)
                    }}
                  >
                    <td className="codigo">{e.codigo}</td>
                    <td>{e.nombre}</td>
                    <td><span className="etiqueta">{e.categoria}</span></td>
                    <td className="numero">{e.cantidad}</td>
                    <td><span className={`estado estado-${e.estado.replace(/ /g, '-')}`}>{e.estado}</span></td>
                    <td>{e.ubicacion || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <aside className="detalle" aria-live="polite">
          {seleccionado ? (
            <>
              <p className="detalle-codigo">{seleccionado.codigo}</p>
              <h3>{seleccionado.nombre}</h3>
              <span className={`estado estado-${seleccionado.estado.replace(/ /g, '-')}`}>
                {seleccionado.estado}
              </span>

              <dl>
                <dt>Categoría</dt>
                <dd>{seleccionado.categoria}</dd>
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
