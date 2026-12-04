import { useEffect, useRef } from 'react'
import { IconoCerrar, IconoMarcador } from './Iconos'
import '../aviso-inicial.css'

// Segundos que la ventana queda abierta si nadie la cierra.
export const SEGUNDOS_AVISO_INICIAL = 5

interface Props {
  onCerrar: () => void
}

// Ventana modal que aparece una vez al iniciar sesión, centrada en la pantalla. Se cierra con el botón, con Escape,
// al hacer clic fuera de ella o sola a los 5 segundos.
export default function AvisoInicial({ onCerrar }: Props) {
  const botonCerrar = useRef<HTMLButtonElement>(null)
  // El padre pasa una función nueva en cada render: se guarda en una referencia para no reiniciar los 5 segundos.
  const cerrar = useRef(onCerrar)
  useEffect(() => {
    cerrar.current = onCerrar
  })

  useEffect(() => {
    const temporizador = window.setTimeout(() => cerrar.current(), SEGUNDOS_AVISO_INICIAL * 1000)
    return () => window.clearTimeout(temporizador)
  }, [])

  useEffect(() => {
    botonCerrar.current?.focus()
    function alPulsar(evento: KeyboardEvent) {
      if (evento.key === 'Escape') cerrar.current()
    }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  }, [])

  return (
    <div className="aviso-inicial-fondo" onClick={onCerrar}>
      <div
        className="aviso-inicial"
        role="dialog"
        aria-modal="true"
        aria-describedby="aviso-inicial-texto"
        aria-label="Aviso"
        onClick={(evento) => evento.stopPropagation()}
      >
        <button ref={botonCerrar} type="button" className="aviso-inicial-cerrar" aria-label="Cerrar aviso" onClick={onCerrar}>
          <IconoCerrar tamano={18} />
        </button>
        <span className="aviso-inicial-icono">
          <IconoMarcador tamano={28} />
        </span>
        <p id="aviso-inicial-texto" className="aviso-inicial-texto">
          Seleccione el área donde van a ir destinados los elementos.
        </p>
      </div>
    </div>
  )
}
