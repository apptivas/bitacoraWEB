import { useState, type FormEvent } from 'react'
import { restablecerClave, solicitarRecuperacion } from '../api/auth'

const LONGITUD_MINIMA_CLAVE = 8

interface Props {
  correoInicial: string
  // Vuelve a "Iniciar sesión". Con un aviso y el correo cuando la contraseña ya se cambió.
  onVolver: (aviso?: string, correo?: string) => void
}

// Recuperar la contraseña en dos pasos: se pide un código de 6 dígitos al correo y con él se elige la contraseña nueva.
export default function RecuperarClave({ correoInicial, onVolver }: Props) {
  const [paso, setPaso] = useState<'correo' | 'codigo'>('correo')
  const [correo, setCorreo] = useState(correoInicial)
  const [codigo, setCodigo] = useState('')
  const [clave, setClave] = useState('')
  const [repetida, setRepetida] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)

  async function pedirCodigo(evento?: FormEvent<HTMLFormElement>) {
    evento?.preventDefault()
    setError(null)
    setAviso(null)
    if (!correo.trim()) {
      setError('Escribe el correo de tu cuenta.')
      return
    }
    setCargando(true)
    try {
      const respuesta = await solicitarRecuperacion(correo.trim())
      setAviso(respuesta.mensaje)
      setPaso('codigo')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error inesperado.')
    } finally {
      setCargando(false)
    }
  }

  async function cambiarClave(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setError(null)
    setAviso(null)
    if (!/^\d{6}$/.test(codigo.trim())) {
      setError('El código tiene 6 dígitos.')
      return
    }
    if (clave.length < LONGITUD_MINIMA_CLAVE) {
      setError(`La contraseña debe tener al menos ${LONGITUD_MINIMA_CLAVE} caracteres.`)
      return
    }
    if (clave !== repetida) {
      setError('Las contraseñas no coinciden.')
      return
    }
    setCargando(true)
    try {
      const respuesta = await restablecerClave(correo.trim(), codigo.trim(), clave)
      onVolver(respuesta.mensaje, correo.trim())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error inesperado.')
    } finally {
      setCargando(false)
    }
  }

  return (
    <div className="formulario recuperar-clave">
      <h2 className="recuperar-titulo">Recuperar contraseña</h2>

      {paso === 'correo' ? (
        <form onSubmit={pedirCodigo} className="recuperar-pasos" noValidate>
          <p className="recuperar-ayuda">
            Escribe el correo de tu cuenta y te enviaremos un código de 6 dígitos para elegir una contraseña nueva.
          </p>
          <label>
            Correo de tu cuenta
            <input
              type="email"
              autoComplete="username"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              required
            />
          </label>

          {error && <p className="mensaje error" role="alert">{error}</p>}

          <button type="submit" className="boton-principal" disabled={cargando}>
            {cargando ? 'Enviando…' : 'Enviar código'}
          </button>
        </form>
      ) : (
        <form onSubmit={cambiarClave} className="recuperar-pasos" noValidate>
          {aviso && <p className="mensaje aviso" role="status">{aviso}</p>}
          <p className="recuperar-ayuda">
            Revisa el correo <strong>{correo.trim()}</strong>, escribe el código y elige tu contraseña nueva.
          </p>

          <label>
            Código de 6 dígitos
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="123456"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
              required
            />
          </label>

          <label>
            Nueva contraseña
            <input
              type="password"
              autoComplete="new-password"
              placeholder="Mínimo 8 caracteres"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              required
            />
          </label>

          <label>
            Repite la nueva contraseña
            <input
              type="password"
              autoComplete="new-password"
              value={repetida}
              onChange={(e) => setRepetida(e.target.value)}
              required
            />
          </label>

          {error && <p className="mensaje error" role="alert">{error}</p>}

          <button type="submit" className="boton-principal" disabled={cargando}>
            {cargando ? 'Guardando…' : 'Cambiar contraseña'}
          </button>

          <button type="button" className="enlace" disabled={cargando} onClick={() => void pedirCodigo()}>
            Enviar otro código
          </button>
          <button
            type="button"
            className="enlace"
            onClick={() => {
              setPaso('correo')
              setError(null)
              setAviso(null)
            }}
          >
            Usar otro correo
          </button>
        </form>
      )}

      <button type="button" className="enlace" onClick={() => onVolver()}>
        Volver a iniciar sesión
      </button>
    </div>
  )
}
