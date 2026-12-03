import { useMemo } from 'react'
import { hayFiltro, rangoInvalido, SIN_FILTRO, usuariosDeAreas, type FiltroAreas } from '../api/filtroAreas'
import type { AreaDeTrabajo } from '../api/solicitudes'

interface Props {
  // Todas las áreas del sistema (el filtro elige entre ellas).
  areas: AreaDeTrabajo[]
  filtro: FiltroAreas
  onCambiar: (filtro: FiltroAreas) => void
  // Cuántas áreas cumplen el filtro y se ven en el mapa.
  mostradas: number
}

// Filtro de la vista de áreas de trabajo, en la parte superior central del mapa: por fechas, por usuario, o por ambos.
export default function FiltroAreasBarra({ areas, filtro, onCambiar, mostradas }: Props) {
  const usuarios = useMemo(() => usuariosDeAreas(areas), [areas])
  const invalido = rangoInvalido(filtro)

  return (
    <form className="filtro-areas" aria-label="Filtrar áreas de trabajo" onSubmit={(e) => e.preventDefault()}>
      <div className="filtro-areas-campos">
        <label>
          Desde
          <input
            type="date"
            value={filtro.desde}
            max={filtro.hasta || undefined}
            onChange={(e) => onCambiar({ ...filtro, desde: e.target.value })}
          />
        </label>

        <label>
          Hasta
          <input
            type="date"
            value={filtro.hasta}
            min={filtro.desde || undefined}
            onChange={(e) => onCambiar({ ...filtro, hasta: e.target.value })}
          />
        </label>

        <label className="filtro-areas-usuario">
          Usuario
          <select value={filtro.usuario} onChange={(e) => onCambiar({ ...filtro, usuario: e.target.value })}>
            <option value="">Todos los usuarios</option>
            {usuarios.map((usuario) => (
              <option key={usuario.correo} value={usuario.correo}>
                {usuario.etiqueta}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className="boton-contorno filtro-areas-limpiar"
          aria-label="Limpiar filtros"
          disabled={!hayFiltro(filtro)}
          onClick={() => onCambiar(SIN_FILTRO)}
        >
          Limpiar
        </button>
      </div>

      {invalido && (
        <p className="filtro-areas-error" role="alert">
          La fecha «Desde» no puede ser posterior a «Hasta».
        </p>
      )}

      <span className="filtro-areas-conteo" role="status">
        Mostrando {mostradas} de {areas.length} {areas.length === 1 ? 'área' : 'áreas'}
      </span>
    </form>
  )
}
