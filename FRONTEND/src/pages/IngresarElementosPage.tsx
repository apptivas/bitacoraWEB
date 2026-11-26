import { useState, type FormEvent } from 'react'
import {
  CATEGORIAS,
  ETIQUETAS_CATEGORIA,
  SUBCATEGORIAS,
  ingresarElemento,
  type Categoria,
} from '../api/elementos'
import '../solicitudes.css'

const FORMULARIO_VACIO = {
  categoria: 'poste' as Categoria,
  subcategoria: null as string | null,
  detalles: '',
  ubicacion: '',
}

// Ingreso de elementos al inventario de bodega. Quedan disponibles y sin código hasta que Geomática lo asigne.
export default function IngresarElementosPage() {
  const [formulario, setFormulario] = useState(FORMULARIO_VACIO)
  const [enviando, setEnviando] = useState(false)
  const [mensaje, setMensaje] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null)

  const subcategorias = SUBCATEGORIAS[formulario.categoria] ?? []

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setMensaje(null)

    if (!formulario.detalles.trim()) {
      setMensaje({ tipo: 'error', texto: 'Escribe los detalles del elemento, por ejemplo "Poste de 12 m".' })
      return
    }
    if (!formulario.ubicacion.trim()) {
      setMensaje({ tipo: 'error', texto: 'Indica la ubicación donde se guardará el elemento.' })
      return
    }

    setEnviando(true)
    try {
      const creado = await ingresarElemento(formulario)
      setFormulario(FORMULARIO_VACIO)
      setMensaje({ tipo: 'exito', texto: `Elemento ingresado: ${creado.nombre}. Quedó disponible en la bodega.` })
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err instanceof Error ? err.message : 'Error inesperado.' })
    } finally {
      setEnviando(false)
    }
  }

  return (
    <section className="solicitudes">
      <header className="solicitudes-encabezado">
        <h2>Ingresar elementos</h2>
        <p>Registra un elemento en la bodega. Quedará disponible y sin código hasta que Geomática lo asigne.</p>
      </header>

      <div className="solicitudes-cuerpo" style={{ gridTemplateColumns: '1fr' }}>
        <form className="tarjeta-form" onSubmit={enviar} noValidate>
          <h3>Nuevo elemento</h3>

          <div className="fila">
            <label>
              Categoría
              <select
                value={formulario.categoria}
                onChange={(e) =>
                  setFormulario((actual) => ({
                    ...actual,
                    categoria: e.target.value as Categoria,
                    subcategoria: null,
                  }))
                }
              >
                {CATEGORIAS.map((c) => (
                  <option key={c} value={c}>{ETIQUETAS_CATEGORIA[c]}</option>
                ))}
              </select>
            </label>

            {subcategorias.length > 0 && (
              <label>
                Subcategoría
                <select
                  value={formulario.subcategoria ?? ''}
                  onChange={(e) =>
                    setFormulario((actual) => ({ ...actual, subcategoria: e.target.value || null }))
                  }
                >
                  <option value="">Sin subcategoría</option>
                  {subcategorias.map((s) => (
                    <option key={s.valor} value={s.valor}>{s.etiqueta}</option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <label>
            Detalle del elemento
            <input
              type="text"
              placeholder="Ej.: Poste de 12 m"
              value={formulario.detalles}
              onChange={(e) => setFormulario((actual) => ({ ...actual, detalles: e.target.value }))}
              maxLength={120}
            />
          </label>

          <label>
            Ubicación donde se guardará
            <input
              type="text"
              placeholder="Ej.: Bodega central, estante 3"
              value={formulario.ubicacion}
              onChange={(e) => setFormulario((actual) => ({ ...actual, ubicacion: e.target.value }))}
              maxLength={200}
            />
          </label>

          {mensaje && (
            <p className={`mensaje ${mensaje.tipo === 'error' ? 'error' : 'exito'}`} role={mensaje.tipo === 'error' ? 'alert' : 'status'}>
              {mensaje.texto}
            </p>
          )}

          <button type="submit" className="boton-principal" disabled={enviando}>
            {enviando ? 'Guardando…' : 'Ingresar elemento'}
          </button>
        </form>
      </div>
    </section>
  )
}
