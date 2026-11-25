import { useEffect, useState } from 'react'
import '../administracion.css'
import {
  aprobarSolicitud,
  listarTodasSolicitudes,
  rechazarSolicitud,
  type Solicitud,
} from '../api/solicitudes'

type Filtro = 'todas' | 'pendiente' | 'aprobada' | 'rechazada'

const FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' })

const ETIQUETAS_ESTADO: Record<string, string> = {
  pendiente: 'Pendiente',
  aprobada: 'Aprobada',
  rechazada: 'Rechazada',
}

// Vista del administrador: revisa todas las solicitudes y las aprueba o rechaza.
export default function AdministracionSolicitudes() {
  const [solicitudes, setSolicitudes] = useState<Solicitud[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<Filtro>('pendiente')
  const [enCurso, setEnCurso] = useState<number | null>(null)
  const [rechazandoId, setRechazandoId] = useState<number | null>(null)
  const [motivo, setMotivo] = useState('')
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

  const visibles = (solicitudes ?? []).filter((s) => filtro === 'todas' || s.estado === filtro)

  function reemplazar(actualizada: Solicitud) {
    setSolicitudes((lista) => lista?.map((s) => (s.id === actualizada.id ? actualizada : s)) ?? null)
  }

  async function aprobar(id: number) {
    setEnCurso(id)
    setAviso(null)
    try {
      const actualizada = await aprobarSolicitud(id)
      reemplazar(actualizada)
      setAviso(`Solicitud #${id} aprobada. Se envió el aviso al solicitante.`)
    } catch (err) {
      setAviso(err instanceof Error ? err.message : 'No se pudo aprobar la solicitud.')
      setRecargar((n) => n + 1)
    } finally {
      setEnCurso(null)
    }
  }

  async function confirmarRechazo(id: number) {
    if (!motivo.trim()) {
      setAviso('Escribe el motivo del rechazo para avisar al solicitante.')
      return
    }
    setEnCurso(id)
    setAviso(null)
    try {
      const actualizada = await rechazarSolicitud(id, motivo.trim())
      reemplazar(actualizada)
      setRechazandoId(null)
      setMotivo('')
      setAviso(`Solicitud #${id} rechazada. Se envió el motivo al solicitante.`)
    } catch (err) {
      setAviso(err instanceof Error ? err.message : 'No se pudo rechazar la solicitud.')
      setRecargar((n) => n + 1)
    } finally {
      setEnCurso(null)
    }
  }

  return (
    <div className="tarjeta-lista admin">
      <div className="admin-encabezado">
        <h3>Administración de solicitudes</h3>
        <label className="admin-filtro">
          Mostrar
          <select value={filtro} onChange={(e) => setFiltro(e.target.value as Filtro)}>
            <option value="pendiente">Pendientes</option>
            <option value="aprobada">Aprobadas</option>
            <option value="rechazada">Rechazadas</option>
            <option value="todas">Todas</option>
          </select>
        </label>
      </div>

      {aviso && <p className="mensaje aviso" role="status">{aviso}</p>}
      {error && <p className="mensaje error" role="alert">{error}</p>}
      {!error && solicitudes === null && <p className="vacio-texto">Cargando…</p>}
      {solicitudes && visibles.length === 0 && (
        <p className="vacio-texto">No hay solicitudes en esta vista.</p>
      )}

      {visibles.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Solicitante</th>
              <th>Elemento</th>
              <th className="numero">Cant.</th>
              <th>Destino</th>
              <th>Proyecto y ubicación</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((s) => (
              <FilaSolicitud
                key={s.id}
                solicitud={s}
                enCurso={enCurso === s.id}
                rechazando={rechazandoId === s.id}
                motivo={motivo}
                onAprobar={() => aprobar(s.id)}
                onIniciarRechazo={() => {
                  setMotivo('')
                  setRechazandoId(s.id)
                }}
                onCancelarRechazo={() => setRechazandoId(null)}
                onMotivo={setMotivo}
                onConfirmarRechazo={() => confirmarRechazo(s.id)}
              />
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

interface FilaProps {
  solicitud: Solicitud
  enCurso: boolean
  rechazando: boolean
  motivo: string
  onAprobar: () => void
  onIniciarRechazo: () => void
  onCancelarRechazo: () => void
  onMotivo: (texto: string) => void
  onConfirmarRechazo: () => void
}

function FilaSolicitud({
  solicitud: s,
  enCurso,
  rechazando,
  motivo,
  onAprobar,
  onIniciarRechazo,
  onCancelarRechazo,
  onMotivo,
  onConfirmarRechazo,
}: FilaProps) {
  const pendiente = s.estado === 'pendiente'

  return (
    <tr>
      <td>{FECHA.format(new Date(s.creadoEn))}</td>
      <td className="correo">{s.solicitante}</td>
      <td>{s.tipoElemento}</td>
      <td className="numero">{s.cantidad}</td>
      <td>{s.destino}</td>
      <td>
        <strong>{s.proyecto}</strong>
        <div className="sub">{s.ubicacion}</div>
        {s.observaciones && <div className="sub">Obs.: {s.observaciones}</div>}
      </td>
      <td>
        <span className={`estado estado-${s.estado}`}>{ETIQUETAS_ESTADO[s.estado] ?? s.estado}</span>
      </td>
      <td className="acciones">
        {!pendiente && <span className="sub">Procesada</span>}
        {pendiente && !rechazando && (
          <div className="botones">
            <button type="button" className="boton-aprobar" onClick={onAprobar} disabled={enCurso}>
              {enCurso ? 'Procesando…' : 'Aprobar'}
            </button>
            <button type="button" className="boton-rechazar" onClick={onIniciarRechazo} disabled={enCurso}>
              Rechazar
            </button>
          </div>
        )}
        {pendiente && rechazando && (
          <div className="rechazo">
            <textarea
              rows={3}
              placeholder="Motivo del rechazo (se envía al solicitante)"
              value={motivo}
              onChange={(e) => onMotivo(e.target.value)}
              autoFocus
            />
            <div className="botones">
              <button type="button" className="boton-rechazar" onClick={onConfirmarRechazo} disabled={enCurso}>
                {enCurso ? 'Enviando…' : 'Confirmar rechazo'}
              </button>
              <button type="button" className="boton-texto" onClick={onCancelarRechazo} disabled={enCurso}>
                Cancelar
              </button>
            </div>
          </div>
        )}
      </td>
    </tr>
  )
}
