import { useState } from 'react'
import type { Usuario } from '../api/auth'
import MenuPrincipal, { type GrupoMenu } from '../components/MenuPrincipal'
import AdministracionPage from './AdministracionPage'
import ConsultasPage from './ConsultasPage'
import IngresarElementosPage from './IngresarElementosPage'
import SolicitudesPage from './SolicitudesPage'
import UsuariosAdminPage from './UsuariosAdminPage'

interface Props {
  usuario: Usuario
  onCerrarSesion: () => void
}

type Vista = 'inventario' | 'historial' | 'solicitar' | 'ingresar' | 'administrar' | 'cuentas'

export default function InicioPage({ usuario, onCerrarSesion }: Props) {
  const [vista, setVista] = useState<Vista>('inventario')
  const esAdmin = usuario.rol === 'admin'

  const grupos: GrupoMenu[] = [
    {
      titulo: 'CONSULTAS',
      opciones: [
        { id: 'inventario', etiqueta: 'Inventario de bodega' },
        { id: 'historial', etiqueta: 'Historial de solicitudes' },
      ],
    },
    {
      titulo: 'SOLICITUDES',
      opciones: [
        { id: 'solicitar', etiqueta: 'Solicitar elementos' },
        { id: 'ingresar', etiqueta: 'Ingresar elementos' },
      ],
    },
  ]
  if (esAdmin) {
    grupos.push({
      titulo: 'ADMINISTRACIÓN',
      opciones: [
        { id: 'administrar', etiqueta: 'Panel de solicitudes' },
        { id: 'cuentas', etiqueta: 'Administradores y cuentas' },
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

      <MenuPrincipal grupos={grupos} vistaActiva={vista} onElegir={(id) => setVista(id as Vista)} />

      {vista === 'inventario' && <ConsultasPage />}
      {vista === 'historial' && <SolicitudesPage vista="historial" />}
      {vista === 'solicitar' && <SolicitudesPage vista="solicitar" />}
      {vista === 'ingresar' && <IngresarElementosPage />}
      {vista === 'administrar' && esAdmin && <AdministracionPage />}
      {vista === 'cuentas' && esAdmin && <UsuariosAdminPage />}
    </main>
  )
}
