import type { AreaDeTrabajo } from './solicitudes'

// Filtro de la vista "Visualizar áreas de trabajo". Las fechas y el usuario funcionan por separado o juntos: un campo
// vacío no filtra, y con varios se muestran solo las áreas que cumplen todos.
export interface FiltroAreas {
  // Fechas en el formato de los campos de fecha (AAAA-MM-DD), incluyendo el día indicado. Vacío: sin límite.
  desde: string
  hasta: string
  // Correo de la cuenta que solicitó el área. Vacío: todos los usuarios.
  usuario: string
}

export const SIN_FILTRO: FiltroAreas = { desde: '', hasta: '', usuario: '' }

export function hayFiltro(filtro: FiltroAreas): boolean {
  return filtro.desde !== '' || filtro.hasta !== '' || filtro.usuario !== ''
}

// "Desde" posterior a "Hasta": ninguna fecha cumpliría las dos.
export function rangoInvalido(filtro: FiltroAreas): boolean {
  return filtro.desde !== '' && filtro.hasta !== '' && filtro.desde > filtro.hasta
}

// Día en que se creó el área, en la hora del equipo (la misma que se muestra), como AAAA-MM-DD.
export function diaDeCreacion(creadoEn: string): string {
  const fecha = new Date(creadoEn)
  const mes = String(fecha.getMonth() + 1).padStart(2, '0')
  const dia = String(fecha.getDate()).padStart(2, '0')
  return `${fecha.getFullYear()}-${mes}-${dia}`
}

export function filtrarAreas(areas: AreaDeTrabajo[], filtro: FiltroAreas): AreaDeTrabajo[] {
  if (!hayFiltro(filtro)) return areas
  return areas.filter((area) => {
    const dia = diaDeCreacion(area.creadoEn)
    if (filtro.desde && dia < filtro.desde) return false
    if (filtro.hasta && dia > filtro.hasta) return false
    if (filtro.usuario && area.solicitante !== filtro.usuario) return false
    return true
  })
}

export interface OpcionUsuario {
  correo: string
  etiqueta: string
}

// Usuarios que tienen áreas, para elegir en el filtro, ordenados por nombre. Un usuario sale una sola vez, con el nombre
// de su área más reciente (las áreas llegan de la más reciente a la más antigua).
export function usuariosDeAreas(areas: AreaDeTrabajo[]): OpcionUsuario[] {
  const porCorreo = new Map<string, OpcionUsuario>()
  for (const area of areas) {
    if (porCorreo.has(area.solicitante)) continue
    const etiqueta = area.nombreSolicitante ? `${area.nombreSolicitante} (${area.solicitante})` : area.solicitante
    porCorreo.set(area.solicitante, { correo: area.solicitante, etiqueta })
  }
  return [...porCorreo.values()].sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es'))
}
