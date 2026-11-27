import { useEffect, useState } from 'react'
import '../administracion.css'
import { cambiarRolCuenta, listarCuentas, type CuentaUsuario } from '../api/usuarios'

const FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium' })

// Gestión de cuentas: el administrador puede dar o quitar el rol de administrador.
export default function UsuariosAdminPage() {
  const [cuentas, setCuentas] = useState<CuentaUsuario[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [enCurso, setEnCurso] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [recargar, setRecargar] = useState(0)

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
      setAviso(
        nuevoRol === 'admin'
          ? `${cuenta.correo} ahora es administrador.`
          : `${cuenta.correo} ya no es administrador.`,
      )
      setRecargar((n) => n + 1)
    } catch (err) {
      setAviso(err instanceof Error ? err.message : 'No se pudo cambiar el rol.')
    } finally {
      setEnCurso(null)
    }
  }

  return (
    <section className="administracion">
      <header className="administracion-encabezado">
        <div>
          <h2>Administradores y cuentas</h2>
          <p>
            Los administradores pueden ver el panel de solicitudes y las cuentas.
            Solo el administrador principal puede dar o quitar el rol de administrador.
            La cuenta principal siempre es administradora y no se puede cambiar.
          </p>
        </div>
      </header>

      {aviso && <p className="mensaje aviso" role="status">{aviso}</p>}
      {error && <p className="mensaje error" role="alert">{error}</p>}
      {!error && cuentas === null && <p className="vacio-texto">Cargando…</p>}

      {cuentas && cuentas.length > 0 && (
        <div className="tabla-admin">
          <table>
            <thead>
              <tr>
                <th>Correo</th>
                <th>Rol</th>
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
                  <td>{FECHA.format(new Date(c.creadoEn))}</td>
                  <td className="acciones">
                    {c.esPrincipal ? (
                      <span className="sub">No se puede cambiar</span>
                    ) : !c.puedeCambiarRol ? (
                      <span className="sub">Solo el administrador principal</span>
                    ) : (
                      <button
                        type="button"
                        className={c.rol === 'admin' ? 'boton-eliminar' : 'boton-aprobar'}
                        onClick={() => cambiar(c)}
                        disabled={enCurso !== null}
                      >
                        {enCurso === c.correo
                          ? 'Guardando…'
                          : c.rol === 'admin'
                            ? 'Quitar administrador'
                            : 'Hacer administrador'}
                      </button>
                    )}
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
