import { useEffect, useRef, useState, type ReactNode } from 'react'
import EsriMap from '@arcgis/core/Map'
import TileInfo from '@arcgis/core/layers/support/TileInfo'
import * as reactiveUtils from '@arcgis/core/core/reactiveUtils'
import MapView from '@arcgis/core/views/MapView'
import FeatureLayer from '@arcgis/core/layers/FeatureLayer'
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer'
import Graphic from '@arcgis/core/Graphic'
import Polygon from '@arcgis/core/geometry/Polygon'
import Polyline from '@arcgis/core/geometry/Polyline'
import Point from '@arcgis/core/geometry/Point'
import LabelClass from '@arcgis/core/layers/support/LabelClass'
import PopupTemplate from '@arcgis/core/PopupTemplate'
import SimpleRenderer from '@arcgis/core/renderers/SimpleRenderer'
import VectorTileLayer from '@arcgis/core/layers/VectorTileLayer'
import PictureMarkerSymbol from '@arcgis/core/symbols/PictureMarkerSymbol'
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol'
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol'
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol'
import TextSymbol from '@arcgis/core/symbols/TextSymbol'
import SketchViewModel from '@arcgis/core/widgets/Sketch/SketchViewModel'
import * as webMercatorUtils from '@arcgis/core/geometry/support/webMercatorUtils'
import {
  cargarSimbologia,
  VALOR_SIN_ALIMENTADOR,
  listarCapasMapa,
  listarIconosPersonales,
  type CapaMapa,
  type IconoPersonal,
  type Simbolo,
  type SimbologiaCapa,
} from '../api/mapa'
import '@arcgis/core/assets/esri/themes/light/main.css'
import '../mapa.css'
import type { AreaDeTrabajo } from '../api/solicitudes'
import { ladoDeIconoDePozo } from '../api/tamanoIconos'

const FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' })

// Redes de baja y media tensión (aéreas y subterráneas): se dibujan con un grosor que se lee bien.
const CAPAS_DE_REDES = [6, 7, 8, 9]
// Color de los tramos de red que no tienen alimentador asignado en los datos de Geomática.
const COLOR_TRAMO_SIN_ALIMENTADOR = '#7b8794'

// En baja tensión (aérea y subterránea) no se muestran las acometidas (cables del poste a las casas, subtipos 7, 8 y 9)
// ni las bajantes a las luminarias (subtipos 4, 5 y 6). El servicio las distingue por el campo SUBTIPO.
const SIN_ACOMETIDAS_NI_BAJANTES = 'SUBTIPO IS NULL OR SUBTIPO NOT IN (4, 5, 6, 7, 8, 9)'
const FILTRO_FIJO: Record<number, string> = { 6: SIN_ACOMETIDAS_NI_BAJANTES, 7: SIN_ACOMETIDAS_NI_BAJANTES }

// Une el filtro fijo de una capa con el de los tipos marcados en la leyenda.
function combinarFiltros(...filtros: (string | null | undefined)[]): string {
  return filtros
    .filter((f): f is string => !!f)
    .map((f) => `(${f})`)
    .join(' AND ')
}

// Ventana de detalles al hacer clic en un elemento: el código serial y los datos principales, como en el visor.
// Solo los postes (11) y los transformadores (5) la tienen; las demás capas, como las redes, no abren ventana.
const DETALLES: Record<number, { titulo: string; campos: [string, string][] }> = {
  11: {
    titulo: 'Poste {CODIGOELEMENTO}',
    campos: [
      ['CODIGOELEMENTO', 'Código serial'],
      ['SUBTIPO', 'Tipo'],
      ['CODIGOESTRUCTURA', 'Código de estructura'],
      ['PARROQUIA', 'Parroquia'],
      ['PROPIEDAD', 'Propiedad'],
    ],
  },
  5: {
    titulo: 'Transformador {TRAFO}',
    campos: [
      ['TRAFO', 'Número de transformador'],
      ['CODIGOESTRUCTURA', 'Código de estructura'],
      ['POTENCIAKVA', 'Potencia (kVA)'],
      ['VOLTAJE', 'Voltaje'],
      ['FASECONEXION', 'Fase'],
      ['ALIMENTADORID', 'Alimentador'],
      ['PARROQUIA', 'Parroquia'],
    ],
  },
}

function plantillaDeDetalles(id: number): PopupTemplate | undefined {
  const detalle = DETALLES[id]
  if (!detalle) return undefined
  return new PopupTemplate({
    title: detalle.titulo,
    content: [{ type: 'text', text: detalle.campos.map(([campo, etiqueta]) => `<b>${etiqueta}:</b> {${campo}}`).join('<br>') }],
  })
}
// Las redes se adaptan al zoom: más anchas al alejar (3 pt en el zoom 11) y más finas al acercar (1 pt en el zoom 19).
function grosorDeRedes(zoom: number): number {
  const t = Math.min(1, Math.max(0, (zoom - 11) / 8))
  return 3 - 2 * t
}

