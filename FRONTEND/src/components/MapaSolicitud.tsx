import { useEffect, useRef, useState } from 'react'
import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {
  cargarCapa,
  cargarSimbologia,
  imagenDeMapa,
  listarCapasMapa,
  listarIconosPersonales,
  type AreaMapa,
  type CapaMapa,
  type IconoPersonal,
  type Simbolo,
  type SimbologiaCapa,
} from '../api/mapa'
import '../mapa.css'
import type { AreaDeTrabajo } from '../api/solicitudes'

const FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' })

const ID_CAPA_CALLES = 17

// Punto donde se pone el nombre de una calle: el vértice del medio de su tramo más largo.
function centroDeCalle(geometria: GeoJSON.Geometry | null): L.LatLng | null {
  if (!geometria || geometria.type !== 'MultiLineString') return null
  const tramo = [...geometria.coordinates].sort((a, b) => b.length - a.length)[0]
  if (!tramo || tramo.length === 0) return null
  const [lon, lat] = tramo[Math.floor(tramo.length / 2)]
  return L.latLng(lat, lon)
}

function escaparHtml(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

// Vértice del polígono: [latitud, longitud].
export type Vertice = [number, number]

const CENTRO: L.LatLngExpression = [-0.7, -90.4]
const ZOOM_INICIAL = 14
// Desde este zoom se consultan los elementos (el servidor no atiende áreas más grandes).
const ZOOM_MINIMO_CAPAS = 12
const VERTICES_MAXIMOS = 200
const ZOOM_MAXIMO = 19
// Pantallas de alta densidad piden la imagen con más píxeles, para verla más nítida.
const factorPantalla = () => Math.min(2, window.devicePixelRatio || 1)
// Desde este zoom se muestran los nombres de las calles.
const ZOOM_NOMBRES_CALLES = 16
// Solo estas capas se ven desde zoom alejado; el resto aparece desde ZOOM_DETALLE.
const CAPAS_BASICAS = [8, 9, 17, 18]
const ZOOM_DETALLE = 18
// Factor de tamaño de los iconos del visor.
const ESCALA_ICONO = 2
// Capas que aparecen encendidas al abrir el mapa: postes, transformadores de distribución y subestaciones.
// Todas las capas vienen marcadas: el usuario desmarca lo que no quiere ver desde la leyenda.
// Postes (11) y transformadores (5): se dibujan elemento por elemento, con su icono y su código.
const CAPAS_CON_CODIGO = [5, 11]

const CAPAS_INICIALES: number[] = Array.from({ length: 19 }, (_, i) => i).filter((id) => id !== 10)

// Muestra un símbolo de la leyenda: el icono del visor, o una muestra de color.
function SimboloVisual({ simbolo }: { simbolo: Simbolo }) {
  if (simbolo.tipo === 'imagen') {
    return <img src={simbolo.src} alt="" width={simbolo.ancho * ESCALA_ICONO} height={simbolo.alto * ESCALA_ICONO} />
  }
  if (simbolo.tipo === 'linea') {
    return <span className="leyenda-linea" style={{ background: simbolo.color, height: Math.max(3, simbolo.grosor) }} />
  }
  if (simbolo.tipo === 'area') {
    return <span className="leyenda-area" style={{ background: simbolo.relleno, borderColor: simbolo.borde }} />
  }
  return <span className="leyenda-punto" style={{ background: simbolo.color }} />
}

// Icono de un elemento: el asignado por el administrador, o el icono de Geomática.
function iconoDeElemento(
  sim: SimbologiaCapa | undefined,
  iconos: IconoPersonal[],
  capa: number,
  valor: string | null,
  // Factor de tamaño: al zoom máximo los iconos se reducen para no saturar la pantalla.
  factor = 1,
): L.Icon | null {
  const propio =
    iconos.find((i) => i.capa === capa && valor !== null && i.valor === valor) ??
    iconos.find((i) => i.capa === capa && i.valor === '*')
  if (propio) {
    const ancho = propio.ancho * factor
    const alto = propio.alto * factor
    return L.icon({
      iconUrl: propio.imagen,
      className: 'icono-elemento',
      iconSize: [ancho, alto],
      iconAnchor: [ancho / 2, alto / 2],
    })
  }
  const simbolo: Simbolo | undefined = (valor !== null ? sim?.porValor[valor] : undefined) ?? sim?.porDefecto
  if (!simbolo || simbolo.tipo !== 'imagen') return null
  const ancho = simbolo.ancho * ESCALA_ICONO * factor
  const alto = simbolo.alto * ESCALA_ICONO * factor
  return L.icon({ iconUrl: simbolo.src, className: 'icono-elemento', iconSize: [ancho, alto], iconAnchor: [ancho / 2, alto / 2] })
}

interface Props {
  poligono: Vertice[] | null
  onCambiar: (poligono: Vertice[] | null) => void
  // Solo mostrar el mapa para moverse por él: sin marcar, sin barra ni panel de capas.
  soloVer?: boolean
  // Áreas de trabajo a dibujar (solo en la vista de visualizar áreas).
  areas?: AreaDeTrabajo[]
}

// Mapa para marcar el área donde se usarán los materiales: cada clic agrega un punto del polígono.
// Encima se muestran las capas de Geomática. El fondo es de Esri (gris, sin lugares) y los elementos vienen del servicio del GIS.
// Vías de Geomática (Hosted/VIAS), dibujadas encima de las manzanas desde este zoom.
const URL_VIAS = 'https://gis.elecgalapagos.com.ec/server/rest/services/Hosted/VIAS/FeatureServer/0/query'
const ZOOM_MINIMO_VIAS = 14

// Fondo simple: las manzanas de Geomática, con las calles como espacios entre ellas.
const URL_MANZANAS = 'https://gis.elecgalapagos.com.ec/server/rest/services/WEBMAP/PORTAL/MapServer/export'

// Dirección de la imagen de manzanas para una baldosa de 256 píxeles (esquema XYZ).
function urlManzanasTile(c: L.Coords): string {
  const n = 2 ** c.z
  const lon = (x: number) => (x / n) * 360 - 180
  const lat = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI
  const bbox = [lon(c.x), lat(c.y + 1), lon(c.x + 1), lat(c.y)].join(',')
  return `${URL_MANZANAS}?bbox=${bbox}&bboxSR=4326&imageSR=4326&size=256,256&format=png&transparent=false&layers=show:18&f=image`
}

// Distancia en píxeles por debajo de la cual un transformador queda demasiado junto a un poste.
const DISTANCIA_CERCA_POSTE_PX = 22
// Cuánto se corre el transformador, en píxeles, para que se distinga del poste.
const SEPARACION_POSTE_PX = 26

// Si un transformador está junto a un poste, lo corre hacia afuera en la misma dirección.
function separarDePostes(m: L.Map, punto: L.LatLng, postes: L.LatLng[]): L.LatLng {
  if (postes.length === 0) return punto
  const t = m.latLngToContainerPoint(punto)
  let cercano: L.Point | null = null
  let distanciaMinima = Infinity
  for (const poste of postes) {
    const p = m.latLngToContainerPoint(poste)
    const d = t.distanceTo(p)
    if (d < distanciaMinima) {
      distanciaMinima = d
      cercano = p
    }
  }
  if (!cercano || distanciaMinima >= DISTANCIA_CERCA_POSTE_PX) return punto
  let dx = t.x - cercano.x
  let dy = t.y - cercano.y
  const norma = Math.hypot(dx, dy)
  if (norma === 0) {
    dx = 1
    dy = 0
  } else {
    dx /= norma
    dy /= norma
  }
  return m.containerPointToLatLng(L.point(cercano.x + dx * SEPARACION_POSTE_PX, cercano.y + dy * SEPARACION_POSTE_PX))
}

export default function MapaSolicitud({ poligono, onCambiar, soloVer = false, areas }: Props) {
  const soloVerRef = useRef(soloVer)
  const contenedor = useRef<HTMLDivElement>(null)
  const mapa = useRef<L.Map | null>(null)
  const dibujo = useRef<L.LayerGroup | null>(null)
  // Imagen del mapa de Geomática sobre el área visible.
  const imagenRef = useRef<L.ImageOverlay | null>(null)
  const nombresCalles = useRef<L.LayerGroup | null>(null)
  const direccionImagen = useRef<string | null>(null)
  const peticion = useRef(0)

  // Referencias a lo último que vio el mapa, para usarlo dentro de sus eventos.
  const poligonoActual = useRef(poligono)
  const alCambiar = useRef(onCambiar)
  const refrescar = useRef<() => void>(() => undefined)

  const [capas, setCapas] = useState<CapaMapa[]>([])
  const [activas, setActivas] = useState<number[]>(CAPAS_INICIALES)
  const [aviso, setAviso] = useState<string | null>(null)
  const [simbologia, setSimbologia] = useState<Record<number, SimbologiaCapa>>({})
  const areasGrupo = useRef<L.LayerGroup | null>(null)
  const [areaElegida, setAreaElegida] = useState<AreaDeTrabajo | null>(null)
  const [leyendaAbierta, setLeyendaAbierta] = useState(false)
  // Nivel de zoom actual, para el indicador junto a los botones.
  const [zoomActual, setZoomActual] = useState(ZOOM_INICIAL)
  // Capa de vías actual y número de la última consulta, para descartar respuestas viejas.
  const viasRef = useRef<L.GeoJSON | null>(null)
  const pedidoViasRef = useRef(0)
  // Tipos de elemento marcados en la leyenda (se ven solo los marcados), con la clave 'capa|valor'.
  // Al abrir el mapa, todos los tipos están marcados (se llena al cargar la simbología).
  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set())
  // Iconos propios asignados por el administrador.
  const [iconos, setIconos] = useState<IconoPersonal[]>([])
  // Capas dibujadas elemento por elemento (las que tienen iconos propios).
  const marcadoresCapa = useRef(new Map<number, L.LayerGroup>())

  // Mantiene las referencias al día después de cada dibujo, sin escribirlas durante el render.
  useEffect(() => {
    poligonoActual.current = poligono
    alCambiar.current = onCambiar
  })

  // Crear el mapa una sola vez.
  useEffect(() => {
    if (!contenedor.current || mapa.current) return
    const m = L.map(contenedor.current, { center: CENTRO, zoom: ZOOM_INICIAL, maxZoom: ZOOM_MAXIMO })
    // Fondo de OpenStreetMap, visible a cualquier escala.
    // Fondo de manzanas y calles de Geomática.
    const fondo = L.tileLayer('', { maxZoom: ZOOM_MAXIMO, attribution: 'Geomática' })
    fondo.getTileUrl = (c: L.Coords) => urlManzanasTile(c)
    fondo.addTo(m)
    // Panel encima de los elementos para los nombres de calles, sin bloquear los clics.
    // Vías por debajo de los iconos, pero encima de las manzanas.
    m.createPane('vias').style.zIndex = '350'
    m.createPane('nombres')
    const panel = m.getPane('nombres')
    if (panel) {
      panel.style.zIndex = '450'
      panel.style.pointerEvents = 'none'
    }
    dibujo.current = L.layerGroup().addTo(m)
    nombresCalles.current = L.layerGroup().addTo(m)
    // La capa de áreas se crea sobre el mapa actual (en desarrollo el mapa se crea dos veces).
    areasGrupo.current = null
    m.on('click', (evento: L.LeafletMouseEvent) => {
      if (soloVerRef.current) return
      const actual = poligonoActual.current ?? []
      if (actual.length >= VERTICES_MAXIMOS) {
        setAviso(`Se pueden marcar hasta ${VERTICES_MAXIMOS} puntos.`)
        return
      }
      // Se actualiza la referencia de inmediato: dos clics seguidos no deben perder puntos.
      const nuevo: Vertice[] = [...actual, [evento.latlng.lat, evento.latlng.lng]]
      poligonoActual.current = nuevo
      alCambiar.current(nuevo)
    })
    m.on('moveend', () => refrescar.current())
    m.on('zoomend', () => setZoomActual(m.getZoom()))
    mapa.current = m
    return () => {
      m.remove()
      mapa.current = null
    }
  }, [])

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
        if (vigente) setCapas(datos)
      })
      .catch((err: Error) => {
        if (vigente) setAviso(err.message)
      })
    return () => {
      vigente = false
    }
  }, [])

  // Dibuja el polígono y sus puntos.
  useEffect(() => {
    const grupo = dibujo.current
    if (!grupo) return
    grupo.clearLayers()
    const puntos = poligono ?? []
    // Cada vértice se puede arrastrar para ajustarlo. Al soltarlo, se guarda su nueva posición.
    puntos.forEach(([lat, lon], indice) => {
      const vertice = L.marker([lat, lon], {
        draggable: !soloVerRef.current,
        bubblingMouseEvents: false,
        icon: L.divIcon({ className: 'vertice-mapa', iconSize: [14, 14], iconAnchor: [7, 7] }),
      })
      vertice.on('dragend', () => {
        const nueva = vertice.getLatLng()
        const actual = [...(poligonoActual.current ?? [])]
        if (!actual[indice]) return
        actual[indice] = [nueva.lat, nueva.lng]
        poligonoActual.current = actual
        alCambiar.current(actual)
      })
      vertice.addTo(grupo)
    })
    if (puntos.length >= 3) {
      L.polygon(puntos, { color: '#1b6b3a', weight: 2, fillOpacity: 0.2 }).addTo(grupo)
    } else if (puntos.length === 2) {
      L.polyline(puntos, { color: '#1b6b3a', weight: 2, dashArray: '4 4' }).addTo(grupo)
    }
  }, [poligono])

  // Visualizar áreas de trabajo: cada una se dibuja y, al hacer clic, abre su panel.
  useEffect(() => {
    const m = mapa.current
    if (!soloVer || !m || !areas) return
    if (!areasGrupo.current) areasGrupo.current = L.layerGroup().addTo(m)
    const grupo = areasGrupo.current
    grupo.clearLayers()
    for (const area of areas) {
      // El área se dibuja con contorno visible y, además, un marcador con su número en el centro:
      // así se ve aunque el área sea muy pequeña en la escala del mapa.
      const contorno = L.polygon(area.poligono, { color: '#c2255c', weight: 3, fillColor: '#f06595', fillOpacity: 0.5 })
        .on('click', () => setAreaElegida(area))
        .addTo(grupo)
      L.circleMarker(contorno.getBounds().getCenter(), {
        radius: 8,
        color: '#ffffff',
        weight: 2,
        fillColor: '#c2255c',
        fillOpacity: 1,
      })
        .on('click', () => setAreaElegida(area))
        .bindTooltip(area.numero, { permanent: true, direction: 'top', offset: [0, -10] })
        .addTo(grupo)
    }
    if (areas.length > 0) {
      m.fitBounds(L.latLngBounds(areas.flatMap((a) => a.poligono)), { padding: [60, 60], maxZoom: 18 })
    }
  }, [areas, soloVer])

  // En la pantalla principal, el área de una solicitud se centra en el mapa.
  useEffect(() => {
    const m = mapa.current
    if (!soloVer || !m || !poligono || poligono.length < 2) return
    m.fitBounds(L.latLngBounds(poligono), { padding: [60, 60], maxZoom: 16 })
  }, [poligono, soloVer])

  // Carga las capas activas dentro del área visible.
  // Nombres de las calles visibles, tomados de la capa de Calles de Geomática.
  function refrescarNombres(m: L.Map) {
    const grupo = nombresCalles.current
    if (!grupo) return
    if (m.getZoom() < ZOOM_NOMBRES_CALLES) {
      grupo.clearLayers()
      return
    }
    const limites = m.getBounds()
    const area: AreaMapa = {
      minLon: limites.getWest(),
      minLat: limites.getSouth(),
      maxLon: limites.getEast(),
      maxLat: limites.getNorth(),
    }
    cargarCapa(ID_CAPA_CALLES, area)
      .then((datos) => {
        if (!mapa.current || !nombresCalles.current) return
        nombresCalles.current.clearLayers()
        for (const elemento of datos.features) {
          const nombre = elemento.properties?.nombre as string | null
          const centro = centroDeCalle(elemento.geometry)
          if (!nombre || !centro) continue
          L.marker(centro, {
            pane: 'nombres',
            interactive: false,
            icon: L.divIcon({ className: 'nombre-calle', html: escaparHtml(nombre), iconSize: undefined }),
          }).addTo(nombresCalles.current)
        }
      })
      .catch(() => undefined)
  }

  // Dibuja cada elemento de las capas que tienen iconos propios, con su icono.
  function refrescarMarcadores(m: L.Map, capas: number[]) {
    for (const [id, grupo] of marcadoresCapa.current) {
      if (!capas.includes(id)) {
        grupo.remove()
        marcadoresCapa.current.delete(id)
      }
    }
    if (m.getZoom() < ZOOM_MINIMO_CAPAS) {
      marcadoresCapa.current.forEach((grupo) => grupo.clearLayers())
      return
    }
    const limites = m.getBounds()
    const area: AreaMapa = {
      minLon: limites.getWest(),
      minLat: limites.getSouth(),
      maxLon: limites.getEast(),
      maxLat: limites.getNorth(),
    }
    const escala = (591657527 * Math.cos((m.getCenter().lat * Math.PI) / 180)) / 2 ** m.getZoom()
    const factorIcono = m.getZoom() >= ZOOM_DETALLE ? 0.6 : 1
    for (const id of capas) {
      const minima = simbologia[id]?.escalaMinima ?? 0
      if (minima > 0 && escala > minima) {
        marcadoresCapa.current.get(id)?.clearLayers()
        continue
      }
      // Los transformadores necesitan los postes de la vista para no quedar encima de ellos.
      const pedirPostes = id === 5 ? cargarCapa(11, area).catch(() => null) : Promise.resolve(null)
      Promise.all([cargarCapa(id, area), pedirPostes])
        .then(([datos, postes]) => {
          if (!mapa.current || !capas.includes(id)) return
          let grupo = marcadoresCapa.current.get(id)
          if (!grupo) {
            grupo = L.layerGroup().addTo(mapa.current)
            marcadoresCapa.current.set(id, grupo)
          }
          grupo.clearLayers()
          // Postes visibles (con el mismo filtro de la leyenda) que pueden quedar junto a un transformador.
          const postesVisibles: L.LatLng[] = []
          if (id === 5 && postes) {
            for (const p of postes.features) {
              const valorPoste = (p.properties?.valor as string | null) ?? null
              if (valorPoste !== null && simbologia[11] && !seleccionados.has(`11|${valorPoste}`)) continue
              const g = p.geometry as { type: string; coordinates: number[] } | null
              if (g?.type === 'Point') postesVisibles.push(L.latLng(g.coordinates[1], g.coordinates[0]))
            }
          }
          for (const elemento of datos.features) {
            const valor = (elemento.properties?.valor as string | null) ?? null
            // Si la simbología de la capa aún no llegó, no se filtra: los elementos se muestran igual.
            if (valor !== null && simbologia[id] && !seleccionados.has(`${id}|${valor}`)) continue
            const icono = iconoDeElemento(simbologia[id], iconos, id, valor, factorIcono)
            const codigo = (elemento.properties?.nombre as string | null) ?? null
            L.geoJSON(elemento, {
              pointToLayer: (_, punto) => {
                const pos = id === 5 ? separarDePostes(m, punto, postesVisibles) : punto
                const marcador = icono
                  ? L.marker(pos, { icon: icono })
                  : L.circleMarker(pos, { radius: 4, color: '#0b4f6c', fillColor: '#2b7bb9', fillOpacity: 1, weight: 1 })
                if (codigo) {
                  marcador.bindTooltip(codigo, {
                    permanent: true,
                    direction: 'bottom',
                    offset: [0, 6],
                    className: 'etiqueta-elemento',
                  })
                }
                return marcador
              },
              style: () => ({ color: '#2b7bb9', weight: 2 }),
            }).addTo(grupo)
          }
        })
        .catch(() => undefined)
    }
  }

  // Tipos marcados agrupados por capa, como los pide el servidor: { capa: [valor, ...] }.
  function seleccionPorCapa(): Record<number, string[]> {
    const resultado: Record<number, string[]> = {}
    for (const clave of seleccionados) {
      const [capa, valor] = clave.split('|')
      resultado[Number(capa)] = [...(resultado[Number(capa)] ?? []), valor]
    }
    return resultado
  }

  // Dibuja las vías que caen en la vista. Por debajo del zoom mínimo se quitan.
  function refrescarVias(m: L.Map) {
    const pedido = ++pedidoViasRef.current
    if (m.getZoom() < ZOOM_MINIMO_VIAS) {
      viasRef.current?.remove()
      viasRef.current = null
      return
    }
    const b = m.getBounds()
    const params = new URLSearchParams({
      where: '1=1',
      geometry: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].join(','),
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: 'fid',
      returnGeometry: 'true',
      outSR: '4326',
      f: 'geojson',
    })
    fetch(`${URL_VIAS}?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((datos: GeoJSON.FeatureCollection | null) => {
        if (!datos || pedido !== pedidoViasRef.current || !mapa.current) return
        viasRef.current?.remove()
        viasRef.current = L.geoJSON(datos, {
          pane: 'vias',
          interactive: false,
          style: { color: '#7d8590', weight: 1.5 },
        }).addTo(mapa.current)
      })
      .catch(() => undefined)
  }

  function refrescarMapa() {
    const m = mapa.current
    if (!m) return
    refrescarNombres(m)
    refrescarVias(m)
    // Las capas con iconos propios se dibujan elemento por elemento; el resto, como imagen de Geomática.
    const detalle = m.getZoom() >= ZOOM_DETALLE
    const activasVisibles = activas.filter((id) => CAPAS_BASICAS.includes(id) || detalle)
    const conIconos = activasVisibles.filter((id) => CAPAS_CON_CODIGO.includes(id) || iconos.some((i) => i.capa === id))
    const enImagen = activasVisibles.filter(
      (id) =>
        !conIconos.includes(id) &&
        (!simbologia[id]?.campo || seleccionPorCapa()[id]?.length > 0),
    )
    refrescarMarcadores(m, conIconos)
    const quitarImagen = () => {
      imagenRef.current?.remove()
      imagenRef.current = null
    }
    if (m.getZoom() < ZOOM_MINIMO_CAPAS) {
      quitarImagen()
      setAviso(`Acerca el mapa (zoom ${ZOOM_MINIMO_CAPAS} o más) para ver los elementos de Geomática.`)
      return
    }
    if (enImagen.length === 0) {
      quitarImagen()
      setAviso(null)
      return
    }
    setAviso(null)
    const limites = m.getBounds()
    const tamano = m.getSize()
    const peticionActual = ++peticion.current
    const parametros = new URLSearchParams({
      minLon: String(limites.getWest()),
      minLat: String(limites.getSouth()),
      maxLon: String(limites.getEast()),
      maxLat: String(limites.getNorth()),
      ancho: String(Math.round(tamano.x * factorPantalla())),
      alto: String(Math.round(tamano.y * factorPantalla())),
      capas: enImagen.join(','),
      seleccion: JSON.stringify(seleccionPorCapa()),
    })
    imagenDeMapa(parametros)
      .then((direccion) => {
        // Solo se muestra la última respuesta: las anteriores se descartan.
        if (peticionActual !== peticion.current || !mapa.current) {
          URL.revokeObjectURL(direccion)
          return
        }
        quitarImagen()
        if (direccionImagen.current) URL.revokeObjectURL(direccionImagen.current)
        direccionImagen.current = direccion
        imagenRef.current = L.imageOverlay(direccion, limites, { opacity: 1 }).addTo(mapa.current)
      })
      .catch((err: Error) => setAviso(err.message))
  }

  useEffect(() => {
    refrescar.current = refrescarMapa
  })

  // Cuando llega la simbología, se vuelve a dibujar el área visible con sus iconos.
  useEffect(() => {
    if (Object.keys(simbologia).length > 0) refrescar.current()
  }, [simbologia])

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

  // Cuando cambian los iconos propios o los tipos marcados, se vuelve a dibujar.
  useEffect(() => {
    refrescar.current()
  }, [iconos, seleccionados])

  // Iconos propios asignados por el administrador.
  function cargarIconos() {
    listarIconosPersonales()
      .then(setIconos)
      .catch(() => undefined)
  }
  useEffect(() => {
    cargarIconos()
  }, [])

  // Al encender o apagar una capa, se vuelve a consultar el área visible.
  useEffect(() => {
    refrescar.current()
  }, [activas])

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

  const puntos = poligono?.length ?? 0

  if (soloVer) {
    return (
      <div className="mapa-pantalla">
        <div ref={contenedor} className="mapa-contenedor" role="application" aria-label="Mapa de Galápagos" />
        <div className="indicador-zoom" aria-live="polite">
          Zoom {zoomActual} · {Math.round((zoomActual / ZOOM_MAXIMO) * 100)} %
        </div>
        {aviso && <p className="mensaje aviso" role="status">{aviso}</p>}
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
              <dt>Isla</dt>
              <dd>{areaElegida.isla}</dd>
              <dt>Destino</dt>
              <dd>{areaElegida.destino}</dd>
              <dt>Motivo</dt>
              <dd>{areaElegida.detalles}</dd>
              <dt>Fecha</dt>
              <dd>{FECHA.format(new Date(areaElegida.creadoEn))}</dd>
              {areaElegida.solicitante && (
                <>
                  <dt>Solicitante</dt>
                  <dd>{areaElegida.solicitante}</dd>
                </>
              )}
            </dl>
          </aside>
        )}
      </div>
    )
  }

  return (
    <div className="mapa-solicitud">
      <div className="mapa-barra">
        <span>
          {puntos === 0
            ? 'Haz clic en el mapa para marcar el área (mínimo 3 puntos).'
            : `${puntos} ${puntos === 1 ? 'punto' : 'puntos'} marcados.`}
        </span>
        <button
          type="button"
          className="boton-texto"
          disabled={puntos === 0}
          onClick={() => onCambiar(puntos > 1 ? (poligono ?? []).slice(0, -1) : null)}
        >
          Deshacer último punto
        </button>
        <button type="button" className="boton-texto" disabled={puntos === 0} onClick={() => onCambiar(null)}>
          Borrar área
        </button>
      </div>

      <div ref={contenedor} className="mapa-contenedor" role="application" aria-label="Mapa de Galápagos" />

      {aviso && <p className="mensaje aviso" role="status">{aviso}</p>}

      <fieldset className="mapa-capas">
        <legend>Capas de Geomática</legend>
        {capas.map((capa) => (
          <label key={capa.id}>
            <input type="checkbox" checked={activas.includes(capa.id)} onChange={() => alternarCapa(capa.id)} />
            {capa.nombre}
          </label>
        ))}
      </fieldset>
    </div>
  )
}
