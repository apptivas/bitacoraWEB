import { aviso, codigoSerial, layoutCorreo, nota, parrafo, tablaDeColumnas, tablaDeDatos } from './correo-html.js';
import { CorreoPlantilla } from './plantillas-correo.js';

// Correo que avisa al solicitante que su solicitud fue anulada y sus códigos quedan cancelados.
export function correoAnulacion(datos: { numero: string; codigos: string[] }): CorreoPlantilla {
  const lista = datos.codigos.map((c, i) => `  ${String(i + 1).padStart(2, ' ')}. ${c}`).join('\n');
  return {
    asunto: 'Solicitud anulada: códigos de identificación cancelados',
    html: layoutCorreo({
      titulo: 'Solicitud anulada',
      subtitulo: `Solicitud ${datos.numero}`,
      vistaPrevia: `La solicitud ${datos.numero} fue anulada y sus códigos quedan cancelados.`,
      contenido:
        parrafo('Tu solicitud ha sido anulada.') +
        tablaDeDatos([['Número de solicitud', datos.numero], ['Códigos cancelados', String(datos.codigos.length)]], { titulo: 'Datos de la solicitud' }) +
        aviso('No los instales ni los uses.', 'Los siguientes códigos de identificación quedan cancelados.') +
        tablaDeColumnas(
          ['N.º', 'Código cancelado'],
          datos.codigos.map((c, i) => [String(i + 1), codigoSerial(c)]),
          ['20%', '80%'],
        ) +
        nota('Si necesitas nuevos códigos, puedes registrar una nueva solicitud en la Plataforma de Etiquetado.'),
    }),
    mensaje: `Tu solicitud ha sido anulada.

Número de solicitud: ${datos.numero}

Los siguientes códigos de identificación quedan cancelados. No los instales ni los uses:

${lista}

Si necesitas nuevos códigos, puedes registrar una nueva solicitud en la Plataforma de Etiquetado.

Este es un mensaje automático de la Plataforma de Etiquetado de elementos de ELECGALAPAGOS S.A.`,
  };
}
