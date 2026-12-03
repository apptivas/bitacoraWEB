import PDFDocument from 'pdfkit';
import type { ImagenArea } from '../mapa/imagen-area.service';
import { dibujarElementos, dibujarRedes } from './elementos-pdf';
import { Vertice } from '../mapa/poligono';

// Reporte de una solicitud: un PDF por número de solicitud, con todas sus unidades y sus códigos.
// Un tipo de elemento de la solicitud, con sus unidades y códigos.
export interface ElementoComprobante {
  categoria: string;
  subcategoria: string | null;
  cantidad: number;
  codigos: string[];
  especificaciones: string;
}

export interface DatosComprobante {
  numero: string;
  fecha: Date;
  // Correo de la cuenta que registró la solicitud.
  solicitante: string;
  // Nombre del proyecto y de la persona que solicita (vacíos en las solicitudes anteriores).
  proyecto?: string;
  nombreSolicitante?: string;
  detalles: string;
  poligono: Vertice[] | null;
  // Imagen del mapa de la zona de trabajo, para dibujar el área sobre ella. Si falta, el reporte sale sin imagen.
  imagenArea?: ImagenArea | null;
  // Una solicitud puede pedir varios tipos de elemento.
  elementos: ElementoComprobante[];
}

// La fecha del reporte va sin la hora en que se hizo la solicitud: solo el día, por ejemplo "2 de diciembre de 2026".
const FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'long' });

export function formatearFechaDelReporte(fecha: Date): string {
  return FECHA.format(fecha);
}

