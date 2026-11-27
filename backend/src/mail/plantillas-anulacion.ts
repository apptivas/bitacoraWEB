import { CorreoPlantilla } from './plantillas-correo';

// Correo que avisa al solicitante que su solicitud fue anulada y sus códigos quedan cancelados.
export function correoAnulacion(datos: { numero: string; codigos: string[] }): CorreoPlantilla {
  const lista = datos.codigos.map((c, i) => `  ${String(i + 1).padStart(2, ' ')}. ${c}`).join('\n');
  return {
    asunto: 'Solicitud anulada: códigos de identificación cancelados',
    mensaje: `Tu solicitud ha sido anulada.

Número de solicitud: ${datos.numero}

Los siguientes códigos de identificación quedan cancelados. No los instales ni los uses:

${lista}

Si necesitas nuevos códigos, puedes registrar una nueva solicitud en la Bitácora.

Este es un mensaje automático de la Bitácora de elementos de ELECGALAPAGOS S.A.`,
  };
}
