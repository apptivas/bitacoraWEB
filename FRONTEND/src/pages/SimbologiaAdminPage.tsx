import { useEffect, useState } from 'react'
import '../administracion.css'
import {
  cargarSimbologia,
  guardarIconoPersonal,
  leerIcono,
  listarCapasMapa,
  listarIconosPersonales,
  quitarIconoPersonal,
  type CapaMapa,
  type IconoPersonal,
  type Simbolo,
  type SimbologiaCapa,
} from '../api/mapa'

// Un tipo de elemento de una capa, con su símbolo de Geomática y, si existe, su icono propio.
interface FilaTipo {
  capa: number
  valor: string
  etiqueta: string
  simbolo: Simbolo
}

function filasDe(capa: CapaMapa, sim: SimbologiaCapa | undefined): FilaTipo[] {
  if (!sim) return []
  if (sim.leyenda.length === 0) {
    return [{ capa: capa.id, valor: '*', etiqueta: `${capa.nombre} (general)`, simbolo: sim.porDefecto }]
  }
  return sim.leyenda.map((item) => ({ capa: capa.id, valor: item.valor, etiqueta: item.etiqueta, simbolo: item.simbolo }))
}

// Pantalla del administrador: cambia el icono de cada tipo de elemento, en el mapa y en la leyenda.
export default function SimbologiaAdminPage() {
  const [capas, setCapas] = useState<CapaMapa[]>([])
  const [simbologia, setSimbologia] = useState<Record<number, SimbologiaCapa>>({})
  const [iconos, setIconos] = useState<IconoPersonal[]>([])
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [recargar, setRecargar] = useState(0)
  const [ocupado, setOcupado] = useState<string | null>(null)

  useEffect(() => {
    let vigente = true
    Promise.all([listarCapasMapa(), cargarSimbologia(), listarIconosPersonales()])
      .then(([datosCapas, datosSimbologia, datosIconos]) => {
        if (!vigente) return
        setCapas(datosCapas)
        setSimbologia(datosSimbologia)
        setIconos(datosIconos)
        setError(null)
      })
      .catch((err: Error) => {
        if (vigente) setError(err.message)
      })
    return () => {
      vigente = false
    }
  }, [recargar])

  async function subir(fila: FilaTipo, archivo: File) {
    const clave = `${fila.capa}-${fila.valor}`
    setOcupado(clave)
    setAviso(null)
    setError(null)
    try {
      const icono = await leerIcono(archivo)
      await guardarIconoPersonal({ capa: fila.capa, valor: fila.valor, ...icono })
      setAviso(`Icono de "${fila.etiqueta}" actualizado.`)
      setRecargar((n) => n + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el icono.')
    } finally {
      setOcupado(null)
    }
  }

  async function quitar(fila: FilaTipo) {
    setOcupado(`${fila.capa}-${fila.valor}`)
    setAviso(null)
    setError(null)
    try {
      await quitarIconoPersonal(fila.capa, fila.valor)
      setAviso(`"${fila.etiqueta}" vuelve a usar el icono de Geomática.`)
      setRecargar((n) => n + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo quitar el icono.')
    } finally {
      setOcupado(null)
    }
  }

  return (
    <section className="administracion simbologia-admin">
      <header className="administracion-encabezado">
        <div>
          <h2>Cambiar simbología</h2>
          <p>
            Asigna el icono de cada tipo de elemento. El cambio se ve en el mapa y en la leyenda.
            Si quitas un icono propio, vuelve a usarse el de Geomática.
          </p>
        </div>
      </header>

      {aviso && <p className="mensaje aviso" role="status">{aviso}</p>}
      {error && <p className="mensaje error" role="alert">{error}</p>}
      {capas.length === 0 && !error && <p className="vacio-texto">Cargando…</p>}

      {capas.map((capa) => {
        const filas = filasDe(capa, simbologia[capa.id])
        return (
          <div key={capa.id} className="tabla-admin catalogo-bloque">
            <h3>{capa.nombre}</h3>
            {filas.length === 0 && <p className="sub">Sin tipos para mostrar.</p>}
            {filas.map((fila) => {
              const propio = iconos.find((i) => i.capa === fila.capa && i.valor === fila.valor)
              const clave = `${fila.capa}-${fila.valor}`
              return (
                <div key={clave} className="simbologia-fila">
                  {propio ? (
                    <img src={propio.imagen} alt="" width={propio.ancho} height={propio.alto} />
                  ) : fila.simbolo.tipo === 'imagen' ? (
                    <img src={fila.simbolo.src} alt="" width={fila.simbolo.ancho * 2} height={fila.simbolo.alto * 2} />
                  ) : (
                    <span className="simbologia-muestra" />
                  )}
                  <span className="simbologia-nombre">
                    {fila.etiqueta}
                    <span className="sub">{propio ? ' · icono propio' : ' · icono de Geomática'}</span>
                  </span>
                  <span className="simbologia-acciones">
                    <label className="boton-icono">
                      {ocupado === clave ? 'Guardando…' : 'Cambiar icono'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/gif"
                        hidden
                        disabled={ocupado !== null}
                        onChange={(e) => {
                          const archivo = e.target.files?.[0]
                          if (archivo) void subir(fila, archivo)
                          e.target.value = ''
                        }}
                      />
                    </label>
                    {propio && (
                      <button type="button" className="boton-texto" disabled={ocupado !== null} onClick={() => void quitar(fila)}>
                        Quitar
                      </button>
                    )}
                  </span>
                </div>
              )
            })}
          </div>
        )
      })}
    </section>
  )
}
