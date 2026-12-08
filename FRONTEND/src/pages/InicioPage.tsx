import { useEffect, useMemo, useState } from 'react'
import type { Usuario } from '../api/auth'
import logo from '../assets/logo-elecgalapagos.png'
import { filtrarAreas, SIN_FILTRO, type FiltroAreas } from '../api/filtroAreas'
import { pedirEnlaceGbd } from '../api/gbd'
import FiltroAreasBarra from '../components/FiltroAreas'
import AvisoInicial from '../components/AvisoInicial'
import { IconoVolver } from '../components/Iconos'
import MapaSolicitud from '../components/MapaSolicitud'
import MenuLateral, { type GrupoLateral } from '../components/MenuLateral'
import CatalogoPage, { type TipoMaterial } from './CatalogoPage'
import SolicitudesPage, { type FormularioSolicitud } from './SolicitudesPage'
import CatalogoAdminPage from './CatalogoAdminPage'
import UsuariosAdminPage from './UsuariosAdminPage'
import ContactoPage from './ContactoPage'
import SimbologiaAdminPage from './SimbologiaAdminPage'
import GbdAdminPage from './GbdAdminPage'
import { listarAreasDeTrabajo, type AreaDeTrabajo } from '../api/solicitudes'

interface Props {
  usuario: Usuario
  onCerrarSesion: () => void
  // Verdadero justo después de iniciar sesión: abre la ventana de bienvenida.
  avisoInicial?: boolean
}

type Vista = 'mapa' | 'areas' | 'catalogo' | 'historial' | 'solicitar' | 'contacto' | 'cuentas' | 'catalogo-admin' | 'simbologia' | 'gbd-enlace'

