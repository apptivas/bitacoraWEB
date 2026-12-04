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
  type GrupoCatalogo,
} from '../api/catalogo'

const PREFIJO = /^[A-Z]{0,6}$/

// Catálogo de materiales: el administrador agrega y quita categorías, grupos y opciones.
// Quitar no borra: lo quitado deja de ofrecerse, y las solicitudes existentes lo siguen mostrando.
// Un grupo puede depender de otro (la capacidad de un transformador depende de sus fases): cada opción dice a cuáles
// opciones del otro grupo aplica.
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
              {c.grupos.map((g) => {
                const padre = g.dependeDeGrupoId === null ? undefined : c.grupos.find((p) => p.id === g.dependeDeGrupoId)
                return (
                <div key={g.id} className="catalogo-grupo">
                  <div className="catalogo-cabecera">
                    <span>
                      {g.etiqueta}
                      {padre && <span className="sub"> · depende de {padre.etiqueta}</span>}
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
                        {o.etiqueta}
                        {padre && o.padres.length > 0 && (
                          <span className="sub"> · aplica a {etiquetasDe(padre, o.padres)}</span>
                        )}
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
                      padre={padre?.activo ? padre : undefined}
                      onAgregar={(datos) =>
                        ejecutar(() => crearOpcionCatalogo(g.id, datos), `Opción "${datos.etiqueta}" agregada.`)
                      }
                    />
                  )}
                </div>
                )
              })}
              <FormularioGrupo
                grupos={c.grupos.filter((g) => g.activo)}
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
  onAgregar: (datos: { etiqueta: string; prefijo: string; digitos: number; inicio: number }) => Promise<boolean>
}) {
  const [etiqueta, setEtiqueta] = useState('')
  const [prefijo, setPrefijo] = useState('')
  const [digitos, setDigitos] = useState(4)
  const [inicio, setInicio] = useState(1)
  const [error, setError] = useState<string | null>(null)

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (!PREFIJO.test(prefijo.trim())) return setError('El prefijo solo admite letras mayúsculas (máximo 6).')
    setError(null)
    void onAgregar({ etiqueta: etiqueta.trim(), prefijo: prefijo.trim(), digitos, inicio }).then((ok) => {
      if (!ok) return
      setEtiqueta('')
      setPrefijo('')
    })
  }

  return (
    <form className="tabla-admin catalogo-bloque catalogo-form" onSubmit={enviar}>
      <strong>Agregar categoría</strong>
      {error && <p className="mensaje error" role="alert">{error}</p>}
      <div className="catalogo-campos">
        <label>Nombre<input value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} maxLength={80} placeholder="Cajas de revisión" required /></label>
        <label>Prefijo<input value={prefijo} onChange={(e) => setPrefijo(e.target.value)} placeholder="CJ (puede quedar vacío)" /></label>
        <label>Dígitos<input type="number" min={1} max={9} value={digitos} onChange={(e) => setDigitos(Number(e.target.value))} /></label>
        <label>Número inicial<input type="number" min={1} value={inicio} onChange={(e) => setInicio(Number(e.target.value))} /></label>
      </div>
      <button type="submit" className="boton-principal">Agregar categoría</button>
    </form>
  )
}

// Nombres de las opciones de un grupo según su valor (también las quitadas, que pueden seguir en las asociaciones).
function etiquetasDe(grupo: GrupoCatalogo, valores: string[]): string {
  return valores.map((v) => grupo.opciones.find((o) => o.valor === v)?.etiqueta ?? v).join(', ')
}

function FormularioGrupo({
  grupos,
  onAgregar,
}: {
  // Grupos activos de la categoría: de uno de ellos puede depender el nuevo.
  grupos: GrupoCatalogo[]
  onAgregar: (datos: { etiqueta: string; dependeDeGrupoId?: number }) => Promise<boolean>
}) {
  const [etiqueta, setEtiqueta] = useState('')
  const [dependeDe, setDependeDe] = useState('')
  const [error, setError] = useState<string | null>(null)

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    setError(null)
    void onAgregar({ etiqueta: etiqueta.trim(), ...(dependeDe !== '' ? { dependeDeGrupoId: Number(dependeDe) } : {}) }).then((ok) => {
      if (!ok) return
      setEtiqueta('')
      setDependeDe('')
    })
  }

  return (
    <form className="catalogo-form" onSubmit={enviar}>
      {error && <p className="mensaje error" role="alert">{error}</p>}
      <div className="catalogo-campos">
        <label>Nombre del grupo<input value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} maxLength={80} placeholder="Color" required /></label>
        {grupos.length > 0 && (
          <label>
            Depende de (opcional)
            <select value={dependeDe} onChange={(e) => setDependeDe(e.target.value)}>
              <option value="">Ninguno (independiente)</option>
              {grupos.map((g) => (
                <option key={g.id} value={g.id}>{g.etiqueta}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <button type="submit" className="boton-texto">Agregar grupo</button>
    </form>
  )
}

function FormularioOpcion({
  padre,
  onAgregar,
}: {
  // Grupo activo del que depende el de esta opción: hay que marcar a cuáles de sus opciones aplica.
  padre?: GrupoCatalogo
  onAgregar: (datos: { etiqueta: string; padres?: string[] }) => Promise<boolean>
}) {
  const [etiqueta, setEtiqueta] = useState('')
  const [marcadas, setMarcadas] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const opcionesDelPadre = padre?.opciones.filter((o) => o.activa) ?? []

  function alternar(valor: string) {
    setMarcadas((actuales) => (actuales.includes(valor) ? actuales.filter((v) => v !== valor) : [...actuales, valor]))
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    setError(null)
    const padres = opcionesDelPadre.map((o) => o.valor).filter((v) => marcadas.includes(v))
    if (padre && padres.length === 0) return setError(`Marca al menos una opción de ${padre.etiqueta}.`)
    // Se conservan las marcas: se suelen agregar varias opciones seguidas para la misma opción del otro grupo.
    void onAgregar({ etiqueta: etiqueta.trim(), ...(padre ? { padres } : {}) }).then((ok) => {
      if (!ok) return
      setEtiqueta('')
    })
  }

  return (
    <form className="catalogo-form catalogo-opcion-form" onSubmit={enviar}>
      {error && <p className="mensaje error" role="alert">{error}</p>}
      <div className="catalogo-campos">
        <label>Nombre<input value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} maxLength={80} placeholder="Rojo" required /></label>
        {padre && (
          <fieldset className="catalogo-aplica">
            <legend>Aplica a ({padre.etiqueta})</legend>
            {opcionesDelPadre.map((o) => (
              <label key={o.valor} className="catalogo-aplica-opcion">
                <input type="checkbox" checked={marcadas.includes(o.valor)} onChange={() => alternar(o.valor)} />
                {o.etiqueta}
              </label>
            ))}
          </fieldset>
        )}
      </div>
      <button type="submit" className="boton-texto">Agregar opción</button>
    </form>
  )
}
