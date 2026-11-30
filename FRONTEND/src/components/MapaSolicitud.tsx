import { useEffect, useRef, useState } from 'react'
import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { cargarCapa, listarCapasMapa, type AreaMapa, type CapaMapa } from '../api/mapa'
import '../mapa.css'

// Vértice del polígono: [latitud, longitud].
export type Vertice = [number, number]

const CENTRO: L.LatLngExpression = [-0.7, -90.4]
const ZOOM_INICIAL = 11
// Desde este zoom se consultan los elementos (el servidor no atiende áreas más grandes).
const ZOOM_MINIMO_CAPAS = 13
const VERTICES_MAXIMOS = 200
// Capas que aparecen encendidas al abrir el mapa: postes, transformadores de distribución y subestaciones.
const CAPAS_INICIALES = [11, 5, 13]

interface Props {
  poligono: Vertice[] | null
  onCambiar: (poligono: Vertice[] | null) => void
}

// Mapa para marcar el área donde se usarán los materiales: cada clic agrega un punto del polígono.
// Encima se muestran las capas de Geomática. Todo se apoya en OpenStreetMap y en el servicio del GIS.
export default function MapaSolicitud({ poligono, onCambiar }: Props) {
  const contenedor = useRef<HTMLDivElement>(null)
  const mapa = useRef<L.Map | null>(null)
  const dibujo = useRef<L.LayerGroup | null>(null)
  const capasGis = useRef(new Map<number, L.GeoJSON>())

  // Referencias a lo último que vio el mapa, para usarlo dentro de sus eventos.
  const poligonoActual = useRef(poligono)
  const alCambiar = useRef(onCambiar)
  const refrescar = useRef<() => void>(() => undefined)

  const [capas, setCapas] = useState<CapaMapa[]>([])
  const [activas, setActivas] = useState<number[]>(CAPAS_INICIALES)
  const [aviso, setAviso] = useState<string | null>(null)

  // Mantiene las referencias al día después de cada dibujo, sin escribirlas durante el render.
  useEffect(() => {
    poligonoActual.current = poligono
    alCambiar.current = onCambiar
  })

  // Crear el mapa una sola vez.
  useEffect(() => {
    if (!contenedor.current || mapa.current) return
    const m = L.map(contenedor.current, { center: CENTRO, zoom: ZOOM_INICIAL })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(m)
    dibujo.current = L.layerGroup().addTo(m)
    m.on('click', (evento: L.LeafletMouseEvent) => {
      const actual = poligonoActual.current ?? []
      if (actual.length >= VERTICES_MAXIMOS) {
        setAviso(`Se pueden marcar hasta ${VERTICES_MAXIMOS} puntos.`)
        return
      }
      alCambiar.current([...actual, [evento.latlng.lat, evento.latlng.lng]])
    })
    m.on('moveend', () => refrescar.current())
    mapa.current = m
    return () => {
      m.remove()
      mapa.current = null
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
    puntos.forEach(([lat, lon]) => {
      L.circleMarker([lat, lon], { radius: 5, color: '#1b6b3a', fillColor: '#2e9d6a', fillOpacity: 1 }).addTo(grupo)
    })
    if (puntos.length >= 3) {
      L.polygon(puntos, { color: '#1b6b3a', weight: 2, fillOpacity: 0.2 }).addTo(grupo)
    } else if (puntos.length === 2) {
      L.polyline(puntos, { color: '#1b6b3a', weight: 2, dashArray: '4 4' }).addTo(grupo)
    }
  }, [poligono])

  // Carga las capas activas dentro del área visible.
  function refrescarMapa() {
    const m = mapa.current
    if (!m) return
    if (m.getZoom() < ZOOM_MINIMO_CAPAS) {
      capasGis.current.forEach((capa) => capa.remove())
      capasGis.current.clear()
      setAviso(`Acerca el mapa (zoom ${ZOOM_MINIMO_CAPAS} o más) para ver los elementos de Geomática.`)
      return
    }
    const limites = m.getBounds()
    const area: AreaMapa = {
      minLon: limites.getWest(),
      minLat: limites.getSouth(),
      maxLon: limites.getEast(),
      maxLat: limites.getNorth(),
    }
    activas.forEach((id) => {
      cargarCapa(id, area)
        .then((datos) => {
          const anterior = capasGis.current.get(id)
          anterior?.remove()
          if (!mapa.current) return
          const capa = L.geoJSON(datos.features as GeoJSON.Feature[], {
            pointToLayer: (_, latlng) =>
              L.circleMarker(latlng, { radius: 4, color: '#0b4f6c', weight: 1, fillColor: '#2b7bb9', fillOpacity: 0.85 }),
            style: () => ({ color: '#2b7bb9', weight: 2 }),
          }).addTo(mapa.current)
          capasGis.current.set(id, capa)
          if (datos.limitado) {
            setAviso('Hay más elementos en esta zona: acerca el mapa para verlos todos.')
          }
        })
        .catch((err: Error) => setAviso(err.message))
    })
    // Las capas que se apagaron se quitan.
    capasGis.current.forEach((capa, id) => {
      if (!activas.includes(id)) {
        capa.remove()
        capasGis.current.delete(id)
      }
    })
  }

  useEffect(() => {
    refrescar.current = refrescarMapa
  })

  // Al encender o apagar una capa, se vuelve a consultar el área visible.
  useEffect(() => {
    refrescar.current()
  }, [activas])

  function alternarCapa(id: number) {
    setActivas((actual) => (actual.includes(id) ? actual.filter((c) => c !== id) : [...actual, id]))
  }

  const puntos = poligono?.length ?? 0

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
