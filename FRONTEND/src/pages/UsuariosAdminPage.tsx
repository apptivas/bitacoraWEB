import { useEffect, useState } from 'react'
import '../administracion.css'
import {
  cambiarHabilitadaCuenta,
  cambiarRolCuenta,
  listarCuentas,
  restablecerClaveCuenta,
  type ClaveRestablecida,
  type CuentaUsuario,
  type EstadoCuenta,
} from '../api/usuarios'

const FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium' })

const ETIQUETA_ESTADO: Record<EstadoCuenta, string> = {
  activa: 'Activa',
  deshabilitada: 'Deshabilitada',
  pendiente: 'Pendiente de activación',
}

// Gestión de cuentas: ayudar a un usuario a recuperar su contraseña, deshabilitar o habilitar una cuenta, y dar o quitar el rol
// de administrador.
export default function UsuariosAdminPage() {
  const [cuentas, setCuentas] = useState<CuentaUsuario[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [enCurso, setEnCurso] = useState<string | null>(null)
  const [aviso, setAviso] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null)
  const [recargar, setRecargar] = useState(0)
  const [restablecida, setRestablecida] = useState<ClaveRestablecida | null>(null)
  const [copiada, setCopiada] = useState(false)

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

  async function restablecerClave(cuenta: CuentaUsuario) {
    if (
      !window.confirm(
        `¿Restablecer la contraseña de ${cuenta.correo}? Se genera una contraseña temporal, se envía a su correo y la anterior deja de servir.`,
      )
    ) {
      return
    }
    setEnCurso(cuenta.correo)
    setAviso(null)
    setRestablecida(null)
    setCopiada(false)
    try {
      setRestablecida(await restablecerClaveCuenta(cuenta.correo))
    } catch (err) {
      setAviso({ tipo: 'error', texto: err instanceof Error ? err.message : 'No se pudo restablecer la contraseña.' })
    } finally {
      setEnCurso(null)
    }
  }

  async function copiarClave() {
    if (!restablecida) return
    try {
      await navigator.clipboard.writeText(restablecida.claveTemporal)
      setCopiada(true)
    } catch {
      // Sin permiso para el portapapeles: la clave queda seleccionable en pantalla.
    }
  }

  return (
    <section className="administracion">
      <header className="administracion-encabezado">
        <div>
          <h2>Administradores y cuentas</h2>
          <p>
            Los administradores pueden ayudar a un usuario a recuperar su contraseña y deshabilitar o habilitar cuentas. Solo el administrador principal
            puede dar o quitar el rol de administrador y deshabilitar a otro administrador. La cuenta principal siempre es
            administradora y no se puede cambiar ni deshabilitar.
          </p>
        </div>
      </header>

      {restablecida && (
        <div className="clave-temporal" role="status" aria-label="Contraseña temporal">
          <strong>Contraseña temporal de {restablecida.correo}</strong>
          <div className="clave-temporal-fila">
            <code data-clave-temporal>{restablecida.claveTemporal}</code>
            <button type="button" className="boton-secundario" onClick={copiarClave}>
              {copiada ? 'Copiada' : 'Copiar'}
            </button>
            <button type="button" className="boton-secundario" onClick={() => setRestablecida(null)}>
              Cerrar
            </button>
          </div>
          <p className="sub">
            {restablecida.correoEnviado
              ? 'También se envió a su correo. '
              : 'No se pudo enviar el correo: entrégasela por otro medio. '}
            Se muestra solo ahora. Para elegir una propia, el usuario usa "¿Olvidaste tu contraseña?" al iniciar sesión.
          </p>
        </div>
      )}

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
                        {c.puedeRestablecerClave && (
                          <button
                            type="button"
                            className="boton-aprobar"
                            onClick={() => restablecerClave(c)}
                            disabled={enCurso !== null}
                          >
                            {enCurso === c.correo ? 'Restableciendo…' : 'Restablecer contraseña'}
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
                        {!c.puedeCambiarRol && !c.puedeDeshabilitar && !c.puedeRestablecerClave && (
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
