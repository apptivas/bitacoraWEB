import { useEffect, useState } from 'react'
import {
  cerrarSesionLocal,
  guardarToken,
  obtenerPerfil,
  obtenerToken,
  type RespuestaSesion,
  type Usuario,
} from './api/auth'
import InicioPage from './pages/InicioPage'
import LoginPage from './pages/LoginPage'

function App() {
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  // La ventana de bienvenida solo sale al iniciar sesión, no al recargar con la sesión guardada.
  const [avisoInicial, setAvisoInicial] = useState(false)
  // Si hay un token guardado, hay que verificarlo antes de mostrar la pantalla.
  const [restaurando, setRestaurando] = useState(() => obtenerToken() !== null)

  // Al recargar la página, reutiliza el token guardado si sigue siendo válido.
  useEffect(() => {
    const token = obtenerToken()
    if (!token) return
    obtenerPerfil(token)
      .then(setUsuario)
      .catch(() => cerrarSesionLocal())
      .finally(() => setRestaurando(false))
  }, [])

  function alIniciarSesion(respuesta: RespuestaSesion) {
    guardarToken(respuesta.token)
    setUsuario(respuesta.usuario)
    setAvisoInicial(true)
  }

  function alCerrarSesion() {
    cerrarSesionLocal()
    setUsuario(null)
    setAvisoInicial(false)
  }

  if (restaurando) return null
  if (!usuario) return <LoginPage onSesionIniciada={alIniciarSesion} />
  return <InicioPage usuario={usuario} avisoInicial={avisoInicial} onCerrarSesion={alCerrarSesion} />
}

export default App
