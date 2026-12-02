import PDFDocument from 'pdfkit';
import { Vertice } from '../mapa/poligono';

// Comprobante de una solicitud: un PDF por número de solicitud, con todas sus unidades y sus códigos.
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
  solicitante: string;
  detalles: string;
  poligono: Vertice[] | null;
  // Una solicitud puede pedir varios tipos de elemento.
  elementos: ElementoComprobante[];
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
