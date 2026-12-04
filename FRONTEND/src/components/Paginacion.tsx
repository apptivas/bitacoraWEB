import { IconoFlecha } from './Iconos'
import { POR_PAGINA, paginasVisibles } from '../api/paginacion'
import '../paginacion.css'

interface Props {
  pagina: number
  totalElementos: number
  onCambiar: (pagina: number) => void
  // Nombre accesible de la navegación y palabra para contar los elementos.
  etiqueta: string
  elementos: string
}

// Pie de una lista paginada: "Mostrando 1–10 de 25" y los botones para pasar de página. Sin elementos no se dibuja
// y con una sola página solo queda el resumen.
export default function Paginacion({ pagina, totalElementos, onCambiar, etiqueta, elementos }: Props) {
  if (totalElementos === 0) return null
  const totalPaginas = Math.max(1, Math.ceil(totalElementos / POR_PAGINA))
  const desde = (pagina - 1) * POR_PAGINA + 1
  const hasta = Math.min(pagina * POR_PAGINA, totalElementos)

  return (
    <nav className="paginacion" aria-label={etiqueta}>
      <p className="paginacion-resumen" aria-live="polite">
        Mostrando {desde}–{hasta} de {totalElementos} {elementos}
      </p>
      {totalPaginas > 1 && (
        <div className="paginacion-botones">
          <button type="button" className="paginacion-boton" disabled={pagina === 1} onClick={() => onCambiar(pagina - 1)}>
            <IconoFlecha tamano={16} className="paginacion-anterior" />
            Anterior
          </button>
          {paginasVisibles(pagina, totalPaginas).map((p, i) =>
            p === '…' ? (
              <span key={`puntos-${i}`} className="paginacion-puntos" aria-hidden="true">…</span>
            ) : (
              <button
                key={p}
                type="button"
                className={`paginacion-boton paginacion-numero ${p === pagina ? 'activa' : ''}`}
                aria-label={`Página ${p}`}
                aria-current={p === pagina ? 'page' : undefined}
                onClick={() => onCambiar(p)}
              >
                {p}
              </button>
            ),
          )}
          <button type="button" className="paginacion-boton" disabled={pagina === totalPaginas} onClick={() => onCambiar(pagina + 1)}>
            Siguiente
            <IconoFlecha tamano={16} className="paginacion-siguiente" />
          </button>
        </div>
      )}
    </nav>
  )
}
