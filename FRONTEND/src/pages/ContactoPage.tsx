import '../contacto.css'

// Datos de la persona a la que se acude cuando hay problemas con el sistema.
const ADMINISTRADOR = {
  nombre: 'Ing. Xavier Flores',
  cargo: 'Jefe de Geomática',
  correo: 'xavier.flores@elecgalapagos.com.ec',
  telefono: '+593 99 882 1783',
}

// Pantalla "Contacto": cómo comunicarse con el administrador del sistema.
export default function ContactoPage() {
  return (
    <section className="contacto">
      <header className="contacto-encabezado">
        <h2>Contactar al administrador</h2>
        <p>Si tienes problemas con el sistema, comunícate con el responsable.</p>
      </header>

      <article className="contacto-tarjeta" aria-label="Datos del administrador">
        <div className="contacto-persona">
          <h3>{ADMINISTRADOR.nombre}</h3>
          <p>{ADMINISTRADOR.cargo}</p>
        </div>

        <dl className="contacto-datos">
          <dt>Correo</dt>
          <dd>
            <a href={`mailto:${ADMINISTRADOR.correo}`}>{ADMINISTRADOR.correo}</a>
          </dd>
          <dt>Teléfono</dt>
          <dd>
            <a href={`tel:${ADMINISTRADOR.telefono.replace(/\s/g, '')}`}>{ADMINISTRADOR.telefono}</a>
          </dd>
        </dl>
      </article>
    </section>
  )
}
