import { useMemo, useState } from 'react'
import {
  etiquetaCategoria,
  etiquetaSubcategoria,
  mapaGrupos,
  tiposMaterial,
  useCatalogo,
  type Categoria,
} from '../api/catalogo'
import FiltroCategorias from '../components/FiltroCategorias'
import { IconoLupa } from '../components/Iconos'
import '../consultas.css'

// Un tipo de material del catálogo: una categoría, o una subcategoría dentro de ella.
export interface TipoMaterial {
  categoria: Categoria
  subcategoria: string | null
}

function nombreTipo(t: TipoMaterial): string {
  return t.subcategoria
    ? `${etiquetaCategoria(t.categoria)} · ${etiquetaSubcategoria(t.subcategoria)}`
    : etiquetaCategoria(t.categoria)
}

function claveTipo(t: TipoMaterial): string {
  return `${t.categoria}-${t.subcategoria ?? ''}`
}

interface Props {
  onSolicitar: (tipo: TipoMaterial) => void
}

export default function CatalogoPage({ onSolicitar }: Props) {
  const { listo } = useCatalogo()
  const [texto, setTexto] = useState('')
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [subcategorias, setSubcategorias] = useState<string[]>([])
  const [seleccionado, setSeleccionado] = useState<TipoMaterial | null>(null)

  const hayFiltros = texto !== '' || categorias.length > 0 || subcategorias.length > 0

  // Reglas del filtro: las categorías se combinan con O; dentro de un grupo (Material) las opciones
  // se combinan con O; entre grupos distintos (Altura y Material) se combinan con Y.
  const resultados = useMemo(() => {
    if (!listo) return []
    const busqueda = texto.trim().toLowerCase()
    const grupoDe = mapaGrupos()
    const porGrupo = new Map<string, string[]>()
    for (const s of subcategorias) {
      const grupo = grupoDe[s]
      if (grupo) porGrupo.set(grupo, [...(porGrupo.get(grupo) ?? []), s])
    }
    return tiposMaterial().filter((t) => {
      if (busqueda && !nombreTipo(t).toLowerCase().includes(busqueda)) return false
      if (categorias.length > 0 && !categorias.includes(t.categoria)) return false
      const valores = (t.subcategoria ?? '').split(',').filter((v) => v !== '')
      for (const opciones of porGrupo.values()) {
        if (!valores.some((v) => opciones.includes(v))) return false
      }
      return true
    })
  }, [listo, texto, categorias, subcategorias])

  function limpiarFiltros() {
    setTexto('')
    setCategorias([])
    setSubcategorias([])
  }

  if (!listo) {
    return (
      <section className="consultas">
        <p className="vacio-texto">Cargando catálogo…</p>
      </section>
    )
  }

  return (
    <section className="consultas">
      <header className="consultas-encabezado">
        <div>
          <h2>Catálogo</h2>
          <p>Consulta los tipos de materiales disponibles y pide los que necesites.</p>
        </div>
      </header>

      <div className="filtros" role="search">
        <label className="campo-buscar">
          <span className="icono-lupa" aria-hidden="true">
            <IconoLupa tamano={18} />
          </span>
          <input
            type="search"
            placeholder="Buscar material"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            aria-label="Buscar materiales"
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

        {hayFiltros && (
          <button type="button" className="boton-texto" onClick={limpiarFiltros}>
            Limpiar
          </button>
        )}
      </div>

      <div className="resumen">
        {resultados.length === 1 ? '1 tipo de material' : `${resultados.length} tipos de material`}
      </div>

      <div className="consultas-cuerpo">
        <div className="tabla-contenedor">
          <table>
            <thead>
              <tr>
                <th>Categoría</th>
                <th>Subcategoría</th>
              </tr>
            </thead>
            <tbody>
              {resultados.length === 0 && (
                <tr>
                  <td colSpan={2} className="vacio-texto">
                    No hay materiales que coincidan con la búsqueda.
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
              {resultados.map((t) => (
                <tr
                  key={claveTipo(t)}
                  onClick={() => setSeleccionado(t)}
                  className={seleccionado && claveTipo(seleccionado) === claveTipo(t) ? 'seleccionada' : ''}
                  tabIndex={0}
                  onKeyDown={(evento) => {
                    if (evento.key === 'Enter') setSeleccionado(t)
                  }}
                >
                  <td>{etiquetaCategoria(t.categoria)}</td>
                  <td>{t.subcategoria ? etiquetaSubcategoria(t.subcategoria) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <aside className="detalle" aria-live="polite">
          {seleccionado ? (
            <>
              <h3>{nombreTipo(seleccionado)}</h3>
              <dl>
                <dt>Categoría</dt>
                <dd>{etiquetaCategoria(seleccionado.categoria)}</dd>
                <dt>Subcategoría</dt>
                <dd>{seleccionado.subcategoria ? etiquetaSubcategoria(seleccionado.subcategoria) : 'Sin subcategoría'}</dd>
              </dl>
              <button
                type="button"
                className="boton-principal"
                onClick={() => onSolicitar(seleccionado)}
              >
                Solicitar
              </button>
            </>
          ) : (
            <div className="detalle-vacio">
              <p>Selecciona un material para ver sus datos y solicitarlo.</p>
            </div>
          )}
        </aside>
      </div>
    </section>
  )
}
