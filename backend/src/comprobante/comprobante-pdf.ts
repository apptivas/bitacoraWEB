import PDFDocument from 'pdfkit';
import { Vertice } from '../mapa/poligono';

// Comprobante de una solicitud: un PDF por número de solicitud, con todas sus unidades y sus códigos.
export interface DatosComprobante {
  numero: string;
  fecha: Date;
  solicitante: string;
  categoria: string;
  subcategoria: string | null;
  cantidad: number;
  detalles: string;
  isla: string;
  destino: string;
  poligono: Vertice[] | null;
  codigos: string[];
  especificaciones: string;
}

const FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'long', timeStyle: 'short' });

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
    documento.moveDown(0.6).font('Helvetica-Bold').fontSize(16).text('COMPROBANTE DE SOLICITUD');

    documento.moveDown(0.6);
    campo('Número de solicitud', datos.numero);
    campo('Fecha de solicitud', FECHA.format(datos.fecha));
    campo('Solicitante', datos.solicitante);

    titulo('DATOS DEL ELEMENTO');
    campo('Categoría', datos.categoria);
    campo('Subcategoría', datos.subcategoria ?? 'Sin subcategoría');
    campo('Cantidad', String(datos.cantidad));
    campo('Motivo', datos.detalles);

    titulo('UBICACIÓN');
    campo('Isla', datos.isla);
    campo('Destino (dirección)', datos.destino);
    if (datos.poligono) {
      campo('Área marcada', `${datos.poligono.length} puntos (latitud, longitud)`);
      datos.poligono.forEach(([lat, lon], i) => {
        documento.font('Helvetica').fontSize(9).text(`${String(i + 1).padStart(3, ' ')}.   ${lat.toFixed(6)}, ${lon.toFixed(6)}`);
      });
    } else {
      campo('Área marcada', 'Por marcar en el mapa');
    }

    titulo('CÓDIGOS ASIGNADOS');
    datos.codigos.forEach((codigo, i) => {
      documento.font('Helvetica').fontSize(10).text(`${String(i + 1).padStart(3, ' ')}.   ${codigo}`);
    });

    if (datos.especificaciones) {
      titulo('ESPECIFICACIONES DE MARCADO');
      documento.font('Helvetica').fontSize(10).text(datos.especificaciones, { align: 'left' });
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
