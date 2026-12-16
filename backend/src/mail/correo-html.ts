import { existsSync, readFileSync } from 'node:fs';
import { carpetaArchivos } from '../archivos.js';

// Diseño común de los correos HTML del sistema: logotipo de ELECGALAPAGOS S.A., título, contenido y pie. Los clientes de
// correo solo entienden tablas y estilos en línea, así que todo el marcado es así. Los colores son los del sistema de
// diseño del frontend (azul marino claro y naranja pastel). Todo texto que viene de un usuario se escapa con `esc`.

// Identificador con el que el correo pide el logotipo adjunto (<img src="cid:...">).
export const CID_LOGO = 'logo-elecgalapagos';
export const RUTA_LOGO = carpetaArchivos('logo-elecgalapagos.png');

let logo: Buffer | null | undefined;

// Contenido del logotipo, leído una sola vez. Nulo si el archivo no está.
export function contenidoDelLogo(): Buffer | null {
  if (logo === undefined) logo = existsSync(RUTA_LOGO) ? readFileSync(RUTA_LOGO) : null;
  return logo;
}

const COLOR = {
  fondo: '#eef2f9',
  tarjeta: '#ffffff',
  tinta: '#1f2d4a',
  suave: '#55647f',
  borde: '#dce3ef',
  azul: '#3d5a8c',
  azulOscuro: '#314a75',
  azulClaro: '#eef2f9',
  naranja: '#ffd3ae',
  naranjaClaro: '#fff4ea',
  naranjaTexto: '#a14e17',
} as const;

const FUENTE = "'Segoe UI', Helvetica, Arial, sans-serif";
const MONO = "Consolas, 'Courier New', monospace";

