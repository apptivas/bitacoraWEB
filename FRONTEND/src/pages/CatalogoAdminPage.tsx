import { useEffect, useState, type FormEvent } from 'react'
import '../administracion.css'
import {
  crearCategoriaCatalogo,
  crearGrupoCatalogo,
  crearOpcionCatalogo,
  obtenerCatalogoAdmin,
  quitarCategoriaCatalogo,
  quitarGrupoCatalogo,
  quitarOpcionCatalogo,
  type CategoriaCatalogo,
} from '../api/catalogo'

const CLAVE = /^[a-z0-9_]{1,40}$/
const PREFIJO = /^[A-Z]{0,6}$/

// Catálogo de materiales: el administrador agrega y quita categorías, grupos y opciones.
// Quitar no borra: lo quitado deja de ofrecerse, y las solicitudes existentes lo siguen mostrando.
export default function CatalogoAdminPage() {
  const [categorias, setCategorias] = useState<CategoriaCatalogo[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [recargar, setRecargar] = useState(0)

  useEffect(() => {
    let vigente = true
    obtenerCatalogoAdmin()
      .then((datos) => {
        if (!vigente) return
        setCategorias(datos)
        setError(null)
      })
      .catch((err: Error) => {
        if (vigente) setError(err.message)
      })
    return () => {
      vigente = false
    }
  }, [recargar])

  // Ejecuta un cambio, muestra el resultado y recarga la lista. Devuelve si se guardó.
  async function ejecutar(accion: () => Promise<unknown>, mensajeOk: string): Promise<boolean> {
    setAviso(null)
    setError(null)
    try {
      await accion()
      setAviso(mensajeOk)
      setRecargar((n) => n + 1)
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el cambio.')
      return false
    }
  }

  function quitar(nombre: string, accion: () => Promise<unknown>) {
    if (!window.confirm(`¿Quitar "${nombre}" del catálogo? Las solicitudes existentes se mantienen.`)) return
    void ejecutar(accion, `"${nombre}" se quitó del catálogo.`)
  }

  return (
    <section className="administracion catalogo-admin">
      <header className="administracion-encabezado">
        <div>
          <h2>Catálogo de materiales</h2>
          <p>
            Agrega o quita categorías, grupos y opciones. Cada grupo con opciones activas es obligatorio al solicitar.
            El prefijo y el número inicial definen los códigos de una categoría nueva.
          </p>
        </div>
      </header>

      {aviso && <p className="mensaje aviso" role="status">{aviso}</p>}
      {error && <p className="mensaje error" role="alert">{error}</p>}
      {!error && categorias === null && <p className="vacio-texto">Cargando…</p>}

      {categorias?.map((c) => (
        <div key={c.clave} className="tabla-admin catalogo-bloque">
          <div className="catalogo-cabecera">
            <div>
              <strong>{c.etiqueta}</strong>
              <span className="sub"> · clave {c.clave}</span>
              <div className="sub">
                {c.prefijo ? `Prefijo ${c.prefijo}` : 'Sin prefijo'}, {c.digitos} dígitos, desde {c.inicio}
              </div>
            </div>
            {c.activa ? (
              <button
                type="button"
                className="boton-eliminar"
                onClick={() => quitar(c.etiqueta, () => quitarCategoriaCatalogo(c.clave))}
              >
                Quitar categoría
              </button>
            ) : (
              <span className="sub">Quitada</span>
            )}
          </div>

          {c.activa && (
            <>
              {c.grupos.map((g) => (
                <div key={g.id} className="catalogo-grupo">
                  <div className="catalogo-cabecera">
                    <span>
                      {g.etiqueta} <span className="sub">({g.clave})</span>
                      {!g.activo && <span className="sub"> · quitado</span>}
                    </span>
                    {g.activo && (
                      <button
                        type="button"
                        className="boton-texto"
                        onClick={() => quitar(g.etiqueta, () => quitarGrupoCatalogo(g.id))}
                      >
                        Quitar grupo
                      </button>
                    )}
                  </div>
                  <ul className="catalogo-opciones">
                    {g.opciones.map((o) => (
                      <li key={o.id}>
                        {o.etiqueta} <span className="sub">({o.valor})</span>
                        {o.activa ? (
                          <button
                            type="button"
                            className="boton-texto"
                            onClick={() => quitar(o.etiqueta, () => quitarOpcionCatalogo(o.id))}
                          >
                            Quitar
                          </button>
                        ) : (
                          <span className="sub"> · quitada</span>
                        )}
                      </li>
                    ))}
                  </ul>
                  {g.activo && (
                    <FormularioOpcion
                      onAgregar={(datos) =>
                        ejecutar(() => crearOpcionCatalogo(g.id, datos), `Opción "${datos.etiqueta}" agregada.`)
                      }
                    />
                  )}
                </div>
              ))}
              <FormularioGrupo
                onAgregar={(datos) =>
                  ejecutar(() => crearGrupoCatalogo(c.clave, datos), `Grupo "${datos.etiqueta}" agregado.`)
                }
              />
            </>
          )}
        </div>
      ))}

      <FormularioCategoria
        onAgregar={(datos) =>
          ejecutar(() => crearCategoriaCatalogo(datos), `Categoría "${datos.etiqueta}" agregada.`)
        }
      />
    </section>
  )
}

function FormularioCategoria({
  onAgregar,
}: {
  onAgregar: (datos: { clave: string; etiqueta: string; prefijo: string; digitos: number; inicio: number }) => Promise<boolean>
}) {
  const [clave, setClave] = useState('')
  const [etiqueta, setEtiqueta] = useState('')
  const [prefijo, setPrefijo] = useState('')
  const [digitos, setDigitos] = useState(4)
  const [inicio, setInicio] = useState(1)
  const [error, setError] = useState<string | null>(null)

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (!CLAVE.test(clave.trim())) return setError('La clave solo admite minúsculas, números y guion bajo.')
    if (!PREFIJO.test(prefijo.trim())) return setError('El prefijo solo admite letras mayúsculas (máximo 6).')
    setError(null)
    void onAgregar({ clave: clave.trim(), etiqueta: etiqueta.trim(), prefijo: prefijo.trim(), digitos, inicio }).then((ok) => {
      if (!ok) return
      setClave('')
      setEtiqueta('')
      setPrefijo('')
    })
  }

  return (
    <form className="tabla-admin catalogo-bloque catalogo-form" onSubmit={enviar}>
      <strong>Agregar categoría</strong>
      {error && <p className="mensaje error" role="alert">{error}</p>}
      <div className="catalogo-campos">
        <label>Clave<input value={clave} onChange={(e) => setClave(e.target.value)} placeholder="caja_revision" required /></label>
        <label>Nombre<input value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} placeholder="Cajas de revisión" required /></label>
        <label>Prefijo<input value={prefijo} onChange={(e) => setPrefijo(e.target.value)} placeholder="CJ (puede quedar vacío)" /></label>
        <label>Dígitos<input type="number" min={1} max={9} value={digitos} onChange={(e) => setDigitos(Number(e.target.value))} /></label>
        <label>Número inicial<input type="number" min={1} value={inicio} onChange={(e) => setInicio(Number(e.target.value))} /></label>
      </div>
      <button type="submit" className="boton-principal">Agregar categoría</button>
    </form>
  )
}

