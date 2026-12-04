import { useEffect, useRef, useState } from 'react'
import {
  categoriaDeSubcategoria,
  categoriasCatalogo,
  etiquetaCategoria,
  etiquetaSubcategoria,
  gruposDeCategoria,
  opcionesDisponibles,
  podarSeleccion,
  type Categoria,
} from '../api/catalogo'
import { IconoFlecha } from './Iconos'
import './filtro-categorias.css'

interface Props {
  categorias: Categoria[]
  subcategorias: string[]
  onCambiar: (categorias: Categoria[], subcategorias: string[]) => void
}

// Selector con casillas para elegir varias categorías y subcategorías a la vez.
export default function FiltroCategorias({ categorias, subcategorias, onCambiar }: Props) {
  const [abierto, setAbierto] = useState(false)
  const contenedor = useRef<HTMLDivElement>(null)
  const total = categorias.length + subcategorias.length

  // Cierra el panel al hacer clic fuera de él.
  useEffect(() => {
    if (!abierto) return
    function alClicFuera(evento: MouseEvent) {
      if (contenedor.current && !contenedor.current.contains(evento.target as Node)) {
        setAbierto(false)
      }
    }
    document.addEventListener('mousedown', alClicFuera)
    return () => document.removeEventListener('mousedown', alClicFuera)
  }, [abierto])

  function alternarCategoria(valor: Categoria) {
    const nuevas = categorias.includes(valor)
      ? categorias.filter((c) => c !== valor)
      : [...categorias, valor]
    onCambiar(nuevas, subcategorias)
  }

  function alternarSubcategoria(valor: string) {
    const nuevas = subcategorias.includes(valor)
      ? subcategorias.filter((s) => s !== valor)
      : [...subcategorias, valor]
    // Al cambiar la fase, las capacidades que ya no le corresponden se quitan de la selección.
    onCambiar(categorias, podarSeleccion(nuevas))
  }

  return (
    <div className="filtro-categorias" ref={contenedor}>
      <span className="filtro-etiqueta">Categorías</span>
      <button
        type="button"
        className="filtro-boton"
        aria-haspopup="listbox"
        aria-expanded={abierto}
        onClick={() => setAbierto((v) => !v)}
      >
        {total === 0 ? 'Todas' : `${total} seleccionada${total === 1 ? '' : 's'}`}
        <IconoFlecha tamano={16} className="filtro-flecha" />
      </button>

      {abierto && (
        <div className="filtro-panel" role="group" aria-label="Categorías">
          {categoriasCatalogo().map((categoria) => {
            const c = categoria.clave
            const grupos = gruposDeCategoria(c)
            return (
              <div key={c} className="filtro-grupo">
                <label className="filtro-opcion">
                  <input
                    type="checkbox"
                    checked={categorias.includes(c)}
                    onChange={() => alternarCategoria(c)}
                  />
                  {etiquetaCategoria(c)}
                </label>
                {grupos.map((g) => (
                  <div key={g.id} className="filtro-subgrupo">
                    <span className="filtro-subgrupo-titulo">{g.etiqueta}</span>
                    {opcionesDisponibles(g, grupos, subcategorias, 'todas').map((s) => (
                      <label key={s.valor} className="filtro-opcion subopcion">
                        <input
                          type="checkbox"
                          checked={subcategorias.includes(s.valor)}
                          onChange={() => alternarSubcategoria(s.valor)}
                        />
                        {s.etiqueta}
                      </label>
                    ))}
                  </div>
                ))}
              </div>
            )
          })}
          <div className="filtro-pie">
            <button
              type="button"
              className="boton-texto"
              onClick={() => onCambiar([], [])}
              disabled={total === 0}
            >
              Quitar todas
            </button>
            <button type="button" className="boton-texto" onClick={() => setAbierto(false)}>
              Listo
            </button>
          </div>
        </div>
      )}

      {total > 0 && (
        <ul className="chips" aria-label="Categorías seleccionadas">
          {categorias.map((c) => (
            <li key={`c-${c}`} className="chip">
              {etiquetaCategoria(c)}
              <button
                type="button"
                aria-label={`Quitar ${etiquetaCategoria(c)}`}
                onClick={() => alternarCategoria(c)}
              >
                ×
              </button>
            </li>
          ))}
          {subcategorias.map((s) => {
            const padre = categoriaDeSubcategoria(s)
            const texto = padre ? `${etiquetaCategoria(padre)} · ${etiquetaSubcategoria(s)}` : etiquetaSubcategoria(s)
            return (
              <li key={`s-${s}`} className="chip chip-sub">
                {texto}
                <button
                  type="button"
                  aria-label={`Quitar ${texto}`}
                  onClick={() => alternarSubcategoria(s)}
                >
                  ×
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
