import { useState } from 'react'
import type { Usuario } from '../api/auth'
import MenuPrincipal, { type GrupoMenu } from '../components/MenuPrincipal'
import CatalogoPage, { type TipoMaterial } from './CatalogoPage'
import SolicitudesPage from './SolicitudesPage'
import CatalogoAdminPage from './CatalogoAdminPage'
import UsuariosAdminPage from './UsuariosAdminPage'

interface Props {
  usuario: Usuario
  onCerrarSesion: () => void
}

type Vista = 'catalogo' | 'historial' | 'solicitar' | 'cuentas' | 'catalogo-admin'

export default function InicioPage({ usuario, onCerrarSesion }: Props) {
  const [vista, setVista] = useState<Vista>('catalogo')
  // Tipo elegido en el catálogo, para abrir Solicitar ya rellenado.
  const [tipoElegido, setTipoElegido] = useState<TipoMaterial | null>(null)
  const esAdmin = usuario.rol === 'admin'

  const grupos: GrupoMenu[] = [
    {
      titulo: 'CONSULTAS',
      opciones: [
        { id: 'catalogo', etiqueta: 'Catálogo' },
        { id: 'historial', etiqueta: 'Historial de solicitudes' },
      ],
    },
    {
      titulo: 'SOLICITUDES',
      opciones: [
        { id: 'solicitar', etiqueta: 'Solicitar elementos' },
      ],
    },
  ]
  if (esAdmin) {
    grupos.push({
      titulo: 'ADMINISTRACIÓN',
      opciones: [
        { id: 'cuentas', etiqueta: 'Administradores y cuentas' },
        { id: 'catalogo-admin', etiqueta: 'Catálogo de materiales' },
      ],
    })
  }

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

      <MenuPrincipal
        grupos={grupos}
        vistaActiva={vista}
        onElegir={(id) => {
          setTipoElegido(null)
          setVista(id as Vista)
        }}
      />

      {vista === 'catalogo' && (
        <CatalogoPage
          onSolicitar={(tipo) => {
            setTipoElegido(tipo)
            setVista('solicitar')
          }}
        />
      )}
      {vista === 'historial' && <SolicitudesPage vista="historial" esAdmin={esAdmin} />}
      {vista === 'solicitar' && <SolicitudesPage vista="solicitar" inicial={tipoElegido ?? undefined} />}
      {vista === 'cuentas' && esAdmin && <UsuariosAdminPage />}
      {vista === 'catalogo-admin' && esAdmin && <CatalogoAdminPage />}
    </main>
  )
}