function FormularioGrupo({ onAgregar }: { onAgregar: (datos: { clave: string; etiqueta: string }) => Promise<boolean> }) {
  const [clave, setClave] = useState('')
  const [etiqueta, setEtiqueta] = useState('')
  const [error, setError] = useState<string | null>(null)

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (!CLAVE.test(clave.trim())) return setError('La clave solo admite minúsculas, números y guion bajo.')
    setError(null)
    void onAgregar({ clave: clave.trim(), etiqueta: etiqueta.trim() }).then((ok) => {
      if (!ok) return
      setClave('')
      setEtiqueta('')
    })
  }

  return (
    <form className="catalogo-form" onSubmit={enviar}>
      {error && <p className="mensaje error" role="alert">{error}</p>}
      <div className="catalogo-campos">
        <label>Clave del grupo<input value={clave} onChange={(e) => setClave(e.target.value)} placeholder="color" required /></label>
        <label>Nombre del grupo<input value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} placeholder="Color" required /></label>
      </div>
      <button type="submit" className="boton-texto">Agregar grupo</button>
    </form>
  )
}

function FormularioOpcion({ onAgregar }: { onAgregar: (datos: { valor: string; etiqueta: string }) => Promise<boolean> }) {
  const [valor, setValor] = useState('')
  const [etiqueta, setEtiqueta] = useState('')
  const [error, setError] = useState<string | null>(null)

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (!CLAVE.test(valor.trim())) return setError('El valor solo admite minúsculas, números y guion bajo.')
    setError(null)
    void onAgregar({ valor: valor.trim(), etiqueta: etiqueta.trim() }).then((ok) => {
      if (!ok) return
      setValor('')
      setEtiqueta('')
    })
  }

  return (
    <form className="catalogo-form catalogo-opcion-form" onSubmit={enviar}>
      {error && <p className="mensaje error" role="alert">{error}</p>}
      <div className="catalogo-campos">
        <label>Valor<input value={valor} onChange={(e) => setValor(e.target.value)} placeholder="rojo" required /></label>
        <label>Nombre<input value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} placeholder="Rojo" required /></label>
      </div>
      <button type="submit" className="boton-texto">Agregar opción</button>
    </form>
  )
}
