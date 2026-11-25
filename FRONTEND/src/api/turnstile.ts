// Carga del widget de Cloudflare Turnstile (verificación anti-bots) en el navegador.

interface OpcionesTurnstile {
  sitekey: string
  callback?: (token: string) => void
  'expired-callback'?: () => void
  'error-callback'?: () => void
  theme?: 'light' | 'dark' | 'auto'
}

export interface TurnstileApi {
  render: (contenedor: HTMLElement, opciones: OpcionesTurnstile) => string
  reset: (widgetId?: string) => void
  remove: (widgetId?: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const URL_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
let cargando: Promise<TurnstileApi> | null = null

// Carga el script una sola vez y devuelve la API cuando está lista.
export function cargarTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)

  if (!cargando) {
    cargando = new Promise<TurnstileApi>((resolver, rechazar) => {
      const script = document.createElement('script')
      script.src = URL_SCRIPT
      script.async = true
      script.onload = () => {
        if (window.turnstile) {
          resolver(window.turnstile)
        } else {
          cargando = null
          rechazar(new Error('No se pudo iniciar la verificación de seguridad.'))
        }
      }
      script.onerror = () => {
        cargando = null
        rechazar(new Error('No se pudo cargar la verificación de seguridad. Revisa tu conexión.'))
      }
      document.head.appendChild(script)
    })
  }
  return cargando
}
