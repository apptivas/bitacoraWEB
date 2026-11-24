import type { Usuario } from '../api/auth'
import ConsultasPage from './ConsultasPage'

interface Props {
  usuario: Usuario
  onCerrarSesion: () => void
}

export default function InicioPage({ usuario, onCerrarSesion }: Props) {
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
        <button type="button" className="activa" aria-current="page">
          Consultar
        </button>
        <button type="button" disabled title="Próximamente">
          Solicitar códigos
        </button>
      </nav>

      <ConsultasPage />
    </main>
  )
}
