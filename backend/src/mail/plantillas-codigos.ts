import { aviso, codigoSerial, esc, layoutCorreo, nota, parrafo, seccion, tablaDeColumnas, tablaDeDatos } from './correo-html.js';
import { CorreoPlantilla } from './plantillas-correo.js';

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

// Texto de marcado de una categoría (vacío si no tiene uno definido). Lo usan el correo y el comprobante.
export function especificacionesDe(categoria: string): string {
  return ESPECIFICACIONES[categoria] ?? '';
}

// Los códigos asignados a un tipo de elemento de la solicitud.
export interface GrupoCorreoCodigos {
  categoria: string;
  // Nombres visibles, resueltos por el catálogo.
  nombreCategoria: string;
  subcategoriaEtiqueta: string | null;
  // Cada unidad tiene su propio código; todas comparten el número de solicitud.
  unidades: { numero: string; codigo: string }[];
}

export interface DatosCorreoCodigos {
  // true si el reporte PDF de la solicitud va adjunto al correo.
  reporteAdjunto?: boolean;
  // Nombre del proyecto y de quien solicita. Las solicitudes anteriores no los tienen.
  proyecto?: string;
  nombreSolicitante?: string;
  detalles: string;
  // Cuándo se registró la solicitud.
  fecha?: Date;
  // Una solicitud puede pedir varios tipos de elemento.
  grupos: GrupoCorreoCodigos[];
}

const FORMATO_FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Pacific/Galapagos' });

// Las especificaciones de marcado como vinetas dentro del recuadro "Recuerda que": una por línea del texto.
function vinetas(texto: string): string {
  const items = texto
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '')
    .map((l) => `<li style="margin:0 0 4px;">${esc(l.trim())}</li>`)
    .join('');
  return `<ul style="margin:6px 0 0;padding:0 0 0 20px;">${items}</ul>`;
}

// Versión con diseño del correo de códigos: tabla con los datos de la solicitud y, por cada tipo de elemento, una tabla
// con sus datos y otra con los códigos asignados.
function htmlCodigosAsignados(datos: DatosCorreoCodigos, numero: string): string {
  const total = datos.grupos.reduce((suma, g) => suma + g.unidades.length, 0);
  const filas: [string, string][] = [['Número de solicitud', numero]];
  if (datos.fecha) filas.push(['Fecha', FORMATO_FECHA.format(datos.fecha)]);
  if (datos.proyecto) filas.push(['Proyecto', datos.proyecto]);
  if (datos.nombreSolicitante) filas.push(['Solicitante', datos.nombreSolicitante]);
  filas.push(['Motivo', datos.detalles], ['Total de elementos', String(total)]);

  const varios = datos.grupos.length > 1;
  const elementos = datos.grupos
    .map((grupo, i) => {
      const datosDelElemento: [string, string][] = [['Elemento', grupo.nombreCategoria]];
      if (grupo.subcategoriaEtiqueta) datosDelElemento.push(['Características', grupo.subcategoriaEtiqueta]);
      datosDelElemento.push(['Cantidad', String(grupo.unidades.length)]);
      return (
        (varios ? seccion(`Elemento ${i + 1} de ${datos.grupos.length}`) : '') +
        tablaDeDatos(datosDelElemento, { titulo: 'Datos del elemento' }) +
        tablaDeColumnas(
          ['N.º', 'Código asignado'],
          grupo.unidades.map((u, n) => [String(n + 1), codigoSerial(u.codigo)]),
          ['20%', '80%'],
        )
      );
    })
    .join('');

  // Las especificaciones de marcado van al final, una vez por categoría.
  const vistas = new Set<string>();
  const recordatorios: string[] = [];
  for (const grupo of datos.grupos) {
    const texto = ESPECIFICACIONES[grupo.categoria] ?? '';
    if (!texto || vistas.has(grupo.categoria)) continue;
    vistas.add(grupo.categoria);
    recordatorios.push((varios ? `<strong>${esc(grupo.nombreCategoria)}</strong>` : '') + vinetas(texto));
  }

  return (
    parrafo('Tu solicitud fue registrada y se asignó un código de identificación a cada unidad de los materiales solicitados.') +
    tablaDeDatos(filas, { titulo: 'Datos de la solicitud' }) +
    (datos.reporteAdjunto ? nota('Adjuntamos el reporte de tu solicitud en formato PDF.') : '') +
    seccion('Códigos asignados') +
    elementos +
    (recordatorios.length > 0 ? aviso('Recuerda que', recordatorios.join('')) : '')
  );
}

// Correo al solicitante con el número de su solicitud y los códigos de cada tipo de elemento,
// con las especificaciones de marcado de cada tipo.
export function correoCodigosAsignados(datos: DatosCorreoCodigos): CorreoPlantilla {
  const numero = datos.grupos[0]?.unidades[0]?.numero ?? '';
  const bloques = datos.grupos.map((grupo) => {
    const lista = grupo.unidades
      .map((u, i) => `  ${String(i + 1).padStart(2, ' ')}. ${u.codigo}`)
      .join('\n');
    return `Elemento: ${grupo.nombreCategoria}${grupo.subcategoriaEtiqueta ? ` (${grupo.subcategoriaEtiqueta})` : ''}
Cantidad: ${grupo.unidades.length}

Códigos asignados:
${lista}`;
  });

  // Las especificaciones de marcado van al final, para no cortar la lectura de los códigos.
  // Una vez por categoría, aunque haya varios tipos de la misma.
  const vistas = new Set<string>();
  const especificaciones: string[] = [];
  for (const grupo of datos.grupos) {
    const texto = ESPECIFICACIONES[grupo.categoria] ?? '';
    if (!texto || vistas.has(grupo.categoria)) continue;
    vistas.add(grupo.categoria);
    especificaciones.push(datos.grupos.length > 1 ? `${grupo.nombreCategoria}:\n${texto}` : texto);
  }
  const recuerda = especificaciones.length > 0 ? `Recuerda que:\n${especificaciones.join('\n\n')}\n\n` : '';

  return {
    asunto: 'Solicitud registrada: códigos de identificación asignados',
    html: layoutCorreo({
      titulo: 'Solicitud registrada',
      subtitulo: numero ? `Solicitud ${numero}` : undefined,
      vistaPrevia: `Tu solicitud ${numero} fue registrada y ya tienes tus códigos de identificación.`,
      contenido: htmlCodigosAsignados(datos, numero),
    }),
    mensaje: `Tu solicitud ha sido registrada.

Número de solicitud: ${numero}
${datos.proyecto ? `Proyecto: ${datos.proyecto}\n` : ''}${datos.nombreSolicitante ? `Solicitante: ${datos.nombreSolicitante}\n` : ''}Detalles: ${datos.detalles}

A continuación se te asignan los códigos de identificación de los materiales solicitados:

${datos.reporteAdjunto ? 'Adjuntamos el reporte de tu solicitud en formato PDF.\n\n' : ''}${bloques.join('\n----------------------------------------\n\n')}

${recuerda}Este es un mensaje automático de la Plataforma de Etiquetado de elementos de ELECGALAPAGOS S.A.`,
  };
}