// Pantalla principal: el mapa de Galápagos a pantalla completa y, a la derecha, la barra de secciones.
export default function InicioPage({ usuario, avisoInicial = false, onCerrarSesion }: Props) {
  const [vista, setVista] = useState<Vista>('mapa')
  const [mostrarAviso, setMostrarAviso] = useState(avisoInicial)
  // Tipo elegido en el catálogo, para abrir Solicitar ya rellenado.
  const [tipoElegido, setTipoElegido] = useState<TipoMaterial | null>(null)
  // Área de una solicitud que se abre desde el historial.
  const [poligonoVer, setPoligonoVer] = useState<[number, number][] | null>(null)
  // Área de trabajo marcada en el mapa principal: se lleva al formulario de solicitud.
  const [areaMarcada, setAreaMarcada] = useState<[number, number][] | null>(null)
  // Formulario de solicitud a medio llenar: se conserva mientras se marca el área en el mapa.
  const [borrador, setBorrador] = useState<FormularioSolicitud | null>(null)
  // true mientras se marca el área para una solicitud que se estaba llenando: el mapa ofrece seguir con ella.
  const [solicitudEnCurso, setSolicitudEnCurso] = useState(false)
  const esAdmin = usuario.rol === 'admin'
  // Áreas de trabajo marcadas, para la vista de visualizar áreas.
  const [areas, setAreas] = useState<AreaDeTrabajo[]>([])
  // Filtro de la vista de áreas (fechas y usuario). El mapa dibuja solo las áreas que lo cumplen.
  const [filtroAreas, setFiltroAreas] = useState<FiltroAreas>(SIN_FILTRO)
  // Botón "Descargar GBD" de la barra lateral: a un usuario le envía el enlace al correo de la cuenta; a un administrador
  // le abre el apartado "Enlace de la GBD", donde lo descarga y lo cambia.
  const [enviandoGbd, setEnviandoGbd] = useState(false)
  const [avisoGbd, setAvisoGbd] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null)
  const areasFiltradas = useMemo(() => filtrarAreas(areas, filtroAreas), [areas, filtroAreas])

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

  // El logotipo de la barra superior y el botón Volver llevan al inicio, que es el mapa principal.
  function irAlMapa() {
    setTipoElegido(null)
    setPoligonoVer(null)
    setVista('mapa')
  }

  const grupos: GrupoLateral[] = [
    {
      titulo: 'CONSULTAS',
      icono: 'consultas',
      opciones: [
        { id: 'catalogo', etiqueta: 'Catálogo' },
        { id: 'historial', etiqueta: 'Historial de solicitudes' },
        { id: 'areas', etiqueta: 'Visualizar áreas de trabajo' },
      ],
    },
    {
      titulo: 'SOLICITUDES',
      icono: 'solicitudes',
      opciones: [{ id: 'solicitar', etiqueta: 'Solicitar elementos' }],
    },
  ]
  if (esAdmin) {
    grupos.push({
      titulo: 'ADMINISTRACIÓN',
      icono: 'administracion',
      opciones: [
        { id: 'cuentas', etiqueta: 'Administradores y cuentas' },
        { id: 'catalogo-admin', etiqueta: 'Catálogo de materiales' },
        { id: 'simbologia', etiqueta: 'Cambiar simbología' },
        { id: 'gbd-enlace', etiqueta: 'Enlace de la GBD' },
      ],
    })
  }

  return (
    <main className="pagina-inicio">
      {mostrarAviso && <AvisoInicial onCerrar={() => setMostrarAviso(false)} />}
      <header className="barra">
        <button type="button" className="barra-marca" aria-label="Mapa Principal" title="Mapa Principal" onClick={irAlMapa}>
          <img className="barra-logo" src={logo} alt="ElecGalápagos S.A." />
        </button>
        <span className="barra-titulo">ETIQUETADO DE ELEMENTOS ELECTRICOS</span>
        <div className="usuario">
          <span>{usuario.correo}</span>
          <button type="button" className="boton-secundario" onClick={onCerrarSesion}>
            Cerrar sesión
          </button>
        </div>
      </header>

      <div className="lobby-cuerpo">
        <section className="lobby-contenido">
          {vista !== 'mapa' && (
            <button type="button" className="boton-volver" onClick={irAlMapa}>
              <IconoVolver tamano={18} />
              Volver
            </button>
          )}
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
          {vista === 'mapa' && solicitudEnCurso && poligonoVer === null && areaMarcada !== null && areaMarcada.length >= 3 && (
            <button type="button" className="seguir-solicitud" onClick={() => setVista('solicitar')}>
              Seguir con la solicitud
            </button>
          )}
          {vista === 'areas' && (
            <>
              <MapaSolicitud soloVer poligono={null} areas={areasFiltradas} onCambiar={() => undefined} />
              <FiltroAreasBarra areas={areas} filtro={filtroAreas} onCambiar={setFiltroAreas} mostradas={areasFiltradas.length} />
            </>
          )}
          {vista === 'catalogo' && (
            <CatalogoPage
              onSolicitar={(tipo) => {
                setTipoElegido(tipo)
                // Elegir un tipo en el catálogo empieza una solicitud nueva.
                setBorrador(null)
                setSolicitudEnCurso(false)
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
              borrador={borrador}
              onBorrador={setBorrador}
              onMarcarArea={() => {
                setPoligonoVer(null)
                setSolicitudEnCurso(true)
                setVista('mapa')
              }}
              onEnviada={() => {
                setAreaMarcada(null)
                setSolicitudEnCurso(false)
              }}
            />
          )}
          {vista === 'contacto' && <ContactoPage esAdmin={esAdmin} />}
          {vista === 'cuentas' && esAdmin && <UsuariosAdminPage />}
          {vista === 'catalogo-admin' && esAdmin && <CatalogoAdminPage />}
          {vista === 'simbologia' && esAdmin && <SimbologiaAdminPage />}
          {vista === 'gbd-enlace' && esAdmin && <GbdAdminPage />}
        </section>

        <MenuLateral
          grupos={grupos}
          vistaActiva={vista}
          enviandoGbd={enviandoGbd}
          avisoGbd={avisoGbd}
          onDescargarGbd={() => {
            // El administrador no recibe el enlace por correo: lo descarga (y lo cambia) en su apartado.
            if (esAdmin) {
              setAvisoGbd(null)
              setTipoElegido(null)
              setVista('gbd-enlace')
              return
            }
            setEnviandoGbd(true)
            setAvisoGbd(null)
            pedirEnlaceGbd()
              .then((respuesta) => setAvisoGbd({ tipo: 'exito', texto: respuesta.mensaje }))
              .catch((err: Error) => setAvisoGbd({ tipo: 'error', texto: err.message }))
              .finally(() => setEnviandoGbd(false))
          }}
          onElegir={(id) => {
            setTipoElegido(null)
            if (id === 'mapa') setPoligonoVer(null)
            // Cada vez que se abre la vista de áreas, se empieza sin filtro.
            if (id === 'areas') setFiltroAreas(SIN_FILTRO)
            setVista(id as Vista)
          }}
        />
      </div>
    </main>
  )
}
