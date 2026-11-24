import { obtenerToken } from './auth'

// Descarga el PDF con la sesión actual y lo entrega al navegador como archivo.
export async function descargarManualEtiquetado(): Promise<void> {
  const token = obtenerToken()
  const respuesta = await fetch('/manuales/etiquetado', {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!respuesta.ok) {
    throw new Error('No se pudo descargar el manual. Verifica tu sesión e inténtalo de nuevo.')
  }

  const blob = await respuesta.blob()
  const url = URL.createObjectURL(blob)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = 'Manual de etiquetado de nuevos elementos.pdf'
  document.body.appendChild(enlace)
  enlace.click()
  enlace.remove()
  URL.revokeObjectURL(url)
}
