import { useState } from 'react'
import type { Usuario } from '../api/auth'
import ConsultasPage from './ConsultasPage'
import SolicitudesPage from './SolicitudesPage'
import AdministracionPage from './AdministracionPage'

interface Props {
  usuario: Usuario
  onCerrarSesion: () => void
}

type Seccion = 'consultar' | 'solicitar' | 'administrar'

export default function InicioPage({ usuario, onCerrarSesion }: Props) {
  const [seccion, setSeccion] = useState<Seccion>('consultar')

  return (
    <main className="pagina-inicio">
      <header className="barra">
        <strong>Bitácora de elementos</strong>
        <div className="usuario">
          <span>{usuario.correo}</span>
          <button type="button" className="boton-secundario" onClick={onCerrarSesion}>
            Cerrar sesión
          </button>
        </div>
      </header>

      <nav className="menu-principal" aria-label="Secciones">
        <button
          type="button"
          className={seccion === 'consultar' ? 'activa' : ''}
          aria-current={seccion === 'consultar' ? 'page' : undefined}
          onClick={() => setSeccion('consultar')}
        >
          Consultar
        </button>
        <button
          type="button"
          className={seccion === 'solicitar' ? 'activa' : ''}
          aria-current={seccion === 'solicitar' ? 'page' : undefined}
          onClick={() => setSeccion('solicitar')}
        >
          Solicitar códigos
        </button>
        {usuario.rol === 'admin' && (
          <button
            type="button"
            className={seccion === 'administrar' ? 'activa' : ''}
            aria-current={seccion === 'administrar' ? 'page' : undefined}
            onClick={() => setSeccion('administrar')}
          >
            Administración
          </button>
        )}
      </nav>

      {seccion === 'consultar' && <ConsultasPage />}
      {seccion === 'solicitar' && <SolicitudesPage />}
      {seccion === 'administrar' && usuario.rol === 'admin' && <AdministracionPage />}
    </main>
  )
}