// Escapa el texto para ponerlo dentro de HTML.
export function esc(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Texto con saltos de línea: cada salto pasa a <br>.
function conSaltos(texto: string): string {
  return esc(texto).replace(/\r?\n/g, '<br>');
}

export function saludo(correo: string): string {
  return `<p style="margin:0 0 16px;font-size:16px;line-height:24px;color:${COLOR.tinta};">Hola, <strong>${esc(correo)}</strong>:</p>`;
}

export function parrafo(texto: string): string {
  return `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:${COLOR.tinta};">${conSaltos(texto)}</p>`;
}

// Subtítulo de una sección dentro del correo.
export function seccion(titulo: string): string {
  return `<h2 style="margin:28px 0 12px;font-size:16px;line-height:22px;font-weight:700;color:${COLOR.azulOscuro};">${esc(titulo)}</h2>`;
}

// Lista con viñetas.
export function lista(items: string[]): string {
  const filas = items
    .map((i) => `<li style="margin:0 0 6px;font-size:15px;line-height:22px;color:${COLOR.tinta};">${conSaltos(i)}</li>`)
    .join('');
  return `<ul style="margin:0 0 16px;padding:0 0 0 22px;">${filas}</ul>`;
}

// Lista numerada (pasos).
export function pasos(items: string[]): string {
  const filas = items
    .map((i) => `<li style="margin:0 0 8px;font-size:15px;line-height:22px;color:${COLOR.tinta};">${conSaltos(i)}</li>`)
    .join('');
  return `<ol style="margin:0 0 16px;padding:0 0 0 22px;">${filas}</ol>`;
}

// Tabla de datos: una fila por dato, con la etiqueta a la izquierda y el valor a la derecha.
export function tablaDeDatos(filas: [string, string][], opciones: { titulo?: string } = {}): string {
  const encabezado = opciones.titulo
    ? `<tr><td colspan="2" style="padding:10px 16px;background:${COLOR.azulClaro};border-bottom:1px solid ${COLOR.borde};font-size:13px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:${COLOR.azulOscuro};">${esc(opciones.titulo)}</td></tr>`
    : '';
  const cuerpo = filas
    .map(
      ([etiqueta, valor], i) =>
        `<tr><td width="34%" valign="top" style="padding:10px 16px;${i > 0 ? `border-top:1px solid ${COLOR.borde};` : ''}font-size:14px;line-height:20px;font-weight:600;color:${COLOR.suave};">${esc(etiqueta)}</td>` +
        `<td valign="top" style="padding:10px 16px;${i > 0 ? `border-top:1px solid ${COLOR.borde};` : ''}font-size:14px;line-height:20px;color:${COLOR.tinta};">${conSaltos(valor)}</td></tr>`,
    )
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border:1px solid ${COLOR.borde};border-radius:10px;border-collapse:separate;border-spacing:0;overflow:hidden;">${encabezado}${cuerpo}</table>`;
}

// Tabla con encabezado y varias columnas (por ejemplo, los códigos asignados). `columnas` lleva el texto del encabezado;
// cada fila es una lista de celdas ya listas en HTML (para poder dar formato a un código).
export function tablaDeColumnas(columnas: string[], filas: string[][], anchos: string[] = []): string {
  const cabecera = columnas
    .map(
      (c, i) =>
        `<th align="left" ${anchos[i] ? `width="${anchos[i]}"` : ''} style="padding:10px 16px;background:${COLOR.azulClaro};border-bottom:1px solid ${COLOR.borde};font-size:13px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:${COLOR.azulOscuro};">${esc(c)}</th>`,
    )
    .join('');
  const cuerpo = filas
    .map(
      (celdas, i) =>
        `<tr>${celdas
          .map(
            (c) =>
              `<td style="padding:10px 16px;${i > 0 ? `border-top:1px solid ${COLOR.borde};` : ''}background:${i % 2 === 1 ? '#f6f8fc' : COLOR.tarjeta};font-size:14px;line-height:20px;color:${COLOR.tinta};">${c}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border:1px solid ${COLOR.borde};border-radius:10px;border-collapse:separate;border-spacing:0;overflow:hidden;"><tr>${cabecera}</tr>${cuerpo}</table>`;
}

// Un código serial: tipo monoespaciado y en negrita, para leerlo y copiarlo sin confundir caracteres.
export function codigoSerial(codigo: string): string {
  return `<span style="font-family:${MONO};font-size:15px;font-weight:700;letter-spacing:0.04em;color:${COLOR.tinta};">${esc(codigo)}</span>`;
}

// Código de verificación o recuperación: grande y centrado, dentro de un recuadro.
export function codigoDestacado(codigo: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;"><tr><td align="center" style="padding:18px 16px;background:${COLOR.azulClaro};border:1px solid ${COLOR.borde};border-radius:10px;"><span style="font-family:${MONO};font-size:32px;line-height:40px;font-weight:700;letter-spacing:0.3em;color:${COLOR.azulOscuro};">${esc(codigo)}</span></td></tr></table>`;
}

// Recuadro naranja pastel para lo que no se debe pasar por alto.
export function aviso(titulo: string, cuerpoHtml: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;"><tr><td style="padding:14px 16px;background:${COLOR.naranjaClaro};border:1px solid ${COLOR.naranja};border-radius:10px;font-size:14px;line-height:21px;color:${COLOR.tinta};"><strong style="color:${COLOR.naranjaTexto};">${esc(titulo)}</strong><br>${cuerpoHtml}</td></tr></table>`;
}

// Botón de enlace.
export function boton(texto: string, enlace: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 20px;"><tr><td style="background:${COLOR.azul};border-radius:10px;"><a href="${esc(enlace)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 24px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;">${esc(texto)}</a></td></tr></table>`;
}

// Texto secundario (avisos de seguridad, aclaraciones).
export function nota(texto: string): string {
  return `<p style="margin:0 0 12px;font-size:13px;line-height:20px;color:${COLOR.suave};">${conSaltos(texto)}</p>`;
}

export interface DatosLayout {
  // Título grande del correo, junto al logotipo.
  titulo: string;
  // Línea debajo del título (por ejemplo, el número de la solicitud).
  subtitulo?: string;
  // Texto que algunos clientes muestran junto al asunto en la bandeja de entrada.
  vistaPrevia?: string;
  // HTML del contenido, armado con los bloques de este archivo.
  contenido: string;
}

// Correo completo: logotipo arriba, tarjeta blanca con el contenido y pie con la firma del área.
export function layoutCorreo(datos: DatosLayout): string {
  const vistaPrevia = datos.vistaPrevia
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${COLOR.fondo};">${esc(datos.vistaPrevia)}</div>`
    : '';
  const subtitulo = datos.subtitulo
    ? `<p style="margin:6px 0 0;font-size:15px;line-height:22px;color:${COLOR.suave};">${esc(datos.subtitulo)}</p>`
    : '';
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(datos.titulo)}</title>
</head>
<body style="margin:0;padding:0;background:${COLOR.fondo};font-family:${FUENTE};">
${vistaPrevia}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR.fondo};">
<tr><td align="center" style="padding:24px 12px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${COLOR.tarjeta};border-radius:16px;border:1px solid ${COLOR.borde};">
    <tr><td style="padding:28px 32px 20px;border-bottom:1px solid ${COLOR.borde};">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td valign="middle" width="110" style="padding-right:20px;"><img src="cid:${CID_LOGO}" width="100" alt="ELECGALAPAGOS S.A." style="display:block;width:100px;height:auto;border:0;"></td>
        <td valign="middle"><h1 style="margin:0;font-size:22px;line-height:28px;font-weight:700;color:${COLOR.tinta};">${esc(datos.titulo)}</h1>${subtitulo}</td>
      </tr></table>
    </td></tr>
    <tr><td style="padding:28px 32px 12px;">
${datos.contenido}
    </td></tr>
    <tr><td style="padding:20px 32px 28px;border-top:1px solid ${COLOR.borde};">
      <p style="margin:0 0 4px;font-size:14px;line-height:20px;color:${COLOR.tinta};"><strong>Plataforma SIG</strong><br>ELECGALAPAGOS S.A.</p>
      <p style="margin:8px 0 0;font-size:12px;line-height:18px;color:${COLOR.suave};">Este es un mensaje automático de la plataforma de Etiquetado de elementos: no es necesario responderlo.</p>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}
