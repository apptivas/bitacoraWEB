import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  iniciarSesion,
  obtenerConfiguracionAcceso,
  registrarCuenta,
  type ConfiguracionAcceso,
  type RespuestaSesion,
} from '../api/auth'
import { cargarTurnstile } from '../api/turnstile'
import RecuperarClave from '../components/RecuperarClave'

const DOMINIO = '@elecgalapagos.com.ec'

type Modo = 'ingresar' | 'crear' | 'recuperar'

interface Props {
  onSesionIniciada: (respuesta: RespuestaSesion) => void
}

export default function LoginPage({ onSesionIniciada }: Props) {
  const [modo, setModo] = useState<Modo>('ingresar')
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [configuracion, setConfiguracion] = useState<ConfiguracionAcceso | null>(null)
  const [tokenHumano, setTokenHumano] = useState<string | null>(null)
  const contenedorTurnstile = useRef<HTMLDivElement>(null)
  const widgetId = useRef<string | null>(null)

  // Hasta conocer la configuración se asume la restricción de dominio (lo más seguro).
  const restringido = configuracion?.dominioRestringido ?? true
  const claveTurnstile = configuracion?.turnstileSiteKey ?? ''
  const esCrear = modo === 'crear'

  useEffect(() => {
    let vigente = true
    obtenerConfiguracionAcceso()
      .then((c) => {
        if (vigente) setConfiguracion(c)
      })
      .catch(() => undefined)
    return () => {
      vigente = false
    }
  }, [])

  // El widget solo existe en la pestaña "Crear cuenta".
  useEffect(() => {
    const contenedor = contenedorTurnstile.current
    if (!esCrear || !claveTurnstile || !contenedor) return

    let vigente = true
    cargarTurnstile()
      .then((turnstile) => {
        if (!vigente) return
        widgetId.current = turnstile.render(contenedor, {
          sitekey: claveTurnstile,
          theme: 'light',
          callback: (token) => setTokenHumano(token),
          'expired-callback': () => setTokenHumano(null),
          'error-callback': () => setTokenHumano(null),
        })
      })
      .catch((err: Error) => {
        if (vigente) setError(err.message)
      })

    return () => {
      vigente = false
      setTokenHumano(null)
      if (widgetId.current && window.turnstile) {
        window.turnstile.remove(widgetId.current)
      }
      widgetId.current = null
    }
  }, [esCrear, claveTurnstile])

  function cambiarModo(nuevo: Modo) {
    setModo(nuevo)
    setError(null)
    setAviso(null)
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setError(null)
    setAviso(null)

    const correoLimpio = correo.trim()
    if (esCrear && restringido && !correoLimpio.toLowerCase().endsWith(DOMINIO)) {
      setError(`El correo debe terminar en ${DOMINIO}.`)
      return
    }
    if (esCrear && !claveTurnstile) {
      setError('La verificación de seguridad no está configurada en el servidor.')
      return
    }
    if (esCrear && !tokenHumano) {
      setError('Completa la verificación de seguridad antes de crear la cuenta.')
      return
    }

    setCargando(true)
    try {
      const respuesta = esCrear
        ? await registrarCuenta(correoLimpio, clave, tokenHumano ?? '')
        : await iniciarSesion(correoLimpio, clave)
      onSesionIniciada(respuesta)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error inesperado.')
      // Cada token de Turnstile sirve una sola vez: tras un intento fallido hay que resolver otro.
      if (esCrear) {
        setTokenHumano(null)
        if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current)
      }
    } finally {
      setCargando(false)
    }
  }

  return (
    <main className="pagina-login">
      <section className="tarjeta" aria-labelledby="titulo-login">
        <header className="cabecera">
          <span className="sello" aria-hidden="true">⚡</span>
          <h1 id="titulo-login">Bitácora de elementos</h1>
          <p className="subtitulo">Red eléctrica · Elecgalapagos</p>
        </header>

        {modo === 'recuperar' ? (
          <RecuperarClave
            correoInicial={correo}
            onVolver={(mensaje, correoCambiado) => {
              setModo('ingresar')
              setError(null)
              // Tras cambiar la contraseña, el correo queda escrito y la contraseña en blanco para entrar con la nueva.
              if (correoCambiado) setCorreo(correoCambiado)
              setClave('')
              setAviso(mensaje ?? null)
            }}
          />
        ) : (
          <>
        <div className="pestanas" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={!esCrear}
            className={!esCrear ? 'activa' : ''}
            onClick={() => cambiarModo('ingresar')}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={esCrear}
            className={esCrear ? 'activa' : ''}
            onClick={() => cambiarModo('crear')}
          >
            Crear cuenta
          </button>
        </div>

        <form onSubmit={enviar} className="formulario" noValidate>
          {configuracion && !configuracion.dominioRestringido && (
            <p className="mensaje aviso">
              Modo de pruebas: se aceptan correos de cualquier dominio.
            </p>
          )}

          <label>
            {restringido ? 'Correo institucional' : 'Correo electrónico'}
            <input
              type="email"
              autoComplete="username"
              placeholder={restringido ? `nombre${DOMINIO}` : 'correo@ejemplo.com'}
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              required
            />
          </label>

          <label>
            Contraseña
            <input
              type="password"
              autoComplete={esCrear ? 'new-password' : 'current-password'}
              placeholder={esCrear ? 'Mínimo 8 caracteres' : ''}
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              required
            />
          </label>

          {esCrear && <div ref={contenedorTurnstile} className="turnstile" />}

          {error && <p className="mensaje error" role="alert">{error}</p>}
          {aviso && <p className="mensaje aviso">{aviso}</p>}

          <button type="submit" className="boton-principal" disabled={cargando}>
            {cargando ? 'Procesando…' : esCrear ? 'Crear cuenta' : 'Ingresar'}
          </button>

          {!esCrear && (
            <button
              type="button"
              className="enlace"
              onClick={() => {
                setModo('recuperar')
                setError(null)
                setAviso(null)
              }}
            >
              ¿Olvidaste tu contraseña?
            </button>
          )}
        </form>
          </>
        )}
      </section>
    </main>
  )
}
