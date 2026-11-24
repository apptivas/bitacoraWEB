import type { Usuario } from '../api/auth'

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

      <section className="contenido">
        <h2>Bienvenido</h2>
        <p>Desde aquí podrás consultar y registrar elementos cuando esas funciones estén disponibles.</p>
      </section>
    </main>
  )
}
