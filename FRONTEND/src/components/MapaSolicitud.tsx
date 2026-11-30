import { useEffect, useRef, useState } from 'react'
import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {
  cargarCapa,
  cargarSimbologia,
  imagenDeMapa,
  listarCapasMapa,
  type AreaMapa,
  type CapaMapa,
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
const ZOOM_INICIAL = 11
// Desde este zoom se consultan los elementos (el servidor no atiende áreas más grandes).
const ZOOM_MINIMO_CAPAS = 13
const VERTICES_MAXIMOS = 200
const ZOOM_MAXIMO = 18
// Desde este zoom se muestran los nombres de las calles.
const ZOOM_NOMBRES_CALLES = 16
// Factor de tamaño de los iconos del visor.
const ESCALA_ICONO = 2
// Capas que aparecen encendidas al abrir el mapa: postes, transformadores de distribución y subestaciones.
const CAPAS_INICIALES = [11, 5, 13]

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

  // Mantiene las referencias al día después de cada dibujo, sin escribirlas durante el render.
  useEffect(() => {
    poligonoActual.current = poligono
    alCambiar.current = onCambiar
  })

  // Crear el mapa una sola vez.
  useEffect(() => {
    if (!contenedor.current || mapa.current) return
    const m = L.map(contenedor.current, { center: CENTRO, zoom: ZOOM_INICIAL, maxZoom: ZOOM_MAXIMO })
    // Fondo sin iconos de lugares (restaurantes, tiendas...) ni nombres: solo se ven los elementos eléctricos.
    L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 16,
      attribution: 'Tiles &copy; Esri',
    }).addTo(m)
    // Nombres de calles y lugares: en una capa encima de los elementos, sin bloquear los clics.
    m.createPane('nombres')
    const panel = m.getPane('nombres')
    if (panel) {
      panel.style.zIndex = '450'
      panel.style.pointerEvents = 'none'
    }
    L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 16,
      pane: 'nombres',
      attribution: 'Esri',
    }).addTo(m)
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

  function refrescarMapa() {
    const m = mapa.current
    if (!m) return
    refrescarNombres(m)
    const quitarImagen = () => {
      imagenRef.current?.remove()
      imagenRef.current = null
    }
    if (m.getZoom() < ZOOM_MINIMO_CAPAS) {
      quitarImagen()
      setAviso(`Acerca el mapa (zoom ${ZOOM_MINIMO_CAPAS} o más) para ver los elementos de Geomática.`)
      return
    }
    if (activas.length === 0) {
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
      ancho: String(Math.round(tamano.x)),
      alto: String(Math.round(tamano.y)),
      capas: activas.join(','),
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

  // Al encender o apagar una capa, se vuelve a consultar el área visible.
  useEffect(() => {
    refrescar.current()
  }, [activas])

  function alternarCapa(id: number) {
    setActivas((actual) => (actual.includes(id) ? actual.filter((c) => c !== id) : [...actual, id]))
  }

  const puntos = poligono?.length ?? 0

  if (soloVer) {
    return (
      <div className="mapa-pantalla">
        <div ref={contenedor} className="mapa-contenedor" role="application" aria-label="Mapa de Galápagos" />
        {aviso && <p className="mensaje aviso" role="status">{aviso}</p>}
        <div className="leyenda-mapa">
          <button type="button" className="boton-leyenda" aria-expanded={leyendaAbierta} onClick={() => setLeyendaAbierta((v) => !v)}>
            Leyenda
          </button>
          {leyendaAbierta && (
            <div className="leyenda-panel" role="region" aria-label="Leyenda del mapa">
              {capas.filter((c) => activas.includes(c.id)).length === 0 && <p className="sub">No hay capas encendidas.</p>}
              {capas
                .filter((c) => activas.includes(c.id))
                .map((c) => {
                  const sim = simbologia[c.id]
                  return (
                    <section key={c.id} className="leyenda-capa">
                      <h4>{c.nombre}</h4>
                      {!sim && <p className="sub">Cargando…</p>}
                      {sim && sim.leyenda.length === 0 && (
                        <div className="leyenda-item">
                          <SimboloVisual simbolo={sim.porDefecto} />
                          <span>{c.nombre}</span>
                        </div>
                      )}
                      {sim?.leyenda.map((item) => (
                        <div key={item.valor} className="leyenda-item">
                          <SimboloVisual simbolo={item.simbolo} />
                          <span>{item.etiqueta}</span>
                        </div>
                      ))}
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
