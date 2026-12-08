export interface Usuario {
  correo: string
  rol: string
}

export interface RespuestaSesion {
  token: string
  usuario: Usuario
}

export interface RespuestaMensaje {
  mensaje: string
}

const CLAVE_TOKEN = 'bitacora.token'

export function guardarToken(token: string) {
  localStorage.setItem(CLAVE_TOKEN, token)
}

export function obtenerToken(): string | null {
  return localStorage.getItem(CLAVE_TOKEN)
}

export function cerrarSesionLocal() {
  localStorage.removeItem(CLAVE_TOKEN)
}

async function enviar<T>(ruta: string, cuerpo: unknown): Promise<T> {
  const respuesta = await fetch(ruta, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  })
  const datos = await respuesta.json().catch(() => null)

  if (!respuesta.ok) {
    const mensaje = Array.isArray(datos?.message) ? datos.message.join(' ') : datos?.message
    throw new Error(mensaje ?? 'No se pudo completar la operación.')
  }
  return datos as T
}

// Iniciar sesión también lleva el token de la verificación de seguridad (Cloudflare Turnstile).
export function iniciarSesion(correo: string, clave: string, turnstileToken: string) {
  return enviar<RespuestaSesion>('/auth/login', { correo, clave, turnstileToken })
}

// Crear cuenta en dos pasos: primero se pide un código de verificación al correo (con la verificación de seguridad)
// y después se confirma con el código y la contraseña, que habilita la cuenta y abre la sesión.
export function solicitarVerificacionCorreo(correo: string, turnstileToken: string) {
  return enviar<RespuestaMensaje>('/auth/registro', { correo, turnstileToken })
}

export function confirmarRegistro(correo: string, codigo: string, clave: string) {
  return enviar<RespuestaSesion>('/auth/registro/confirmar', { correo, codigo, clave })
}

export interface ConfiguracionAcceso {
  dominioRestringido: boolean
  dominio: string
  turnstileSiteKey: string
}

export async function obtenerConfiguracionAcceso(): Promise<ConfiguracionAcceso> {
  const respuesta = await fetch('/auth/configuracion')
  if (!respuesta.ok) throw new Error('No se pudo leer la configuración de acceso.')
  return (await respuesta.json()) as ConfiguracionAcceso
}

export async function obtenerPerfil(token: string): Promise<Usuario> {
  const respuesta = await fetch('/auth/perfil', {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!respuesta.ok) throw new Error('Sesión no válida o expirada.')
  return (await respuesta.json()) as Usuario
}

// Recuperar la contraseña: se pide un código al correo y con él se elige la contraseña nueva.
export function solicitarRecuperacion(correo: string) {
  return enviar<RespuestaMensaje>('/auth/recuperar', { correo })
}

export function restablecerClave(correo: string, codigo: string, clave: string) {
  return enviar<RespuestaMensaje>('/auth/restablecer', { correo, codigo, clave })
}
