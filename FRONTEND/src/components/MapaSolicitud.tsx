import { useEffect, useRef, useState } from 'react'
import EsriMap from '@arcgis/core/Map'
import Basemap from '@arcgis/core/Basemap'
import VectorTileLayer from '@arcgis/core/layers/VectorTileLayer'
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
import PictureMarkerSymbol from '@arcgis/core/symbols/PictureMarkerSymbol'
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol'
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol'
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol'
import TextSymbol from '@arcgis/core/symbols/TextSymbol'
import SketchViewModel from '@arcgis/core/widgets/Sketch/SketchViewModel'
import * as webMercatorUtils from '@arcgis/core/geometry/support/webMercatorUtils'
import {
  cargarSimbologia,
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

const FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' })

// Redes de baja y media tensión (aéreas y subterráneas): se dibujan con un grosor que se lee bien.
const CAPAS_DE_REDES = [6, 7, 8, 9]

// Ventana de detalles al hacer clic en un elemento: el código serial y los datos principales, como en el visor.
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
  6: { titulo: 'Red de baja tensión', campos: [['ALIMENTADORID', 'Alimentador']] },
  7: { titulo: 'Red de baja tensión', campos: [['ALIMENTADORID', 'Alimentador']] },
  8: { titulo: 'Red de media tensión', campos: [['ALIMENTADORID', 'Alimentador']] },
  9: { titulo: 'Red de media tensión', campos: [['ALIMENTADORID', 'Alimentador']] },
}

function plantillaDeDetalles(id: number): PopupTemplate | undefined {
  const detalle = DETALLES[id]
  if (!detalle) return undefined
  return new PopupTemplate({
    title: detalle.titulo,
    content: [{ type: 'text', text: detalle.campos.map(([campo, etiqueta]) => `<b>${etiqueta}:</b> {${campo}}`).join('<br>') }],
  })
}
const GROSOR_REDES_PX = 3

// Vértice del polígono: [latitud, longitud].
export type Vertice = [number, number]

// Servicios de Geomática, los mismos que usa el visor.
const SERVICIO_GIS = 'https://gis.elecgalapagos.com.ec/server/rest/services/WEBMAP/PORTAL/FeatureServer'
// Las calles del visor vienen de la capa de vías (Hosted/VIAS), no de la capa Calles del servicio de red.
const URL_VIAS = 'https://gis.elecgalapagos.com.ec/server/rest/services/Hosted/VIAS/FeatureServer/0'
const ID_CAPA_CALLES = 17

function urlDeCapa(id: number): string {
  return id === ID_CAPA_CALLES ? URL_VIAS : `${SERVICIO_GIS}/${id}`
}

// Sin etiquetas propias: los nombres de calle son los del fondo de Esri; los elementos se ven solo con su icono.
const ETIQUETAS: Record<number, { campo: string; escala: number }> = {
}

const URL_FONDO_ESRI = 'https://basemaps.arcgis.com/arcgis/rest/services/World_Basemap_v2/VectorTileServer'
const CENTRO: [number, number] = [-90.4, -0.7]
const ZOOM_INICIAL = 11
const ZOOM_MAXIMO = 19
const VERTICES_MAXIMOS = 200
// Capas que aparecen encendidas al abrir el mapa. Todas vienen marcadas: el usuario desmarca lo que no quiere ver.
const CAPAS_INICIALES: number[] = Array.from({ length: 19 }, (_, i) => i).filter((id) => id !== 10)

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
  const lista = marcados.map((v) => (numerico ? v : `'${v.replace(/'/g, "''")}'`)).join(',')
  return `${sim.campo} IN (${lista})`
}

// Los iconos se reducen poco a poco: tamaño completo hasta el zoom 15 y el 60 % en el zoom 19.
function factorDeZoom(zoom: number): number {
  const t = Math.min(1, Math.max(0, (zoom - 15) / 4))
  return 1 - 0.4 * t
}

// Orden de dibujo: manzanas y calles debajo, redes en medio y elementos puntuales encima.
function ordenDeCapa(geometria: string): number {
  if (geometria === 'poligono') return 0
  if (geometria === 'linea') return 1
  return 2
}

