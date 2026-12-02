import { useEffect, useState } from 'react'
import type { Usuario } from '../api/auth'
import MapaSolicitud from '../components/MapaSolicitud'
import MenuLateral, { type GrupoLateral } from '../components/MenuLateral'
import CatalogoPage, { type TipoMaterial } from './CatalogoPage'
import SolicitudesPage from './SolicitudesPage'
import CatalogoAdminPage from './CatalogoAdminPage'
import UsuariosAdminPage from './UsuariosAdminPage'
import SimbologiaAdminPage from './SimbologiaAdminPage'
import { listarAreasDeTrabajo, type AreaDeTrabajo } from '../api/solicitudes'

interface Props {
  usuario: Usuario
  onCerrarSesion: () => void
}

type Vista = 'mapa' | 'areas' | 'catalogo' | 'historial' | 'solicitar' | 'cuentas' | 'catalogo-admin' | 'simbologia'

// Pantalla principal: el mapa de Galápagos a pantalla completa y, a la derecha, la barra de secciones.
export default function InicioPage({ usuario, onCerrarSesion }: Props) {
  const [vista, setVista] = useState<Vista>('mapa')
  // Tipo elegido en el catálogo, para abrir Solicitar ya rellenado.
  const [tipoElegido, setTipoElegido] = useState<TipoMaterial | null>(null)
  // Área de una solicitud que se abre desde el historial.
  const [poligonoVer, setPoligonoVer] = useState<[number, number][] | null>(null)
  // Área de trabajo marcada en el mapa principal: se lleva al formulario de solicitud.
  const [areaMarcada, setAreaMarcada] = useState<[number, number][] | null>(null)
  const esAdmin = usuario.rol === 'admin'
  // Áreas de trabajo marcadas, para la vista de visualizar áreas.
  const [areas, setAreas] = useState<AreaDeTrabajo[]>([])

  useEffect(() => {
    if (vista !== 'areas') return
    let vigente = true
    listarAreasDeTrabajo()
      .then((datos) => {
        if (vigente) setAreas(datos)
      })
      .catch(() => undefined)
    return () => {
      vigente = false
    }
  }, [vista])

  const grupos: GrupoLateral[] = [
    {
      titulo: 'CONSULTAS',
      opciones: [
        { id: 'catalogo', etiqueta: 'Catálogo' },
        { id: 'historial', etiqueta: 'Historial de solicitudes' },
        { id: 'areas', etiqueta: 'Visualizar áreas de trabajo' },
      ],
    },
    {
      titulo: 'SOLICITUDES',
      opciones: [{ id: 'solicitar', etiqueta: 'Solicitar elementos' }],
    },
  ]
  if (esAdmin) {
    grupos.push({
      titulo: 'ADMINISTRACIÓN',
      opciones: [
        { id: 'cuentas', etiqueta: 'Administradores y cuentas' },
        { id: 'catalogo-admin', etiqueta: 'Catálogo de materiales' },
        { id: 'simbologia', etiqueta: 'Cambiar simbología' },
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

      <div className="lobby-cuerpo">
        <section className="lobby-contenido">
          {vista === 'mapa' && (
            <MapaSolicitud
              soloVer
              // Al ver el área de una solicitud del historial no se edita; en el resto, se marca el área de trabajo.
              editable={poligonoVer === null}
              poligono={poligonoVer ?? areaMarcada}
              onCambiar={setAreaMarcada}
              onSolicitar={() => setVista('solicitar')}
            />
          )}
          {vista === 'areas' && <MapaSolicitud soloVer poligono={null} areas={areas} onCambiar={() => undefined} />}
          {vista === 'catalogo' && (
            <CatalogoPage
              onSolicitar={(tipo) => {
                setTipoElegido(tipo)
                setVista('solicitar')
              }}
            />
          )}
          {vista === 'historial' && (
            <SolicitudesPage
              vista="historial"
              esAdmin={esAdmin}
              onVerEnMapa={(poligono) => {
                setPoligonoVer(poligono)
                setVista('mapa')
              }}
            />
          )}
          {vista === 'solicitar' && (
            <SolicitudesPage
              vista="solicitar"
              inicial={tipoElegido ?? undefined}
              areaMarcada={areaMarcada}
              onMarcarArea={() => {
                setPoligonoVer(null)
                setVista('mapa')
              }}
              onEnviada={() => setAreaMarcada(null)}
            />
          )}
          {vista === 'cuentas' && esAdmin && <UsuariosAdminPage />}
          {vista === 'catalogo-admin' && esAdmin && <CatalogoAdminPage />}
          {vista === 'simbologia' && esAdmin && <SimbologiaAdminPage />}
        </section>

        <MenuLateral
          grupos={grupos}
          vistaActiva={vista}
          onElegir={(id) => {
            setTipoElegido(null)
            if (id === 'mapa') setPoligonoVer(null)
            setVista(id as Vista)
          }}
        />
      </div>
    </main>
  )
}