export function generarComprobante(datos: DatosComprobante): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const documento = new PDFDocument({ size: 'A4', margin: 50 });
    const partes: Buffer[] = [];
    documento.on('data', (fragmento: Buffer) => partes.push(fragmento));
    documento.on('end', () => resolve(Buffer.concat(partes)));
    documento.on('error', reject);

    const campo = (etiqueta: string, valor: string) => {
      documento
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(`${etiqueta}: `, { continued: true })
        .font('Helvetica')
        .text(valor);
    };
    const titulo = (texto: string) => {
      documento.moveDown(0.8).font('Helvetica-Bold').fontSize(11).fillColor('#0b4f6c').text(texto).fillColor('#000');
      documento.moveDown(0.2);
    };

    documento.font('Helvetica-Bold').fontSize(14).fillColor('#0b4f6c').text('ELECGALAPAGOS S.A.');
    documento.font('Helvetica').fontSize(10).fillColor('#000').text('Bitácora de elementos de red eléctrica');
    documento.moveDown(0.6).font('Helvetica-Bold').fontSize(16).text('REPORTE DE SOLICITUD');

    documento.moveDown(0.6);
    campo('Número de solicitud', datos.numero);
    campo('Fecha de solicitud', formatearFechaDelReporte(datos.fecha));
    // Con el nombre del solicitante, el correo de su cuenta va aparte.
    if (datos.proyecto) campo('Proyecto', datos.proyecto);
    if (datos.nombreSolicitante) {
      campo('Solicitante', datos.nombreSolicitante);
      campo('Correo del solicitante', datos.solicitante);
    } else {
      campo('Solicitante', datos.solicitante);
    }

    campo('Motivo', datos.detalles);

    datos.elementos.forEach((elemento, indice) => {
      titulo(datos.elementos.length > 1 ? `ELEMENTO ${indice + 1} DE ${datos.elementos.length}` : 'DATOS DEL ELEMENTO');
      campo('Categoría', elemento.categoria);
      campo('Subcategoría', elemento.subcategoria ?? 'Sin subcategoría');
      campo('Cantidad', String(elemento.cantidad));
      documento.moveDown(0.3).font('Helvetica-Bold').fontSize(10).text('Códigos asignados:');
      elemento.codigos.forEach((codigo, i) => {
        documento.font('Helvetica').fontSize(10).text(`${String(i + 1).padStart(3, ' ')}.   ${codigo}`);
      });
    });

    titulo('UBICACIÓN');
    if (datos.poligono) {
      campo('Área marcada', `${datos.poligono.length} puntos (latitud, longitud)`);
      if (datos.imagenArea) {
        // Mapa de la zona con el área marcada encima, en una página donde quepa completo.
        const { limites, imagen, ancho: anchoPx, alto: altoPx } = datos.imagenArea;
        const margenes = documento.page.margins;
        const ancho = documento.page.width - margenes.left - margenes.right;
        const alto = (ancho * altoPx) / anchoPx;
        if (documento.y + alto + 40 > documento.page.height - margenes.bottom) documento.addPage();
        const x0 = margenes.left;
        const y0 = documento.y + 6;
        documento.image(imagen, x0, y0, { width: ancho, height: alto });
        documento.rect(x0, y0, ancho, alto).lineWidth(0.5).strokeColor('#999999').stroke();
        // Cada punto se ubica por su latitud y longitud dentro de los límites de la imagen.
        const puntos = datos.poligono.map(([lat, lon]): [number, number] => [
          x0 + ((lon - limites.minLon) / (limites.maxLon - limites.minLon)) * ancho,
          y0 + ((limites.maxLat - lat) / (limites.maxLat - limites.minLat)) * alto,
        ]);
        // Las redes de baja y media tensión de la zona, debajo del área marcada y de los elementos.
        dibujarRedes(documento, datos.imagenArea.redes ?? [], { x: x0, y: y0, ancho, alto }, limites);
        documento.save();
        documento.rect(x0, y0, ancho, alto).clip();
        documento.lineWidth(1.8).fillOpacity(0.28).strokeOpacity(1);
        documento.polygon(...puntos).fillAndStroke('#1b6b3a', '#1b6b3a');
        documento.fillOpacity(1);
        // Postes y transformadores de la zona, con su icono y su código, de referencia. Dejan libres los números de los
        // vértices del área.
        const reservados = puntos.map(([x, y]) => ({ x: x - 4, y: y - 11, ancho: 18, alto: 15 }));
        dibujarElementos(documento, datos.imagenArea.elementos ?? [], { x: x0, y: y0, ancho, alto }, limites, reservados);
        puntos.forEach(([x, y], i) => {
          documento.circle(x, y, 3).fillAndStroke('#ffffff', '#1b6b3a');
          documento.fillColor('#1b6b3a').font('Helvetica-Bold').fontSize(8).text(String(i + 1), x + 5, y - 10, { lineBreak: false });
        });
        documento.restore();
        documento
          .fillColor('#555555')
          .font('Helvetica')
          .fontSize(8)
          .text(
            [
              'Área de trabajo marcada, con sus puntos numerados.',
              datos.imagenArea.redes?.length
                ? 'Redes: línea gruesa, media tensión; línea fina, baja tensión; discontinua, subterránea. El color indica el alimentador (gris: sin alimentador).'
                : '',
              datos.imagenArea.elementos?.length ? 'Postes y transformadores (códigos en rojo) de la zona, para ubicarla.' : '',
              'Fondo: manzanas de Geomática.',
            ]
              .filter((frase) => frase !== '')
              .join(' '),
            x0,
            y0 + alto + 5,
            { width: ancho },
          );
        documento.fillColor('#000000').x = margenes.left;
        documento.moveDown(0.5);
      }
      datos.poligono.forEach(([lat, lon], i) => {
        documento.font('Helvetica').fontSize(9).text(`${String(i + 1).padStart(3, ' ')}.   ${lat.toFixed(6)}, ${lon.toFixed(6)}`);
      });
    } else {
      campo('Área marcada', 'Por marcar en el mapa');
    }

    // Las especificaciones de marcado van al final, para no cortar la lectura de los códigos.
    // Una vez por categoría, aunque haya varios tipos de la misma.
    const vistas = new Set<string>();
    const conEspecificaciones = datos.elementos.filter((e) => {
      if (!e.especificaciones || vistas.has(e.categoria)) return false;
      vistas.add(e.categoria);
      return true;
    });
    if (conEspecificaciones.length > 0) {
      titulo('ESPECIFICACIONES DE MARCADO');
      conEspecificaciones.forEach((elemento) => {
        if (datos.elementos.length > 1) documento.font('Helvetica-Bold').fontSize(10).text(`${elemento.categoria}:`);
        documento.font('Helvetica').fontSize(10).text(elemento.especificaciones, { align: 'left' });
        documento.moveDown(0.4);
      });
    }

    documento.moveDown(2);
    documento
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#555')
      .text('Documento generado automáticamente por la Bitácora de elementos.', { align: 'center' });

    documento.end();
  });
}