// Iconos de los botones del área (el nombre de cada botón va en su aria-label y su descripción en title).
function Icono({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}
const IconoMarcar = () => (
  <Icono>
    <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z" />
    <path d="m15 5 4 4" />
  </Icono>
)
const IconoDeshacer = () => (
  <Icono>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
  </Icono>
)
const IconoBorrar = () => (
  <Icono>
    <path d="M3 6h18" />
    <path d="M8 6V4h8v2" />
    <path d="M6 6l1 14h10l1-14" />
    <path d="M10 11v6M14 11v6" />
  </Icono>
)
const IconoSolicitar = () => (
  <Icono>
    <path d="M22 2 11 13" />
    <path d="M22 2l-7 20-4-9-9-4z" />
  </Icono>
)

// Vértice del polígono: [latitud, longitud].
export type Vertice = [number, number]

// Servicios de Geomática, los mismos que usa el visor.
const SERVICIO_GIS = 'https://gis.elecgalapagos.com.ec/server/rest/services/WEBMAP/PORTAL/FeatureServer'

function urlDeCapa(id: number): string {
  return `${SERVICIO_GIS}/${id}`
}

// Único campo con etiqueta: el código de los postes. Los demás elementos se ven solo con su símbolo.
const ETIQUETAS: Record<number, string> = { 11: 'CODIGOELEMENTO' }

// Fondo mínimo: la costa de las islas y las manzanas de la ciudad. No aparecen en la leyenda.
const URL_ISLAS = 'https://gis.elecgalapagos.com.ec/server/rest/services/Hosted/provincias/FeatureServer/0'
const ID_CAPA_MANZANAS = 18
const COLOR_MAR: [number, number, number, number] = [222, 234, 244, 1]
const COLOR_TIERRA: [number, number, number, number] = [250, 249, 245, 1]

// Costa precisa: del fondo vectorial de Esri se usan solo la tierra, el agua, la costa y los muelles (sin calles,
// edificios ni nombres), pintados con los colores del mapa. Se pide directo, sin clave.
const URL_COSTA_ESRI = 'https://basemaps.arcgis.com/arcgis/rest/services/World_Basemap_v2/VectorTileServer'
const MAR_CSS = 'rgb(222,234,244)'
const TIERRA_CSS = 'rgb(250,249,245)'
const GRIS_COSTA_CSS = 'rgb(140,150,162)'

interface CapaEstilo {
  id: string
  type: string
  'source-layer'?: string
  paint?: Record<string, unknown>
  [propiedad: string]: unknown
}

// Devuelve la capa del estilo de Esri con los colores del mapa, o null si no se necesita.
function pintarCapaDeCosta(capa: CapaEstilo): CapaEstilo | null {
  const fuente = capa['source-layer'] ?? ''
  const esAgua =
    ['Marine area', 'Water area small scale', 'Water area medium scale', 'Water area large scale'].includes(fuente) ||
    capa.id === 'Water area/Lake, river or bay'
  // El contorno gris va en la tierra: el de los polígonos de agua dibujaría líneas sueltas en el mar.
  if (capa.id === 'Land/Not ice' || capa.id === 'Port') {
    return { ...capa, paint: { 'fill-color': TIERRA_CSS, 'fill-outline-color': GRIS_COSTA_CSS } }
  }
  // Las capas con trama (pantanos, playas, hielo) no se usan: solo las de color liso.
  if (esAgua && capa.type === 'fill' && capa.paint && 'fill-color' in capa.paint) {
    return { ...capa, paint: { 'fill-color': MAR_CSS } }
  }
  if (capa.id === 'Coastline') return { ...capa, paint: { 'line-color': GRIS_COSTA_CSS, 'line-width': 0.8 } }
  if (capa.id === 'Special area of interest line/Dock or pier') {
    return { ...capa, paint: { 'line-color': 'rgb(190,184,172)', 'line-width': 2 } }
  }
  return null
}

async function crearCapaDeCosta(): Promise<VectorTileLayer> {
  const respuesta = await fetch(`${URL_COSTA_ESRI}/resources/styles/root.json`)
  if (!respuesta.ok) throw new Error('No se pudo leer el estilo del fondo.')
  const estilo = (await respuesta.json()) as { layers: CapaEstilo[] }
  const capas = estilo.layers.flatMap((capa) => {
    const pintada = pintarCapaDeCosta(capa)
    return pintada ? [pintada] : []
  })
  return new VectorTileLayer({
    title: 'Costa',
    style: { version: 8, sources: { esri: { type: 'vector', url: URL_COSTA_ESRI } }, layers: capas },
  })
}

// Respaldo si el fondo de Esri no responde: la silueta de las islas del servicio de provincias (costa poco precisa).
function capaDeIslas(): FeatureLayer {
  return new FeatureLayer({
    url: URL_ISLAS,
    title: 'Islas',
    popupEnabled: false,
    minScale: 0,
    maxScale: 0,
    renderer: new SimpleRenderer({
      symbol: new SimpleFillSymbol({
        color: COLOR_TIERRA,
        outline: new SimpleLineSymbol({ color: [140, 150, 162, 1], width: 0.8 }),
      }),
    }),
  })
}

// Manzanas de la ciudad, sin ventana de detalles.
function capaDeManzanas(): FeatureLayer {
  return new FeatureLayer({
    url: urlDeCapa(ID_CAPA_MANZANAS),
    title: 'Manzanas',
    popupEnabled: false,
    renderer: new SimpleRenderer({
      symbol: new SimpleFillSymbol({
        color: [226, 222, 214, 1],
        outline: new SimpleLineSymbol({ color: [165, 158, 148, 1], width: 0.6 }),
      }),
    }),
  })
}

// Búsqueda por código serial: el código del poste y el número del transformador, directo en el servicio de Geomática.
const CAMPOS_BUSQUEDA = [
  { capa: 11, campo: 'CODIGOELEMENTO', tipo: 'Poste' },
  { capa: 5, campo: 'TRAFO', tipo: 'Transformador' },
]
const ZOOM_BUSQUEDA = 19
const MAXIMO_RESULTADOS = 10

interface ResultadoBusqueda {
  codigo: string
  tipo: string
  lon: number
  lat: number
}

// Busca un código en las capas de postes y transformadores. Primero exacto; si no hay, por coincidencia parcial (desde 3 letras).
async function buscarElementos(texto: string): Promise<ResultadoBusqueda[]> {
  const limpio = texto.trim().toUpperCase().replace(/'/g, "''")
  const consultar = async (exacto: boolean): Promise<ResultadoBusqueda[]> => {
    const porCapa = await Promise.all(
      CAMPOS_BUSQUEDA.map(async ({ capa, campo, tipo }) => {
        const parametros = new URLSearchParams({
          where: exacto ? `UPPER(${campo}) = '${limpio}'` : `UPPER(${campo}) LIKE '%${limpio}%'`,
          outFields: campo,
          returnGeometry: 'true',
          outSR: '4326',
          f: 'json',
        })
        const respuesta = await fetch(`${SERVICIO_GIS}/${capa}/query?${parametros.toString()}`)
        if (!respuesta.ok) throw new Error('El servicio de Geomática no respondió.')
        const datos = (await respuesta.json()) as {
          error?: unknown
          features?: { attributes: Record<string, string | null>; geometry?: { x: number; y: number } }[]
        }
        if (datos.error) throw new Error('El servicio de Geomática no pudo hacer la búsqueda.')
        return (datos.features ?? []).flatMap((e) =>
          e.geometry && e.attributes[campo]
            ? [{ codigo: String(e.attributes[campo]), tipo, lon: e.geometry.x, lat: e.geometry.y }]
            : [],
        )
      }),
    )
    return porCapa.flat()
  }
  const exactos = await consultar(true)
  if (exactos.length > 0 || limpio.length < 3) return exactos.slice(0, MAXIMO_RESULTADOS)
  return (await consultar(false)).slice(0, MAXIMO_RESULTADOS)
}

// Solo se muestran las redes de media y baja tensión (aéreas y subterráneas), los postes, los transformadores y los
// pozos (la capa Estructura Subterránea, que también trae cámaras).
const CAPAS_VISIBLES = [6, 7, 8, 9, 11, 5, 15]

// Pozos: el servicio los dibuja desde 1:1.500 (zoom 19). Aquí se ven desde el zoom 18 (1:2.256 queda por debajo de
// 1:2.500), con un icono un poco más chico que el de los postes (ver ladoDeIconoDePozo).
const ID_POZOS = 15
const ID_POSTES = 11
const ESCALA_MINIMA_POZOS = 2500

// Vista del formulario de solicitud: Santa Cruz.
const CENTRO: [number, number] = [-90.4, -0.7]
const ZOOM_INICIAL = 11
// Vista de la pantalla principal: siempre en el zoom 9, centrada en el archipiélago. En una pantalla grande se ven
// todas las islas (menos Darwin y Wolf, muy al norte); en una pequeña hay que mover el mapa para ver las del borde.
const CENTRO_ARCHIPIELAGO: [number, number] = [-90.6, -0.4]
const ZOOM_PRINCIPAL = 9
const ZOOM_MAXIMO = 19
// Menor zoom desde el que se puede marcar el área de trabajo: más lejos los puntos quedarían muy imprecisos.
const ZOOM_MINIMO_PARA_MARCAR = 16
// Los símbolos miden lo mismo en cualquier zoom. Una imagen de N píxeles se dibuja a N píxeles (1 píxel = 0,75 puntos).
const PUNTOS_POR_PIXEL = 0.75
const VERTICES_MAXIMOS = 200
// Capas que aparecen encendidas al abrir el mapa. Todas vienen marcadas: el usuario desmarca lo que no quiere ver.
const CAPAS_INICIALES: number[] = CAPAS_VISIBLES

// Muestra un símbolo de la leyenda: el icono del visor, o una muestra de color.
function SimboloVisual({ simbolo }: { simbolo: Simbolo }) {
  if (simbolo.tipo === 'imagen') {
    return <img src={simbolo.src} alt="" width={simbolo.ancho * 2} height={simbolo.alto * 2} />
  }
  if (simbolo.tipo === 'linea') {
    return <span className="leyenda-linea" style={{ background: simbolo.color, height: Math.max(3, simbolo.grosor) }} />
  }
  if (simbolo.tipo === 'area') {
    return <span className="leyenda-area" style={{ background: simbolo.relleno, borderColor: simbolo.borde }} />
  }
  return <span className="leyenda-punto" style={{ background: simbolo.color }} />
}

// Filtro de tipos para el servicio: solo se piden los tipos marcados en la leyenda.
function expresionDeTipos(sim: SimbologiaCapa | undefined, marcados: string[]): string | null {
  if (!sim?.campo) return null
  const todos = sim.leyenda.map((item) => item.valor)
  if (todos.length > 0 && todos.every((v) => marcados.includes(v))) return null
  if (marcados.length === 0) return '1=0'
  const numerico = sim.campo === 'SUBTIPO' && marcados.every((v) => /^\d+$/.test(v))
  const lista = (valores: string[]) => valores.map((v) => (numerico ? v : `'${v.replace(/'/g, "''")}'`)).join(',')
  const conocidos = marcados.filter((v) => v !== VALOR_SIN_ALIMENTADOR)
  const partes: string[] = []
  if (conocidos.length > 0) partes.push(`${sim.campo} IN (${lista(conocidos)})`)
  // "Sin alimentador": los tramos con el campo vacío o con un valor que no está en la leyenda.
  if (marcados.includes(VALOR_SIN_ALIMENTADOR)) {
    const delServicio = todos.filter((v) => v !== VALOR_SIN_ALIMENTADOR)
    partes.push(`${sim.campo} IS NULL`)
    if (delServicio.length > 0) partes.push(`${sim.campo} NOT IN (${lista(delServicio)})`)
  }
  return partes.join(' OR ')
}

// Orden de dibujo: manzanas y calles debajo, redes en medio y elementos puntuales encima.
function ordenDeCapa(geometria: string): number {
  if (geometria === 'poligono') return 0
  if (geometria === 'linea') return 1
  return 2
}

// Medidas reales de un PNG en base64 (están en su encabezado), o null si no se pueden leer.
function dimensionesPng(imagen: string): { ancho: number; alto: number } | null {
  const prefijo = 'data:image/png;base64,'
  if (!imagen.startsWith(prefijo)) return null
  try {
    const bytes = atob(imagen.slice(prefijo.length, prefijo.length + 32))
    if (bytes.length < 24) return null
    const leer = (i: number) =>
      ((bytes.charCodeAt(i) << 24) | (bytes.charCodeAt(i + 1) << 16) | (bytes.charCodeAt(i + 2) << 8) | bytes.charCodeAt(i + 3)) >>> 0
    return { ancho: leer(16), alto: leer(20) }
  } catch {
    return null
  }
}

// Símbolo de un icono propio: a su tamaño real de imagen, sin ampliarlo (no se pixela) y sin deformar su proporción.
function simboloPropio(icono: IconoPersonal): PictureMarkerSymbol {
  const real = dimensionesPng(icono.imagen)
  const ancho = real?.ancho ?? icono.ancho
  const alto = real?.alto ?? icono.alto
  return new PictureMarkerSymbol({ url: icono.imagen, width: ancho * PUNTOS_POR_PIXEL, height: alto * PUNTOS_POR_PIXEL })
}

// Copia de un icono con otro tamaño, con la misma proporción: su lado mayor pasa a medir `lado` puntos.
function conLadoMayor(icono: PictureMarkerSymbol, lado: number): PictureMarkerSymbol {
  const copia = icono.clone()
  const factor = lado / Math.max(icono.width, icono.height, 1)
  copia.width = icono.width * factor
  copia.height = icono.height * factor
  return copia
}

// Aplica el estilo de una capa: iconos propios (tamaño fijo) y grosor de las redes (según el zoom).
function estilizarRenderer(
  capa: FeatureLayer,
  id: number,
  iconos: IconoPersonal[],
  original: FeatureLayer['renderer'],
  grosorRedes: number,
) {
  // Sin renderizador original (la capa aún no lo tiene) no se toca nada.
  if (!original) return
  if (original.type !== 'unique-value') {
    capa.set({ renderer: original })
    return
  }
  const copia = original.clone()
  // El servicio da un color a cada alimentador y no tiene símbolo por defecto: los tramos sin alimentador (o con uno sin
  // color) no se dibujaban, y quedaban calles sin red. Esos tramos se dibujan en gris, con el mismo grosor.
  if (CAPAS_DE_REDES.includes(id)) {
    copia.defaultSymbol = new SimpleLineSymbol({ color: COLOR_TRAMO_SIN_ALIMENTADOR, width: grosorRedes })
    copia.defaultLabel = 'Sin alimentador'
  }
  copia.uniqueValueInfos = (original.uniqueValueInfos ?? []).map((info) => {
    const valor = String(info.value)
    const propio = iconos.find((i) => i.capa === id && (i.valor === valor || i.valor === '*'))
    const nueva = info.clone()
    if (propio) {
      nueva.symbol = simboloPropio(propio)
    } else if (CAPAS_DE_REDES.includes(id) && info.symbol?.type === 'simple-line') {
      // Las redes se ven más anchas, con el mismo color de cada alimentador.
      nueva.symbol = new SimpleLineSymbol({ color: info.symbol.color, width: grosorRedes, style: info.symbol.style })
    } else if (id === ID_POZOS && info.symbol?.type === 'picture-marker') {
      // Un poco más chico que los postes: sigue el tamaño de su icono propio, si lo tienen.
      const ladosDePostes = iconos
        .filter((i) => i.capa === ID_POSTES)
        .map((i) => {
          const real = dimensionesPng(i.imagen)
          return Math.max(real?.ancho ?? i.ancho, real?.alto ?? i.alto) * PUNTOS_POR_PIXEL
        })
      nueva.symbol = conLadoMayor(info.symbol, ladoDeIconoDePozo(ladosDePostes))
    } else {
      return info
    }
    return nueva
  })
  capa.set({ renderer: copia })
}

interface Props {
  poligono: Vertice[] | null
  onCambiar: (poligono: Vertice[] | null) => void
  // Solo mostrar el mapa para moverse por él: sin marcar, sin barra ni panel de capas.
  soloVer?: boolean
  // Áreas de trabajo a dibujar (solo en la vista de visualizar áreas).
  areas?: AreaDeTrabajo[]
  // Mapa principal con herramientas para marcar el área (botones, puntos movibles y botón Solicitar). Va con soloVer.
  editable?: boolean
  // Botón Solicitar de las herramientas: lleva al formulario con el área ya marcada.
  onSolicitar?: () => void
}

// Mapa para marcar el área donde se usarán los materiales. Sin mapa de calles: solo la costa de las islas, las manzanas y las capas de la red.
// Las capas de la red son las del servicio, con su simbología; los iconos propios los asigna el administrador.
export default function MapaSolicitud({ poligono, onCambiar, soloVer = false, areas, editable = false, onSolicitar }: Props) {
  const soloVerRef = useRef(soloVer)
  // Si el mapa deja marcar y mover los puntos del área, y si está en modo de marcar (cada clic agrega un punto).
  const puedeEditarRef = useRef(editable)
  const marcandoRef = useRef(false)
  const contenedor = useRef<HTMLDivElement>(null)
  const vista = useRef<MapView | null>(null)
  const dibujo = useRef<GraphicsLayer | null>(null)
  const areasCapa = useRef<GraphicsLayer | null>(null)
  const busquedaCapa = useRef<GraphicsLayer | null>(null)
  const sketch = useRef<SketchViewModel | null>(null)
  const capasGis = useRef(new Map<number, FeatureLayer>())
  const originales = useRef(new Map<number, FeatureLayer['renderer']>())
  // Iconos propios vigentes, para aplicarlos al crear una capa.
  const iconosRef = useRef<IconoPersonal[]>([])
  const grosorRef = useRef(grosorDeRedes(ZOOM_INICIAL))
  const areasRef = useRef<AreaDeTrabajo[]>([])
  // Mientras el mapa cancela la edición del polígono, sus eventos no deben guardar nada.
  const cancelandoRef = useRef(false)

  // Referencias a lo último que vio el mapa, para usarlo dentro de sus eventos.
  const poligonoActual = useRef(poligono)
  const alCambiar = useRef(onCambiar)

  const [capas, setCapas] = useState<CapaMapa[]>([])
  const [activas, setActivas] = useState<number[]>(CAPAS_INICIALES)
  const [aviso, setAviso] = useState<string | null>(null)
  const [simbologia, setSimbologia] = useState<Record<number, SimbologiaCapa>>({})
  const [areaElegida, setAreaElegida] = useState<AreaDeTrabajo | null>(null)
  const [leyendaAbierta, setLeyendaAbierta] = useState(false)
  const [marcando, setMarcando] = useState(false)
  const [zoomActual, setZoomActual] = useState(ZOOM_INICIAL)
  // Tipos de elemento marcados en la leyenda, con la clave 'capa|valor'. Se llenan al cargar la simbología.
  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set())
  const [iconos, setIconos] = useState<IconoPersonal[]>([])
  // Buscador de códigos seriales.
  const [textoBusqueda, setTextoBusqueda] = useState('')
  const [resultados, setResultados] = useState<ResultadoBusqueda[]>([])
  const [mensajeBusqueda, setMensajeBusqueda] = useState<string | null>(null)
  const [buscando, setBuscando] = useState(false)

  // Mantiene las referencias al día después de cada dibujo, sin escribirlas durante el render.
  useEffect(() => {
    poligonoActual.current = poligono
    alCambiar.current = onCambiar
  })

  // Crear el mapa una sola vez.
  useEffect(() => {
    if (!contenedor.current || vista.current) return
    const capasMapa = capasGis.current
    const originalesMapa = originales.current
    // Sin mapa de fondo. Sin él, el mapa no trae escalas de zoom: se usan las estándar.
    const mapa = new EsriMap({})
    const view = new MapView({
      container: contenedor.current,
      map: mapa,
      center: soloVerRef.current ? CENTRO_ARCHIPIELAGO : CENTRO,
      zoom: soloVerRef.current ? ZOOM_PRINCIPAL : ZOOM_INICIAL,
      // Color del mar.
      background: { color: COLOR_MAR },
      constraints: { lods: TileInfo.create().lods, maxZoom: ZOOM_MAXIMO },
    })
    const dibujoCapa = new GraphicsLayer({ title: 'Polígono' })
    const areasGrafico = new GraphicsLayer({ title: 'Áreas de trabajo' })
    const busquedaGrafico = new GraphicsLayer({ title: 'Resultado de la búsqueda' })
    mapa.addMany([capaDeManzanas(), dibujoCapa, areasGrafico, busquedaGrafico])
    busquedaCapa.current = busquedaGrafico
    // La costa va debajo de todo. Si el fondo de Esri no responde, se usa la silueta de provincias.
    let activo = true
    crearCapaDeCosta()
      .then((costa) => {
        if (activo) mapa.add(costa, 0)
      })
      .catch(() => {
        if (activo) mapa.add(capaDeIslas(), 0)
      })
    dibujo.current = dibujoCapa
    areasCapa.current = areasGrafico
    vista.current = view
    // Señal para las pruebas y para no tomar clics antes de que el mapa esté listo.
    view.when(() => contenedor.current?.setAttribute('data-listo', 'true'))

    // Vértices del polígono: se arrastran con la herramienta de ajuste.
    sketch.current = new SketchViewModel({
      layer: dibujoCapa,
      view,
      updateOnGraphicClick: false,
      defaultUpdateOptions: { tool: 'reshape' },
    })
    sketch.current.on('update', (evento) => {
      // Se guarda al soltar un punto (o al terminar la edición), para que los puntos y el contador se actualicen en el acto.
      const tipo = evento.toolEventInfo?.type
      const soltado = tipo === 'reshape-stop' || tipo === 'move-stop'
      if ((evento.state !== 'complete' && !soltado) || !puedeEditarRef.current || cancelandoRef.current) return
      const geometria = evento.graphics[0]?.geometry as Polygon | undefined
      if (!geometria) return
      const geografica = geometria.spatialReference.isWGS84
        ? geometria
        : (webMercatorUtils.webMercatorToGeographic(geometria) as Polygon)
      const anillo = geografica.rings[0] ?? []
      // El último punto repite al primero para cerrar el anillo.
      const nuevo: Vertice[] = anillo.slice(0, -1).map(([lon, lat]) => [lat, lon])
      poligonoActual.current = nuevo
      alCambiar.current(nuevo)
    })

    // initial: lee el zoom real desde el principio (el mapa puede abrir en un zoom distinto al de la constante inicial).
    // Si se aleja por debajo del zoom 16 mientras se marca, termina el modo de marcar.
    reactiveUtils.watch(() => view.zoom, (z) => {
      if (Math.round(z) < ZOOM_MINIMO_PARA_MARCAR) setMarcando(false)
    })
    reactiveUtils.watch(() => view.zoom, (z) => setZoomActual(Math.round(z)), { initial: true })
    // Al cambiar el zoom, solo se vuelve a dibujar el grosor de las redes.
    reactiveUtils.watch(() => view.zoom, (z) => {
      const grosor = grosorDeRedes(z)
      if (Math.abs(grosor - grosorRef.current) < 0.1) return
      grosorRef.current = grosor
      for (const [id, capaGis] of capasGis.current) {
        if (!CAPAS_DE_REDES.includes(id)) continue
        estilizarRenderer(capaGis, id, iconosRef.current, originales.current.get(id) ?? null, grosor)
      }
    }, { initial: true })
    // Un doble clic no debe acercar el mapa: al marcar puntos, dos clics seguidos son dos puntos.
    view.on('double-click', (evento) => evento.stopPropagation())
    // immediate-click responde al soltar el botón, sin esperar la ventana de doble clic: dos clics seguidos son dos puntos.
    view.on('immediate-click', (evento) => {
      if (!marcandoRef.current) {
        // El minimapa de la solicitud no responde a clics.
        if (!soloVerRef.current) return
        view.hitTest(evento).then((resultado) => {
          // Un clic en cualquier otra parte del mapa quita la marca del elemento buscado.
          const marca = busquedaCapa.current
          const sobreLaMarca = resultado.results.some((r) => r.type === 'graphic' && r.graphic.layer === marca)
          if (marca && !sobreLaMarca && marca.graphics.length > 0) {
            marca.removeAll()
            setMensajeBusqueda(null)
            setResultados([])
          }
          // En la vista de áreas, un clic sobre un área abre su panel.
          const hit = resultado.results.find((r) => r.type === 'graphic' && r.graphic.attributes?.areaIndex !== undefined)
          if (hit?.type !== 'graphic') return
          const area = areasRef.current[hit.graphic.attributes.areaIndex as number]
          if (area) setAreaElegida(area)
        })
        return
      }
      // Con el mapa más alejado que el zoom 16 no se agregan puntos.
      if (Math.round(view.zoom) < ZOOM_MINIMO_PARA_MARCAR) return
      const punto = webMercatorUtils.webMercatorToGeographic(evento.mapPoint) as Point
      const actual = poligonoActual.current ?? []
      if (actual.length >= VERTICES_MAXIMOS) {
        setAviso(`Se pueden marcar hasta ${VERTICES_MAXIMOS} puntos.`)
        return
      }
      // Se actualiza la referencia de inmediato: dos clics seguidos no deben perder puntos.
      const nuevo: Vertice[] = [...actual, [punto.y, punto.x]]
      poligonoActual.current = nuevo
      alCambiar.current(nuevo)
    })

    return () => {
      activo = false
      sketch.current?.destroy()
      sketch.current = null
      view.destroy()
      vista.current = null
      capasMapa.clear()
      originalesMapa.clear()
    }
  }, [])

  useEffect(() => {
    soloVerRef.current = soloVer
    puedeEditarRef.current = editable
  }, [soloVer, editable])

  // Al marcar puntos no se abren las ventanas de detalles de los elementos.
  useEffect(() => {
    marcandoRef.current = marcando
    vista.current?.set({ popupEnabled: !marcando })
  }, [marcando])

  // Simbología del visor, una sola vez.
  useEffect(() => {
    let vigente = true
    cargarSimbologia()
      .then((datos) => {
        if (vigente) setSimbologia(datos)
      })
      .catch(() => undefined)
    return () => {
      vigente = false
    }
  }, [])

  // Lista de capas del servicio.
  useEffect(() => {
    let vigente = true
    listarCapasMapa()
      .then((datos) => {
        if (vigente) setCapas(datos.filter((c) => CAPAS_VISIBLES.includes(c.id)))
      })
      .catch((err: Error) => {
        if (vigente) setAviso(err.message)
      })
    return () => {
      vigente = false
    }
  }, [])

  // Iconos propios asignados por el administrador.
  useEffect(() => {
    listarIconosPersonales()
      .then(setIconos)
      .catch(() => undefined)
  }, [])

  // Crea una capa del servicio por cada capa de la lista, con sus etiquetas.
  useEffect(() => {
    const view = vista.current
    if (!view || capas.length === 0 || !soloVerRef.current) return
    // Los pozos van debajo de los postes y transformadores: son más grandes y no deben taparlos.
    const ordenadas = [...capas].sort(
      (a, b) => ordenDeCapa(a.geometria) - ordenDeCapa(b.geometria) || Number(b.id === ID_POZOS) - Number(a.id === ID_POZOS),
    )
    for (const capa of ordenadas) {
      if (capasGis.current.has(capa.id)) continue
      const etiqueta = ETIQUETAS[capa.id]
      const capaGis = new FeatureLayer({
        url: urlDeCapa(capa.id),
        title: capa.nombre,
        outFields: ['*'],
        popupTemplate: plantillaDeDetalles(capa.id),
        popupEnabled: DETALLES[capa.id] !== undefined,
        definitionExpression: combinarFiltros(FILTRO_FIJO[capa.id]),
        visible: activas.includes(capa.id),
        // Los pozos se ven desde el zoom 18, no solo desde el 19 como en el servicio.
        ...(capa.id === ID_POZOS ? { minScale: ESCALA_MINIMA_POZOS, maxScale: 0 } : {}),
        labelingInfo: etiqueta
          ? [
              new LabelClass({
                labelExpressionInfo: { expression: `DefaultValue($feature.${etiqueta}, '')` },
                symbol: new TextSymbol({
                  color: '#1f2d4a',
                  haloColor: '#ffffff',
                  haloSize: 1.5,
                  font: { size: 9, weight: 'bold' },
                }),
                labelPlacement: 'below-center',
              }),
            ]
          : undefined,
      })
      capasGis.current.set(capa.id, capaGis)
      ;(view.map as EsriMap).add(capaGis)
      capaGis.load().then(() => {
        const original = capaGis.renderer ? capaGis.renderer.clone() : null
        originales.current.set(capa.id, original)
        estilizarRenderer(capaGis, capa.id, iconosRef.current, original, grosorRef.current)
      }).catch(() => undefined)
    }
    // Las capas se crean una vez: las listas que llegan después solo añaden las que faltan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capas])

  // Al encender o apagar una capa, se muestra u oculta en el mapa.
  useEffect(() => {
    for (const [id, capaGis] of capasGis.current) {
      capaGis.set({ visible: activas.includes(id) })
    }
  }, [activas])

  // Los tipos marcados en la leyenda filtran cada capa en el servicio.
  useEffect(() => {
    for (const [id, capaGis] of capasGis.current) {
      const marcados = (simbologia[id]?.leyenda ?? []).map((item) => item.valor).filter((v) => seleccionados.has(`${id}|${v}`))
      capaGis.set({ definitionExpression: combinarFiltros(FILTRO_FIJO[id], expresionDeTipos(simbologia[id], marcados)) })
    }
  }, [seleccionados, simbologia])

  // Cuando cambian los iconos propios, se aplican a las capas ya cargadas.
  useEffect(() => {
    for (const [id, capaGis] of capasGis.current) {
      estilizarRenderer(capaGis, id, iconos, originales.current.get(id) ?? null, grosorRef.current)
    }
    iconosRef.current = iconos
  }, [iconos])

  // Al cargar la simbología, todos los tipos quedan marcados (solo la primera vez).
  const seleccionInicial = useRef(false)
  useEffect(() => {
    if (seleccionInicial.current || Object.keys(simbologia).length === 0) return
    seleccionInicial.current = true
    const todos = new Set<string>()
    for (const [capa, sim] of Object.entries(simbologia)) {
      for (const item of sim.leyenda) todos.add(`${capa}|${item.valor}`)
    }
    setSeleccionados(todos)
  }, [simbologia])

  // Dibuja el polígono y sus vértices. En la pantalla de solicitud, el polígono se puede reajustar.
  useEffect(() => {
    const grupo = dibujo.current
    if (!grupo) return
    cancelandoRef.current = true
    sketch.current?.cancel()
    cancelandoRef.current = false
    grupo.removeAll()
    const puntos = poligono ?? []
    const verde = '#1b6b3a'
    if (puntos.length >= 3) {
      const anillo = [...puntos, puntos[0]].map(([lat, lon]) => [lon, lat])
      const area = new Graphic({
        geometry: new Polygon({ rings: [anillo], spatialReference: { wkid: 4326 } }),
        symbol: new SimpleFillSymbol({ color: [27, 107, 58, 0.2], outline: new SimpleLineSymbol({ color: verde, width: 2 }) }),
      })
      grupo.add(area)
      if (puedeEditarRef.current) sketch.current?.update(area, { tool: 'reshape' })
    } else if (puntos.length === 2) {
      grupo.add(
        new Graphic({
          geometry: new Polyline({ paths: [puntos.map(([lat, lon]) => [lon, lat])], spatialReference: { wkid: 4326 } }),
          symbol: new SimpleLineSymbol({ color: verde, width: 2, style: 'dash' }),
        }),
      )
    }
    for (const [lat, lon] of puntos) {
      grupo.add(
        new Graphic({
          geometry: new Point({ x: lon, y: lat, spatialReference: { wkid: 4326 } }),
          symbol: new SimpleMarkerSymbol({ style: 'circle', size: 10, color: verde, outline: { color: '#ffffff', width: 1.5 } }),
        }),
      )
    }
  }, [poligono])

  // Visualizar áreas de trabajo: cada una se dibuja con su número, y al hacer clic abre su panel.
  useEffect(() => {
    const capa = areasCapa.current
    if (!soloVer || !capa || !areas) return
    areasRef.current = areas
    // Si el área abierta ya no cumple el filtro, su panel se cierra.
    setAreaElegida((actual) => (actual && areas.some((a) => a.numero === actual.numero) ? actual : null))
    capa.removeAll()
    for (const [indice, area] of areas.entries()) {
      const anillo = [...area.poligono, area.poligono[0]].map(([lat, lon]) => [lon, lat])
      const geometria = new Polygon({ rings: [anillo], spatialReference: { wkid: 4326 } })
      capa.add(
        new Graphic({
          geometry: geometria,
          attributes: { areaIndex: indice },
          symbol: new SimpleFillSymbol({
            color: [240, 101, 149, 0.5],
            outline: new SimpleLineSymbol({ color: '#c2255c', width: 3 }),
          }),
        }),
      )
      const centro = geometria.extent?.center
      if (centro) {
      capa.add(
        new Graphic({
          geometry: centro,
          attributes: { areaIndex: indice },
          symbol: new TextSymbol({
            text: area.numero,
            color: '#ffffff',
            haloColor: '#c2255c',
            haloSize: 2,
            font: { size: 11, weight: 'bold' },
          }),
        }),
      )
      }
    }
    // Cuántas áreas quedaron dibujadas (lo usan las pruebas para comprobar el filtro).
    contenedor.current?.setAttribute('data-areas-dibujadas', String(areas.length))
    if (areas.length > 0 && vista.current) {
      const geometrias = capa.graphics.toArray().flatMap((g) => (g.geometry ? [g.geometry] : []))
      vista.current.goTo(geometrias, { duration: 500 }).catch(() => undefined)
    }
  }, [areas, soloVer])

  // Encuadra un área en el mapa.
  function encuadrarArea(puntos: Vertice[]) {
    const geometria = new Polyline({ paths: [puntos.map(([lat, lon]) => [lon, lat])], spatialReference: { wkid: 4326 } })
    vista.current?.goTo(geometria, { duration: 500 }).catch(() => undefined)
  }

  // El área de una solicitud (en el historial) o la del minimapa se centra en el mapa. Mientras se marca, el mapa no se mueve solo.
  useEffect(() => {
    if (editable || !poligono || poligono.length < 2) return
    encuadrarArea(poligono)
  }, [poligono, editable])

  // Al volver al mapa principal con un área ya marcada, se encuadra una vez.
  useEffect(() => {
    if (editable && poligono && poligono.length >= 3) encuadrarArea(poligono)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function alternarTipo(capa: number, valor: string) {
    const clave = `${capa}|${valor}`
    setSeleccionados((actual) => {
      const nuevo = new Set(actual)
      if (nuevo.has(clave)) nuevo.delete(clave)
      else nuevo.add(clave)
      return nuevo
    })
  }

  function alternarCapa(id: number) {
    setActivas((actual) => (actual.includes(id) ? actual.filter((c) => c !== id) : [...actual, id]))
  }

  // Acerca el mapa al elemento encontrado y lo marca con un aro y su código.
  function irAlElemento(resultado: ResultadoBusqueda) {
    const view = vista.current
    const capa = busquedaCapa.current
    if (!view || !capa) return
    const punto = new Point({ x: resultado.lon, y: resultado.lat, spatialReference: { wkid: 4326 } })
    capa.removeAll()
    capa.add(
      new Graphic({
        geometry: punto,
        symbol: new SimpleMarkerSymbol({
          style: 'circle',
          size: 26,
          color: [255, 255, 255, 0],
          outline: { color: [214, 40, 40, 1], width: 3 },
        }),
      }),
    )
    capa.add(
      new Graphic({
        geometry: punto,
        symbol: new TextSymbol({
          text: resultado.codigo,
          color: [214, 40, 40, 1],
          haloColor: [255, 255, 255, 1],
          haloSize: 2,
          yoffset: 24,
          font: { size: 12, weight: 'bold' },
        }),
      }),
    )
    // La marca queda por encima de las capas de la red.
    ;(view.map as EsriMap).reorder(capa, (view.map as EsriMap).layers.length - 1)
    view.goTo({ target: punto, zoom: ZOOM_BUSQUEDA }, { duration: 900 }).catch(() => undefined)
    setResultados([])
    setMensajeBusqueda(`${resultado.tipo} ${resultado.codigo}`)
  }

  function buscarCodigo(evento: React.FormEvent) {
    evento.preventDefault()
    const texto = textoBusqueda.trim()
    if (texto === '') {
      setMensajeBusqueda('Escribe un código serial.')
      return
    }
    setBuscando(true)
    setResultados([])
    setMensajeBusqueda(null)
    buscarElementos(texto)
      .then((encontrados) => {
        if (encontrados.length === 0) setMensajeBusqueda('No se encontró ningún elemento con ese código.')
        else if (encontrados.length === 1) irAlElemento(encontrados[0])
        else {
          setResultados(encontrados)
          setMensajeBusqueda(`${encontrados.length} coincidencias: elige una.`)
        }
      })
      .catch((err: Error) => setMensajeBusqueda(err.message))
      .finally(() => setBuscando(false))
  }

  const puntos = poligono?.length ?? 0
  const zoomSuficiente = zoomActual >= ZOOM_MINIMO_PARA_MARCAR

  const leyenda = (
    <div className="leyenda-mapa">
      <button type="button" className="boton-leyenda" aria-expanded={leyendaAbierta} onClick={() => setLeyendaAbierta((v) => !v)}>
        Leyenda
      </button>
      {leyendaAbierta && (
        <div className="leyenda-panel" role="region" aria-label="Leyenda del mapa">
          <p className="leyenda-ayuda">Elige qué capas y tipos ver.</p>
          {capas.map((c) => {
            const encendida = activas.includes(c.id)
            const sim = simbologia[c.id]
            return (
              <section key={c.id} className="leyenda-capa">
                <label className="leyenda-capa-titulo">
                  <input type="checkbox" checked={encendida} onChange={() => alternarCapa(c.id)} />
                  <h4>{c.nombre}</h4>
                </label>
                {encendida && !sim && <p className="sub">Cargando…</p>}
                {encendida && sim && sim.leyenda.length === 0 && (
                  <div className="leyenda-item">
                    <SimboloVisual simbolo={sim.porDefecto} />
                    <span>{c.nombre}</span>
                  </div>
                )}
                {encendida &&
                  sim?.leyenda.map((item) => {
                    const propio = iconos.find((i) => i.capa === c.id && i.valor === item.valor)
                    const visible = seleccionados.has(`${c.id}|${item.valor}`)
                    return (
                      <label key={item.valor} className="leyenda-item">
                        <input type="checkbox" checked={visible} onChange={() => alternarTipo(c.id, item.valor)} />
                        {propio ? (
                          <img src={propio.imagen} alt="" width={propio.ancho} height={propio.alto} />
                        ) : (
                          <SimboloVisual simbolo={item.simbolo} />
                        )}
                        <span>{item.etiqueta}</span>
                      </label>
                    )
                  })}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )

  if (soloVer) {
    return (
      <div className="mapa-pantalla">
        <div ref={contenedor} className="mapa-contenedor" role="application" aria-label="Mapa de Galápagos" />
        <div className="indicador-zoom" aria-live="polite">
          Zoom {zoomActual} · {Math.round((zoomActual / ZOOM_MAXIMO) * 100)} %
        </div>
        {aviso && <p className="mensaje aviso" role="status">{aviso}</p>}
        {editable && !zoomSuficiente && (
          <p className="mensaje aviso" role="status" data-aviso-zoom>
            Acerca el mapa al zoom {ZOOM_MINIMO_PARA_MARCAR} o más para marcar el área.
          </p>
        )}
        {leyenda}
        <div className="columna-mapa">
        <form className="busqueda-mapa" role="search" onSubmit={buscarCodigo}>
          <div className="busqueda-fila">
            <input
              type="search"
              aria-label="Buscar poste o transformador"
              placeholder="Buscar poste o transformador…"
              maxLength={40}
              value={textoBusqueda}
              onChange={(e) => setTextoBusqueda(e.target.value)}
            />
            <button type="submit" disabled={buscando}>
              {buscando ? 'Buscando…' : 'Buscar'}
            </button>
          </div>
          {mensajeBusqueda && (
            <p className="busqueda-mensaje" role="status">
              {mensajeBusqueda}
            </p>
          )}
          {resultados.length > 1 && (
            <ul className="busqueda-lista">
              {resultados.map((r) => (
                <li key={`${r.tipo}-${r.codigo}-${r.lon}`}>
                  <button type="button" onClick={() => irAlElemento(r)}>
                    <strong>{r.codigo}</strong> <span>{r.tipo}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </form>
        {editable && (
          <div className="herramientas-area" role="toolbar" aria-label="Marcar área de trabajo" data-puntos={puntos} data-marcando={marcando}>
            <button
              type="button"
              aria-label="Marcar"
              disabled={!zoomSuficiente}
              title={
                !zoomSuficiente
                  ? `Marcar: acerca el mapa al zoom ${ZOOM_MINIMO_PARA_MARCAR} o más`
                  : marcando
                    ? 'Marcar: terminar de marcar puntos'
                    : 'Marcar: agregar puntos del área en el mapa'
              }
              aria-pressed={marcando}
              className={marcando ? 'activo' : ''}
              onClick={() => setMarcando((v) => !v)}
            >
              <IconoMarcar />
            </button>
            <button
              type="button"
              aria-label="Deshacer"
              title="Deshacer: quitar el último punto"
              disabled={puntos === 0}
              onClick={() => onCambiar(puntos > 1 ? (poligono ?? []).slice(0, -1) : null)}
            >
              <IconoDeshacer />
            </button>
            <button type="button" aria-label="Borrar" title="Borrar: quitar toda el área" disabled={puntos === 0} onClick={() => onCambiar(null)}>
              <IconoBorrar />
            </button>
            <button
              type="button"
              className="principal"
              aria-label="Solicitar"
              title="Solicitar: ir al formulario con el área marcada"
              disabled={puntos < 3}
              onClick={() => onSolicitar?.()}
            >
              <IconoSolicitar />
            </button>
          </div>
        )}
        </div>
        {areaElegida && (
          <aside className="panel-area" aria-label="Detalles del área de trabajo">
            <div className="panel-area-cabecera">
              <strong>{areaElegida.numero}</strong>
              <button type="button" className="boton-texto" aria-label="Cerrar" onClick={() => setAreaElegida(null)}>
                ×
              </button>
            </div>
            <dl>
              <dt>Categoría</dt>
              <dd>{areaElegida.categoria}{areaElegida.subcategoria ? ` · ${areaElegida.subcategoria}` : ''}</dd>
              <dt>Unidades</dt>
              <dd>{areaElegida.unidades}</dd>
              {areaElegida.proyecto && (
                <>
                  <dt>Proyecto</dt>
                  <dd>{areaElegida.proyecto}</dd>
                </>
              )}
              <dt>Motivo</dt>
              <dd>{areaElegida.detalles}</dd>
              <dt>Fecha</dt>
              <dd>{FECHA.format(new Date(areaElegida.creadoEn))}</dd>
              <dt>Solicitante</dt>
              <dd>
                {areaElegida.nombreSolicitante
                  ? `${areaElegida.nombreSolicitante} (${areaElegida.solicitante})`
                  : areaElegida.solicitante}
              </dd>
            </dl>
          </aside>
        )}
      </div>
    )
  }

  // Minimapa del formulario de solicitud: solo muestra el área marcada en el mapa principal, sin barra ni filtros.
  return (
    <div className="mapa-solicitud">
      <div ref={contenedor} className="mapa-contenedor" role="application" aria-label="Mapa del área de trabajo" />
      {aviso && <p className="mensaje aviso" role="status">{aviso}</p>}
    </div>
  )
}