// Aplica el estilo de una capa: iconos propios, grosor de redes y tamaño de los iconos según el zoom.
function estilizarRenderer(
  capa: FeatureLayer,
  id: number,
  iconos: IconoPersonal[],
  original: FeatureLayer['renderer'],
  factor: number,
) {
  // Sin renderizador original (la capa aún no lo tiene) no se toca nada.
  if (!original) return
  if (original.type !== 'unique-value') {
    capa.set({ renderer: original })
    return
  }
  const copia = original.clone()
  copia.uniqueValueInfos = (original.uniqueValueInfos ?? []).map((info) => {
    const valor = String(info.value)
    const propio = iconos.find((i) => i.capa === id && (i.valor === valor || i.valor === '*'))
    const nueva = info.clone()
    if (propio) {
      nueva.symbol = new PictureMarkerSymbol({
        url: propio.imagen,
        width: propio.ancho * factor,
        height: propio.alto * factor,
      })
    } else if (CAPAS_DE_REDES.includes(id) && info.symbol?.type === 'simple-line') {
      // Las redes se ven más anchas, con el mismo color de cada alimentador.
      nueva.symbol = new SimpleLineSymbol({ color: info.symbol.color, width: GROSOR_REDES_PX, style: info.symbol.style })
    } else if (info.symbol?.type === 'picture-marker') {
      const simbolo = info.symbol.clone()
      simbolo.width = (info.symbol.width ?? 12) * factor
      simbolo.height = (info.symbol.height ?? 12) * factor
      nueva.symbol = simbolo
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
}

// Mapa para marcar el área donde se usarán los materiales. Fondo de navegación de Esri, igual que el visor de Geomática.
// Las capas de la red son las del servicio, con su simbología; los iconos propios los asigna el administrador.
export default function MapaSolicitud({ poligono, onCambiar, soloVer = false, areas }: Props) {
  const soloVerRef = useRef(soloVer)
  const contenedor = useRef<HTMLDivElement>(null)
  const vista = useRef<MapView | null>(null)
  const dibujo = useRef<GraphicsLayer | null>(null)
  const areasCapa = useRef<GraphicsLayer | null>(null)
  const sketch = useRef<SketchViewModel | null>(null)
  const capasGis = useRef(new Map<number, FeatureLayer>())
  const originales = useRef(new Map<number, FeatureLayer['renderer']>())
  // Factor de tamaño del zoom actual, y los iconos propios vigentes, para aplicarlos al crear o cambiar una capa.
  const factorRef = useRef(factorDeZoom(ZOOM_INICIAL))
  const iconosRef = useRef<IconoPersonal[]>([])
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
  const [zoomActual, setZoomActual] = useState(ZOOM_INICIAL)
  // Tipos de elemento marcados en la leyenda, con la clave 'capa|valor'. Se llenan al cargar la simbología.
  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set())
  const [iconos, setIconos] = useState<IconoPersonal[]>([])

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
    // Fondo vectorial de Esri (navegación mundial), el mismo del visor. Se pide directo, sin clave.
    const fondo = new Basemap({
      baseLayers: [new VectorTileLayer({ url: URL_FONDO_ESRI, title: 'Navegación' })],
    })
    const mapa = new EsriMap({ basemap: fondo })
    const view = new MapView({
      container: contenedor.current,
      map: mapa,
      center: CENTRO,
      zoom: ZOOM_INICIAL,
      constraints: { maxZoom: ZOOM_MAXIMO },
    })
    const dibujoCapa = new GraphicsLayer({ title: 'Polígono' })
    const areasGrafico = new GraphicsLayer({ title: 'Áreas de trabajo' })
    mapa.addMany([dibujoCapa, areasGrafico])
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
      if (evento.state !== 'complete' || soloVerRef.current || cancelandoRef.current) return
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

    reactiveUtils.watch(() => view.zoom, (z) => setZoomActual(Math.round(z)))
    reactiveUtils.watch(() => view.zoom, (z) => {
      const factor = factorDeZoom(z)
      if (Math.abs(factor - factorRef.current) < 0.01) return
      factorRef.current = factor
      for (const [id, capaGis] of capasGis.current) {
        estilizarRenderer(capaGis, id, iconosRef.current, originales.current.get(id) ?? null, factor)
      }
    })
    // Un doble clic no debe acercar el mapa: al marcar puntos, dos clics seguidos son dos puntos.
    view.on('double-click', (evento) => evento.stopPropagation())
    // immediate-click responde al soltar el botón, sin esperar la ventana de doble clic: dos clics seguidos son dos puntos.
    view.on('immediate-click', (evento) => {
      if (soloVerRef.current) {
        // En la vista de áreas, un clic sobre un área abre su panel.
        view.hitTest(evento).then((resultado) => {
          const hit = resultado.results.find((r) => r.type === 'graphic' && r.graphic.attributes?.areaIndex !== undefined)
          if (hit?.type !== 'graphic') return
          const area = areasRef.current[hit.graphic.attributes.areaIndex as number]
          if (area) setAreaElegida(area)
        })
        return
      }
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
  }, [soloVer])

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

  // Iconos propios asignados por el administrador.
  useEffect(() => {
    listarIconosPersonales()
      .then(setIconos)
      .catch(() => undefined)
  }, [])

  // Crea una capa del servicio por cada capa de la lista, con sus etiquetas.
  useEffect(() => {
    const view = vista.current
    if (!view || capas.length === 0) return
    const ordenadas = [...capas].sort((a, b) => ordenDeCapa(a.geometria) - ordenDeCapa(b.geometria))
    for (const capa of ordenadas) {
      if (capasGis.current.has(capa.id)) continue
      const etiqueta = ETIQUETAS[capa.id]
      const capaGis = new FeatureLayer({
        url: urlDeCapa(capa.id),
        title: capa.nombre,
        outFields: ['*'],
        popupTemplate: plantillaDeDetalles(capa.id),
        popupEnabled: DETALLES[capa.id] !== undefined,
        visible: activas.includes(capa.id),
        labelingInfo: etiqueta
          ? [
              new LabelClass({
                labelExpressionInfo: { expression: `$feature.${etiqueta.campo}` },
                symbol: new TextSymbol({
                  color: '#1d2b36',
                  haloColor: '#ffffff',
                  haloSize: 1.5,
                  font: { size: 9, weight: 'bold' },
                }),
                labelPlacement: 'below-center',
                minScale: etiqueta.escala,
                maxScale: 0,
              }),
            ]
          : undefined,
      })
      capasGis.current.set(capa.id, capaGis)
      ;(view.map as EsriMap).add(capaGis)
      capaGis.load().then(() => {
        const original = capaGis.renderer ? capaGis.renderer.clone() : null
        originales.current.set(capa.id, original)
        estilizarRenderer(capaGis, capa.id, iconosRef.current, original, factorRef.current)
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
      capaGis.set({ definitionExpression: expresionDeTipos(simbologia[id], marcados) ?? '' })
    }
  }, [seleccionados, simbologia])

  // Cuando cambian los iconos propios, se aplican a las capas ya cargadas.
  useEffect(() => {
    for (const [id, capaGis] of capasGis.current) {
      estilizarRenderer(capaGis, id, iconos, originales.current.get(id) ?? null, factorRef.current)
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
      if (!soloVerRef.current) sketch.current?.update(area, { tool: 'reshape' })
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
    if (areas.length > 0 && vista.current) {
      const geometrias = capa.graphics.toArray().flatMap((g) => (g.geometry ? [g.geometry] : []))
      vista.current.goTo(geometrias, { duration: 500 }).catch(() => undefined)
    }
  }, [areas, soloVer])

  // En la pantalla principal, el área de una solicitud se centra en el mapa.
  useEffect(() => {
    const view = vista.current
    if (!soloVer || !view || !poligono || poligono.length < 2) return
    const anillo = poligono.map(([lat, lon]) => [lon, lat])
    const geometria = new Polyline({ paths: [anillo], spatialReference: { wkid: 4326 } })
    view.goTo(geometria, { duration: 500 }).catch(() => undefined)
  }, [poligono, soloVer])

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
        {leyenda}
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
