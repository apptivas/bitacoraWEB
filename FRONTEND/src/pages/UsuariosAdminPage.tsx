import { useEffect, useState, type FormEvent } from 'react'
import '../administracion.css'
import {
  cambiarHabilitadaCuenta,
  cambiarRolCuenta,
  crearCuentaUsuario,
  listarCuentas,
  type CuentaUsuario,
  type EstadoCuenta,
} from '../api/usuarios'

const FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium' })

const ETIQUETA_ESTADO: Record<EstadoCuenta, string> = {
  activa: 'Activa',
  deshabilitada: 'Deshabilitada',
  pendiente: 'Pendiente de activación',
}

// Gestión de cuentas: crear un usuario, deshabilitar o habilitar una cuenta, y dar o quitar el rol de administrador.
export default function UsuariosAdminPage() {
  const [cuentas, setCuentas] = useState<CuentaUsuario[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [enCurso, setEnCurso] = useState<string | null>(null)
  const [aviso, setAviso] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null)
  const [recargar, setRecargar] = useState(0)
  const [correoNuevo, setCorreoNuevo] = useState('')
  const [creando, setCreando] = useState(false)

  useEffect(() => {
    let vigente = true
    listarCuentas()
      .then((datos) => {
        if (!vigente) return
        setCuentas(datos)
        setError(null)
      })
      .catch((err: Error) => {
        if (vigente) setError(err.message)
      })
    return () => {
      vigente = false
    }
  }, [recargar])

  async function cambiar(cuenta: CuentaUsuario) {
    const nuevoRol = cuenta.rol === 'admin' ? 'usuario' : 'admin'
    setEnCurso(cuenta.correo)
    setAviso(null)
    try {
      await cambiarRolCuenta(cuenta.correo, nuevoRol)
      setAviso({
        tipo: 'exito',
        texto: nuevoRol === 'admin' ? `${cuenta.correo} ahora es administrador.` : `${cuenta.correo} ya no es administrador.`,
      })
      setRecargar((n) => n + 1)
    } catch (err) {
      setAviso({ tipo: 'error', texto: err instanceof Error ? err.message : 'No se pudo cambiar el rol.' })
    } finally {
      setEnCurso(null)
    }
  }

  async function deshabilitarOHabilitar(cuenta: CuentaUsuario) {
    const habilitar = cuenta.estado === 'deshabilitada'
    if (
      !habilitar &&
      !window.confirm(
        `¿Deshabilitar la cuenta ${cuenta.correo}? No podrá ingresar y su sesión abierta se cerrará. Podrás habilitarla de nuevo cuando quieras.`,
      )
    ) {
      return
    }
    setEnCurso(cuenta.correo)
    setAviso(null)
    try {
      await cambiarHabilitadaCuenta(cuenta.correo, habilitar)
      setAviso({
        tipo: 'exito',
        texto: habilitar ? `La cuenta ${cuenta.correo} se habilitó.` : `La cuenta ${cuenta.correo} se deshabilitó.`,
      })
      setRecargar((n) => n + 1)
    } catch (err) {
      setAviso({ tipo: 'error', texto: err instanceof Error ? err.message : 'No se pudo cambiar el estado de la cuenta.' })
    } finally {
      setEnCurso(null)
    }
  }

  async function crear(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const correo = correoNuevo.trim()
    if (!correo) {
      setAviso({ tipo: 'error', texto: 'Escribe el correo del nuevo usuario.' })
      return
    }
    setCreando(true)
    setAviso(null)
    try {
      const creada = await crearCuentaUsuario(correo)
      setAviso({
        tipo: 'exito',
        texto: creada.invitacionEnviada
          ? `Se creó la cuenta de ${creada.correo}. Se le envió un correo con los pasos para activarla.`
          : `Se creó la cuenta de ${creada.correo}, pero no se pudo enviar el correo. Avísale que la active desde "Crear cuenta".`,
      })
      setCorreoNuevo('')
      setRecargar((n) => n + 1)
    } catch (err) {
      setAviso({ tipo: 'error', texto: err instanceof Error ? err.message : 'No se pudo crear la cuenta.' })
    } finally {
      setCreando(false)
    }
  }

  return (
    <section className="administracion">
      <header className="administracion-encabezado">
        <div>
          <h2>Administradores y cuentas</h2>
          <p>
            Los administradores pueden crear usuarios y deshabilitar o habilitar cuentas. Solo el administrador principal
            puede dar o quitar el rol de administrador y deshabilitar a otro administrador. La cuenta principal siempre es
            administradora y no se puede cambiar ni deshabilitar.
          </p>
        </div>
      </header>

      <form className="tabla-admin cuenta-nueva" aria-label="Crear usuario" onSubmit={crear} noValidate>
        <strong>Crear usuario</strong>
        <div className="cuenta-nueva-campos">
          <label>
            Correo del nuevo usuario
            <input
              type="email"
              autoComplete="off"
              placeholder="nombre@elecgalapagos.com.ec"
              value={correoNuevo}
              onChange={(e) => setCorreoNuevo(e.target.value)}
              maxLength={255}
              required
            />
          </label>
          <button type="submit" className="boton-principal" disabled={creando}>
            {creando ? 'Creando…' : 'Crear usuario'}
          </button>
        </div>
        <p className="sub">
          La cuenta queda pendiente de activación: se le envía un correo y el usuario la activa desde "Crear cuenta", con un
          código que recibe en ese correo, para elegir su contraseña.
        </p>
      </form>

      {aviso && (
        <p className={`mensaje ${aviso.tipo === 'error' ? 'error' : 'aviso'}`} role={aviso.tipo === 'error' ? 'alert' : 'status'}>
          {aviso.texto}
        </p>
      )}
      {error && <p className="mensaje error" role="alert">{error}</p>}
      {!error && cuentas === null && <p className="vacio-texto">Cargando…</p>}

      {cuentas && cuentas.length > 0 && (
        <div className="tabla-admin">
          <table>
            <thead>
              <tr>
                <th>Correo</th>
                <th>Rol</th>
                <th>Estado</th>
                <th>Registrada</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              {cuentas.map((c) => (
                <tr key={c.correo}>
                  <td className="correo">
                    {c.correo}
                    {c.esPrincipal && <div className="sub">Administrador principal</div>}
                  </td>
                  <td>
                    <span className={`estado ${c.rol === 'admin' ? 'estado-en-uso' : 'estado-disponible'}`}>
                      {c.rol === 'admin' ? 'Administrador' : 'Usuario'}
                    </span>
                  </td>
                  <td>
                    <span className={`estado-cuenta ${c.estado}`}>{ETIQUETA_ESTADO[c.estado]}</span>
                  </td>
                  <td>{FECHA.format(new Date(c.creadoEn))}</td>
                  <td className="acciones">
                    <div className="acciones-cuenta">
                    {c.esPrincipal ? (
                      <span className="sub">No se puede cambiar</span>
                    ) : (
                      <>
                        {c.puedeCambiarRol && (
                          <button
                            type="button"
                            className={c.rol === 'admin' ? 'boton-eliminar' : 'boton-aprobar'}
                            onClick={() => cambiar(c)}
                            disabled={enCurso !== null}
                          >
                            {enCurso === c.correo ? 'Guardando…' : c.rol === 'admin' ? 'Quitar administrador' : 'Hacer administrador'}
                          </button>
                        )}
                        {c.puedeDeshabilitar && (
                          <button
                            type="button"
                            className={c.estado === 'deshabilitada' ? 'boton-aprobar' : 'boton-eliminar'}
                            onClick={() => deshabilitarOHabilitar(c)}
                            disabled={enCurso !== null}
                          >
                            {c.estado === 'deshabilitada' ? 'Habilitar cuenta' : 'Deshabilitar cuenta'}
                          </button>
                        )}
                        {!c.puedeCambiarRol && !c.puedeDeshabilitar && (
                          <span className="sub">Solo el administrador principal</span>
                        )}
                      </>
                    )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
