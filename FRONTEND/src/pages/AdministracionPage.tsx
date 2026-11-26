import { useEffect, useState } from 'react'
import {
  eliminarSolicitud,
  listarTodasSolicitudes,
  TIPOS_SOLICITUD,
  type SolicitudAdmin,
  type TipoSolicitud,
} from '../api/solicitudes'
import '../administracion.css'

const FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' })

const ETIQUETAS_TIPO: Record<TipoSolicitud, string> = {
  poste: 'Poste',
  transformador: 'Transformador',
  gabinete: 'Gabinete',
  pozo: 'Pozo',
}


// Panel del administrador: revisa todas las solicitudes del sistema.
export default function AdministracionPage() {
  const [solicitudes, setSolicitudes] = useState<SolicitudAdmin[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filtroTipo, setFiltroTipo] = useState<TipoSolicitud | ''>('')
  const [confirmandoId, setConfirmandoId] = useState<number | null>(null)
  const [enCurso, setEnCurso] = useState<number | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [recargar, setRecargar] = useState(0)

  useEffect(() => {
    let vigente = true
    listarTodasSolicitudes()
      .then((datos) => {
        if (!vigente) return
        setSolicitudes(datos)
        setError(null)
      })
      .catch((err: Error) => {
        if (vigente) setError(err.message)
      })
    return () => {
      vigente = false
    }
  }, [recargar])

  const visibles = (solicitudes ?? []).filter((s) => filtroTipo === '' || s.tipoElemento === filtroTipo)

  async function eliminar(id: number) {
    setEnCurso(id)
    setAviso(null)
    try {
      await eliminarSolicitud(id)
      setConfirmandoId(null)
      setAviso(`Solicitud #${id} eliminada.`)
      // Al eliminarla, la anterior del mismo tipo pasa a ser la más reciente: se vuelve a consultar.
      setRecargar((n) => n + 1)
    } catch (err) {
      setAviso(err instanceof Error ? err.message : 'No se pudo eliminar la solicitud.')
    } finally {
      setEnCurso(null)
    }
  }

  return (
    <section className="administracion">
      <header className="administracion-encabezado">
        <div>
          <h2>Panel de administración</h2>
          <p>Todas las solicitudes del sistema. Solo puedes eliminar la más reciente de cada tipo de material.</p>
        </div>
        <label className="admin-filtro">
          Tipo de material
          <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value as TipoSolicitud | '')}>
            <option value="">Todos</option>
            {TIPOS_SOLICITUD.map((t) => (
              <option key={t} value={t}>{ETIQUETAS_TIPO[t]}</option>
            ))}
          </select>
        </label>
      </header>

      {aviso && <p className="mensaje aviso" role="status">{aviso}</p>}
      {error && <p className="mensaje error" role="alert">{error}</p>}
      {!error && solicitudes === null && <p className="vacio-texto">Cargando…</p>}
      {/* La tabla siempre se muestra con sus columnas, aunque no haya solicitudes. */}
      <div className="tabla-admin">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Solicitante</th>
                <th>Elemento</th>
                <th className="numero">Cant.</th>
                <th>Destino</th>
                <th>Destino y ubicación</th>
                <th>Eliminar</th>
              </tr>
            </thead>
            <tbody>
              {solicitudes === null && (
                <tr><td colSpan={7} className="vacio-texto">Cargando…</td></tr>
              )}
              {solicitudes !== null && visibles.length === 0 && (
                <tr><td colSpan={7} className="vacio-texto">No hay solicitudes para mostrar.</td></tr>
              )}
              {visibles.map((s) => (
                <tr key={s.id} className={s.puedeEliminar ? 'eliminable' : ''}>
                  <td>{FECHA.format(new Date(s.creadoEn))}</td>
                  <td className="correo">{s.solicitante}</td>
                  <td>{ETIQUETAS_TIPO[s.tipoElemento]}</td>
                  <td className="numero">{s.cantidad}</td>
                  <td>
                    <strong>{s.destino}</strong>
                    <div className="sub">{s.ubicacion ?? 'Por marcar en el mapa'}</div>
                  </td>
                  <td className="acciones">
                    {!s.puedeEliminar && <span className="sub">Solo la más reciente del tipo</span>}
                    {s.puedeEliminar && confirmandoId !== s.id && (
                      <button
                        type="button"
                        className="boton-eliminar"
                        onClick={() => setConfirmandoId(s.id)}
                        disabled={enCurso !== null}
                      >
                        Eliminar
                      </button>
                    )}
                    {s.puedeEliminar && confirmandoId === s.id && (
                      <div className="confirmacion">
                        <span>¿Eliminar esta solicitud?</span>
                        <div className="botones">
                          <button
                            type="button"
                            className="boton-eliminar"
                            onClick={() => eliminar(s.id)}
                            disabled={enCurso !== null}
                          >
                            {enCurso === s.id ? 'Eliminando…' : 'Sí, eliminar'}
                          </button>
                          <button
                            type="button"
                            className="boton-texto"
                            onClick={() => setConfirmandoId(null)}
                            disabled={enCurso !== null}
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
    </section>
  )
}
