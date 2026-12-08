import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  confirmarRegistro,
  iniciarSesion,
  obtenerConfiguracionAcceso,
  solicitarVerificacionCorreo,
  type ConfiguracionAcceso,
  type RespuestaSesion,
} from '../api/auth'
import { cargarTurnstile } from '../api/turnstile'
import logo from '../assets/logo-elecgalapagos.png'
import RecuperarClave from '../components/RecuperarClave'
import { AYUDA_CLAVE_NUEVA, claveNuevaValida, LONGITUD_MAXIMA_CLAVE, MENSAJE_CLAVE_INVALIDA } from '../api/reglasClave'

const DOMINIO = '@elecgalapagos.com.ec'

type Modo = 'ingresar' | 'crear' | 'recuperar'
// Crear cuenta: primero se escribe el correo (y llega un código), después se escribe el código y se elige la contraseña.
type PasoCrear = 'correo' | 'codigo'

interface Props {
  onSesionIniciada: (respuesta: RespuestaSesion) => void
}

export default function LoginPage({ onSesionIniciada }: Props) {
  const [modo, setModo] = useState<Modo>('ingresar')
  const [pasoCrear, setPasoCrear] = useState<PasoCrear>('correo')
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [codigo, setCodigo] = useState('')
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
  const pidiendoCorreo = esCrear && pasoCrear === 'correo'
  const pidiendoCodigo = esCrear && pasoCrear === 'codigo'
  // La verificación de seguridad se pide al iniciar sesión (frena a los bots que prueban contraseñas) y al pedir el
  // correo para crear la cuenta (el paso que envía un correo).
  const conVerificacion = modo === 'ingresar' || pidiendoCorreo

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

  // El widget existe al iniciar sesión y al pedir el correo para crear la cuenta. Se vuelve a crear al cambiar de
  // pestaña, para que cada formulario empiece con su propia verificación.
  useEffect(() => {
    const contenedor = contenedorTurnstile.current
    if (!conVerificacion || !claveTurnstile || !contenedor) return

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
  }, [conVerificacion, modo, claveTurnstile])

  // Cada token de Turnstile sirve una sola vez: tras un intento fallido hay que resolver otro.
  function reiniciarVerificacion() {
    setTokenHumano(null)
    if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current)
  }

  // Revisa que la verificación de seguridad esté lista antes de enviar. Devuelve el token, o null (y muestra el error).
  function tokenListo(): string | null {
    if (!claveTurnstile) {
      setError('La verificación de seguridad no está configurada en el servidor.')
      return null
    }
    if (!tokenHumano) {
      setError('Completa la verificación de seguridad antes de continuar.')
      return null
    }
    return tokenHumano
  }

  function cambiarModo(nuevo: Modo) {
    setModo(nuevo)
    setPasoCrear('correo')
    setCodigo('')
    setError(null)
    setAviso(null)
  }

  // Vuelve a pedir el correo (para cambiarlo o para que llegue otro código).
  function volverAlCorreo() {
    setPasoCrear('correo')
    setCodigo('')
    setError(null)
    setAviso(null)
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setError(null)
    setAviso(null)

    const correoLimpio = correo.trim()

    // Crear cuenta, paso 1: se envía el código de verificación al correo.
    if (pidiendoCorreo) {
      if (restringido && !correoLimpio.toLowerCase().endsWith(DOMINIO)) {
        setError(`El correo debe terminar en ${DOMINIO}.`)
        return
      }
      const token = tokenListo()
      if (!token) return
      setCargando(true)
      try {
        const respuesta = await solicitarVerificacionCorreo(correoLimpio, token)
        setClave('')
        setCodigo('')
        setPasoCrear('codigo')
        setAviso(respuesta.mensaje)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error inesperado.')
        reiniciarVerificacion()
      } finally {
        setCargando(false)
      }
      return
    }

    // Crear cuenta, paso 2: con el código se verifica el correo, se elige la contraseña y se habilita la cuenta.
    if (pidiendoCodigo) {
      if (!/^\d{6}$/.test(codigo.trim())) {
        setError('El código tiene 6 dígitos.')
        return
      }
      if (!claveNuevaValida(clave)) {
        setError(MENSAJE_CLAVE_INVALIDA)
        return
      }
      setCargando(true)
      try {
        onSesionIniciada(await confirmarRegistro(correoLimpio, codigo.trim(), clave))
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error inesperado.')
      } finally {
        setCargando(false)
      }
      return
    }

    // Iniciar sesión.
    const token = tokenListo()
    if (!token) return
    setCargando(true)
    try {
      onSesionIniciada(await iniciarSesion(correoLimpio, clave, token))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error inesperado.')
      reiniciarVerificacion()
    } finally {
      setCargando(false)
    }
  }

  return (
    <main className="pagina-login">
      <section className="tarjeta" aria-labelledby="titulo-login">
        <header className="cabecera">
          <img className="logo-login" src={logo} alt="ElecGalápagos S.A." />
          <h1 id="titulo-login">ETIQUETADO DE ELEMENTOS ELECTRICOS</h1>
          <p className="subtitulo">Registro de códigos seriales · ELECGALAPAGOS</p>
        </header>

        {/* Las pestañas siempre se ven: también son la salida de la pantalla de recuperar la contraseña. */}
        <div className="pestanas" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={modo === 'ingresar'}
            className={modo === 'ingresar' ? 'activa' : ''}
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

        {modo === 'recuperar' ? (
          <RecuperarClave
            correoInicial={correo}
            onVolver={(mensaje, correoCambiado) => {
              setModo('ingresar')
              setError(null)
              // Tras cambiar la contraseña, el correo queda escrito y la contraseña en blanco para entrar con la nueva.
              setCorreo(correoCambiado)
              setClave('')
              setAviso(mensaje)
            }}
          />
        ) : (
          <>
            <form onSubmit={enviar} className="formulario" noValidate>
              {configuracion && !configuracion.dominioRestringido && (
                <p className="mensaje aviso">
                  Modo de pruebas: se aceptan correos de cualquier dominio.
                </p>
              )}

              {pidiendoCodigo ? (
                <>
                  {aviso && <p className="mensaje aviso" role="status">{aviso}</p>}
                  <p className="recuperar-ayuda">
                    Revisa el correo <strong>{correo.trim()}</strong>, escribe el código para verificarlo y elige tu
                    contraseña. Con eso tu cuenta queda habilitada.
                  </p>
                </>
              ) : (
                <label>
                  {restringido ? 'Correo institucional' : 'Correo electrónico'}
                  <input
                    type="email"
                    autoComplete="username"
                    placeholder={`MiCorreo${DOMINIO}`}
                    value={correo}
                    onChange={(e) => setCorreo(e.target.value)}
                    required
                  />
                </label>
              )}

              {pidiendoCodigo && (
                <label>
                  Código de verificación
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
              )}

              {/* Al crear la cuenta, la contraseña se elige después de verificar el correo. */}
              {!pidiendoCorreo && (
                <label>
                  Contraseña
                  <input
                    type="password"
                    autoComplete={esCrear ? 'new-password' : 'current-password'}
                    // Al iniciar sesión no se limita: las cuentas anteriores pueden tener otra contraseña.
                    maxLength={esCrear ? LONGITUD_MAXIMA_CLAVE : undefined}
                    placeholder="ingresar contraseña"
                    value={clave}
                    onChange={(e) => setClave(e.target.value)}
                    required
                  />
                </label>
              )}
              {pidiendoCodigo && <p className="recuperar-ayuda">{AYUDA_CLAVE_NUEVA}</p>}

              {conVerificacion && <div ref={contenedorTurnstile} className="turnstile" />}

              {error && <p className="mensaje error" role="alert">{error}</p>}
              {!pidiendoCodigo && aviso && <p className="mensaje aviso">{aviso}</p>}

              <button type="submit" className="boton-principal" disabled={cargando}>
                {cargando
                  ? 'Procesando…'
                  : pidiendoCorreo
                    ? 'Enviar código de verificación'
                    : pidiendoCodigo
                      ? 'Crear cuenta'
                      : 'Ingresar'}
              </button>

              {pidiendoCorreo && (
                <p className="recuperar-ayuda">
                  Te enviaremos un código a tu correo para confirmar que es tuyo. Con él elegirás tu contraseña y se
                  habilitará tu cuenta.
                </p>
              )}

              {pidiendoCodigo && (
                <button type="button" className="enlace" disabled={cargando} onClick={volverAlCorreo}>
                  Pedir otro código o cambiar el correo
                </button>
              )}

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
      <footer className="pie-login">Creado por Fernando H. · Jefatura de Geomática</footer>
    </main>
  )
}
