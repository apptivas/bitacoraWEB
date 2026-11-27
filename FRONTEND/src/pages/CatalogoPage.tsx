import { useMemo, useState } from 'react'
import {
  CATEGORIAS,
  ETIQUETAS_CATEGORIA,
  GRUPOS_POR_CATEGORIA,
  GRUPO_DE_VALOR,
  etiquetaSubcategoria,
  type Categoria,
  type GrupoSubcategoria,
} from '../api/catalogo'
import FiltroCategorias from '../components/FiltroCategorias'
import '../consultas.css'

// Un tipo de material del catálogo: una categoría, o una subcategoría dentro de ella.
export interface TipoMaterial {
  categoria: Categoria
  subcategoria: string | null
}

// Todas las combinaciones de opciones, una por grupo (por ejemplo, 12 m + madera).
function combinaciones(grupos: GrupoSubcategoria[]): string[][] {
  return grupos.reduce<string[][]>(
    (acc, g) => acc.flatMap((combo) => g.opciones.map((o) => [...combo, o.valor])),
    [[]],
  )
}

// Cada tipo del catálogo es una combinación de opciones dentro de su categoría.
// Las categorías sin grupos aparecen como un solo tipo. "Otros" no se ofrece.
const TIPOS_MATERIAL: TipoMaterial[] = CATEGORIAS.filter((c) => c !== 'otro').flatMap(
  (categoria): TipoMaterial[] => {
    const grupos = (GRUPOS_POR_CATEGORIA[categoria] ?? []).filter((g) => g.opciones.length > 0)
    if (grupos.length === 0) return [{ categoria, subcategoria: null }]
    return combinaciones(grupos).map((combo) => ({ categoria, subcategoria: combo.join(',') }))
  },
)

function nombreTipo(t: TipoMaterial): string {
  return t.subcategoria
    ? `${ETIQUETAS_CATEGORIA[t.categoria]} · ${etiquetaSubcategoria(t.subcategoria)}`
    : ETIQUETAS_CATEGORIA[t.categoria]
}

function claveTipo(t: TipoMaterial): string {
  return `${t.categoria}-${t.subcategoria ?? ''}`
}

interface Props {
  onSolicitar: (tipo: TipoMaterial) => void
}

export default function CatalogoPage({ onSolicitar }: Props) {
  const [texto, setTexto] = useState('')
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [subcategorias, setSubcategorias] = useState<string[]>([])
  const [seleccionado, setSeleccionado] = useState<TipoMaterial | null>(null)

  const hayFiltros = texto !== '' || categorias.length > 0 || subcategorias.length > 0

  // Reglas del filtro: las categorías se combinan con O; dentro de un grupo (Material) las opciones
  // se combinan con O; entre grupos distintos (Altura y Material) se combinan con Y.
  const resultados = useMemo(() => {
    const busqueda = texto.trim().toLowerCase()
    const porGrupo = new Map<string, string[]>()
    for (const s of subcategorias) {
      const grupo = GRUPO_DE_VALOR[s]
      if (grupo) porGrupo.set(grupo, [...(porGrupo.get(grupo) ?? []), s])
    }
    return TIPOS_MATERIAL.filter((t) => {
      if (busqueda && !nombreTipo(t).toLowerCase().includes(busqueda)) return false
      if (categorias.length > 0 && !categorias.includes(t.categoria)) return false
      const valores = (t.subcategoria ?? '').split(',').filter((v) => v !== '')
      for (const opciones of porGrupo.values()) {
        if (!valores.some((v) => opciones.includes(v))) return false
      }
      return true
    })
  }, [texto, categorias, subcategorias])

  function limpiarFiltros() {
    setTexto('')
    setCategorias([])
    setSubcategorias([])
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
          <span className="icono-lupa" aria-hidden="true">⌕</span>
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
                  <td>{ETIQUETAS_CATEGORIA[t.categoria]}</td>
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
                <dd>{ETIQUETAS_CATEGORIA[seleccionado.categoria]}</dd>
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
