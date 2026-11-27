import { etiquetaSubcategoria } from '../catalogo/catalogo';
import { CorreoPlantilla } from './plantillas-correo';

// Especificaciones de marcado según el Manual de etiquetado de nuevos elementos (GD.GG.851.MG.02).
const ESPECIFICACIONES: Readonly<Record<string, string>> = {
  poste: `Placa metálica de aluminio de 41 x 6 cm, de un solo cuerpo y con fondo blanco.
Números rojos en alto relieve, pintura esmalte y laminado de protección anticorrosivo.
Cada dígito de 5,4 cm de alto y 4,5 cm de ancho, en tipo de letra Arial Bold.
Logo de ELECGALAPAGOS S.A. de 2,1 cm de alto y 4,7 cm, en alto relieve color blanco.
El primer dígito debe iniciar a 7,5 metros de la base del poste.`,

  transformador: `Sticker rojo reflectivo adhesivo.
Código con las siglas EEPG a la izquierda y los 4 dígitos en vertical, leídos de arriba hacia abajo.
Dígitos de 6 x 4 cm con 1 cm de grosor, en tipo de letra Arial.
Colocar en el lado frontal o lateral del elemento.`,

  gabinete: `Sticker rojo reflectivo adhesivo.
Código con las siglas EEPG a la izquierda y los 4 dígitos en vertical, leídos de arriba hacia abajo.
Dígitos de 6 x 4 cm con 1 cm de grosor, en tipo de letra Arial.
Colocar en el lado frontal o lateral del elemento.`,

  pozo: `Marcado en el exterior de la tapa, en color rojo y en bajo relieve.
Código con las siglas EEPG en la parte superior y los 4 dígitos en horizontal.
Dígitos de 6 x 4 cm, en tipo de letra Arial.`,
};

const NOMBRES: Readonly<Record<string, string>> = {
  poste: 'Poste',
  transformador: 'Transformador',
  gabinete: 'Gabinete',
  pozo: 'Pozo',
};

export interface DatosCorreoCodigos {
  categoria: string;
  subcategoria: string | null;
  detalles: string;
  // Cada unidad tiene su propio número de solicitud y su código.
  unidades: { numero: string; codigo: string }[];
}

// Correo al solicitante con los números y códigos de cada unidad, y las especificaciones de su tipo de elemento.
export function correoCodigosAsignados(datos: DatosCorreoCodigos): CorreoPlantilla {
  const numero = datos.unidades[0]?.numero ?? '';
  const lista = datos.unidades
    .map((u, i) => `  ${String(i + 1).padStart(2, ' ')}. ${u.codigo}`)
    .join('\n');
  const nombre = NOMBRES[datos.categoria] ?? datos.categoria;
  const especificaciones = ESPECIFICACIONES[datos.categoria] ?? '';

  return {
    asunto: 'Solicitud registrada: códigos de identificación asignados',
    mensaje: `Tu solicitud ha sido registrada.

Número de solicitud: ${numero}

A continuación se te asignan los códigos de identificación de los materiales solicitados:

Elemento: ${nombre}${datos.subcategoria ? ` (${etiquetaSubcategoria(datos.subcategoria)})` : ''}
Detalles: ${datos.detalles}
Cantidad: ${datos.unidades.length}

Códigos asignados:
${lista}

Recuerda que:
${especificaciones}

Este es un mensaje automático de la Bitácora de elementos de ELECGALAPAGOS S.A.`,
  };
}
