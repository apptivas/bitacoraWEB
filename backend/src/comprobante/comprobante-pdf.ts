import PDFDocument from 'pdfkit';
import { contenidoDelLogo } from '../mail/correo-html.js';
import type { ImagenArea } from '../mapa/imagen-area.service.js';
import { dibujarElementos, dibujarRedes } from './elementos-pdf.js';
import { Vertice } from '../mapa/poligono.js';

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

// Colores del sistema de diseño (azul marino claro y naranja pastel). El verde es solo el del área marcada en el mapa.
const COLOR = {
  tinta: '#1f2d4a',
  suave: '#55647f',
  borde: '#dce3ef',
  azul: '#3d5a8c',
  azulOscuro: '#314a75',
  azulClaro: '#eef2f9',
  fondoSuave: '#f6f8fc',
  naranja: '#ffd3ae',
  naranjaClaro: '#fff4ea',
  naranjaTexto: '#a14e17',
  area: '#1b6b3a',
} as const;

const MARGEN = 40;
// Espacio al pie de cada página para el número de página.
const PIE = 46;
const FILA = 22;
const RELLENO = 8;

export function generarComprobante(datos: DatosComprobante): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const documento = new PDFDocument({ size: 'A4', margin: MARGEN, bufferPages: true });
    const partes: Buffer[] = [];
    documento.on('data', (fragmento: Buffer) => partes.push(fragmento));
    documento.on('end', () => resolve(Buffer.concat(partes)));
    documento.on('error', reject);

    const x0 = MARGEN;
    const ancho = documento.page.width - 2 * MARGEN;
    // Posición vertical donde sigue el contenido; se maneja a mano para dibujar las tablas con exactitud.
    let y = MARGEN;
    const limite = () => documento.page.height - PIE;

    // Si lo que sigue no cabe en la página, pasa a una nueva.
    const asegurar = (alto: number) => {
      if (y + alto > limite()) {
        documento.addPage();
        y = MARGEN;
      }
    };

    // Título de una sección, con una línea fina debajo.
    const seccion = (texto: string) => {
      asegurar(44);
      y += 16;
      documento
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .fillColor(COLOR.azulOscuro)
        .text(texto, x0, y, { characterSpacing: 0.6, lineBreak: false });
      y += 17;
      documento.moveTo(x0, y).lineTo(x0 + ancho, y).lineWidth(0.8).strokeColor(COLOR.borde).stroke();
      y += 10;
    };

    // Tabla de datos: título opcional y una fila por dato (etiqueta a la izquierda, valor a la derecha).
    const tablaDeDatos = (filas: [string, string][], titulo?: string) => {
      const anchoEtiqueta = Math.round(ancho * 0.3);
      const anchoValor = ancho - anchoEtiqueta;
      if (titulo) {
        asegurar(FILA + 40);
        documento.rect(x0, y, ancho, FILA).fillAndStroke(COLOR.azulClaro, COLOR.borde);
        documento
          .fillColor(COLOR.azulOscuro)
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .text(titulo.toUpperCase(), x0 + RELLENO + 2, y + 7, { characterSpacing: 0.5, lineBreak: false });
        y += FILA;
      }
      for (const [etiqueta, valor] of filas) {
        documento.font('Helvetica').fontSize(10);
        const alto = Math.max(FILA, documento.heightOfString(valor, { width: anchoValor - 2 * RELLENO - 2 }) + 12);
        asegurar(alto);
        documento.rect(x0, y, anchoEtiqueta, alto).fillAndStroke(COLOR.fondoSuave, COLOR.borde);
        documento.rect(x0 + anchoEtiqueta, y, anchoValor, alto).fillAndStroke('#ffffff', COLOR.borde);
        documento
          .fillColor(COLOR.suave)
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .text(etiqueta, x0 + RELLENO + 2, y + 6.5, { width: anchoEtiqueta - 2 * RELLENO, lineBreak: false });
        documento
          .fillColor(COLOR.tinta)
          .font('Helvetica')
          .fontSize(10)
          .text(valor, x0 + anchoEtiqueta + RELLENO + 2, y + 6, { width: anchoValor - 2 * RELLENO - 2 });
        y += alto;
      }
      y += 12;
    };

    // Tabla en cuadrícula con encabezado que se repite si pasa de página. Cada fila lleva `columnas.length` celdas.
    // Las columnas con `mono` se dibujan en letra monoespaciada (los códigos).
    const cuadricula = (columnas: { titulo: string; ancho: number; mono?: boolean }[], filas: string[][]) => {
      const dibujarEncabezado = () => {
        let cx = x0;
        for (const c of columnas) {
          documento.rect(cx, y, c.ancho, FILA).fillAndStroke(COLOR.azulClaro, COLOR.borde);
          documento
            .fillColor(COLOR.azulOscuro)
            .font('Helvetica-Bold')
            .fontSize(8.5)
            .text(c.titulo.toUpperCase(), cx + RELLENO, y + 7, { width: c.ancho - RELLENO, characterSpacing: 0.4, lineBreak: false });
          cx += c.ancho;
        }
        y += FILA;
      };
      asegurar(FILA * 3);
      dibujarEncabezado();
      filas.forEach((fila, i) => {
        if (y + FILA > limite()) {
          documento.addPage();
          y = MARGEN;
          dibujarEncabezado();
        }
        let cx = x0;
        fila.forEach((celda, j) => {
          const c = columnas[j];
          documento.rect(cx, y, c.ancho, FILA).fillAndStroke(i % 2 === 1 ? COLOR.fondoSuave : '#ffffff', COLOR.borde);
          documento
            .fillColor(COLOR.tinta)
            .font(c.mono ? 'Courier-Bold' : 'Helvetica')
            .fontSize(c.mono ? 10.5 : 9.5)
            .text(celda, cx + RELLENO, y + 6.5, { width: c.ancho - RELLENO, lineBreak: false });
          cx += c.ancho;
        });
        y += FILA;
      });
      y += 12;
    };

    // Reparte una lista numerada (códigos, coordenadas) en varios bloques por fila para que ocupe menos páginas.
    const listaNumerada = (valores: string[][], titulos: string[], mono: boolean[], porFila: number) => {
      const anchoNumero = 34;
      const anchoBloque = ancho / porFila;
      const anchosDatos = titulos.slice(1).map(() => (anchoBloque - anchoNumero) / (titulos.length - 1));
      const columnas = Array.from({ length: porFila }, () => [
        { titulo: titulos[0], ancho: anchoNumero },
        ...titulos.slice(1).map((t, k) => ({ titulo: t, ancho: anchosDatos[k], mono: mono[k + 1] })),
      ]).flat();
      const filas: string[][] = [];
      for (let i = 0; i < valores.length; i += porFila) {
        const fila: string[] = [];
        for (let k = 0; k < porFila; k++) {
          const v = valores[i + k];
          fila.push(...(v ?? ['', ...titulos.slice(1).map(() => '')]));
        }
        filas.push(fila);
      }
      cuadricula(columnas, filas);
    };

    // ---- Encabezado: logotipo, título y número de la solicitud ----
    const logo = contenidoDelLogo();
    let xTitulo = x0;
    if (logo) {
      documento.image(logo, x0, y, { width: 92 });
      xTitulo = x0 + 92 + 22;
    }
    documento
      .fillColor(COLOR.tinta)
      .font('Helvetica-Bold')
      .fontSize(20)
      .text('Reporte de solicitud', xTitulo, y + 6, { lineBreak: false });
    documento
      .fillColor(COLOR.suave)
      .font('Helvetica')
      .fontSize(10)
      .text('ETIQUETADO DE ELEMENTOS ELECTRICOS · ELECGALAPAGOS S.A.', xTitulo, y + 33, { lineBreak: false });
    documento.font('Helvetica-Bold').fontSize(12);
    const anchoInsignia = documento.widthOfString(datos.numero) + 24;
    documento.roundedRect(xTitulo, y + 52, anchoInsignia, 22, 11).fill(COLOR.naranja);
    documento.fillColor(COLOR.tinta).text(datos.numero, xTitulo + 12, y + 57.5, { lineBreak: false });
    y += 92;
    documento.moveTo(x0, y).lineTo(x0 + ancho, y).lineWidth(1.2).strokeColor(COLOR.azul).stroke();
    y += 6;

    // ---- Datos de la solicitud ----
    seccion('DATOS DE LA SOLICITUD');
    const total = datos.elementos.reduce((suma, e) => suma + e.cantidad, 0);
    const filas: [string, string][] = [
      ['Número de solicitud', datos.numero],
      ['Fecha de solicitud', formatearFechaDelReporte(datos.fecha)],
    ];
    if (datos.proyecto) filas.push(['Proyecto', datos.proyecto]);
    // Con el nombre del solicitante, el correo de su cuenta va aparte.
    if (datos.nombreSolicitante) {
      filas.push(['Solicitante', datos.nombreSolicitante], ['Correo del solicitante', datos.solicitante]);
    } else {
      filas.push(['Solicitante', datos.solicitante]);
    }
    filas.push(['Motivo', datos.detalles], ['Total de elementos', String(total)]);
    tablaDeDatos(filas);

    // ---- Elementos solicitados y sus códigos ----
    datos.elementos.forEach((elemento, indice) => {
      // Título, datos y al menos el comienzo de los códigos juntos: que no quede el título solo al pie de una página.
      asegurar(44 + FILA * 3 + 20 + FILA * 3);
      seccion(datos.elementos.length > 1 ? `ELEMENTO ${indice + 1} DE ${datos.elementos.length}` : 'DATOS DEL ELEMENTO');
      tablaDeDatos([
        ['Categoría', elemento.categoria],
        ['Subcategoría', elemento.subcategoria ?? 'Sin subcategoría'],
        ['Cantidad', String(elemento.cantidad)],
      ]);
      asegurar(FILA * 4 + 20);
      documento.font('Helvetica-Bold').fontSize(10).fillColor(COLOR.azulOscuro).text('Códigos asignados', x0, y, { lineBreak: false });
      y += 16;
      const porFila = elemento.codigos.length <= 4 ? 1 : elemento.codigos.length <= 12 ? 2 : 3;
      listaNumerada(
        elemento.codigos.map((codigo, i) => [String(i + 1), codigo]),
        ['N.º', 'Código'],
        [false, true],
        porFila,
      );
    });

    // ---- Ubicación ----
    seccion('UBICACIÓN');
    if (datos.poligono) {
      tablaDeDatos([['Área marcada', `${datos.poligono.length} puntos (latitud, longitud)`]]);
      if (datos.imagenArea) {
        // Mapa de la zona con el área marcada encima, en una página donde quepa completo.
        const { limites, imagen, ancho: anchoPx, alto: altoPx } = datos.imagenArea;
        const alto = (ancho * altoPx) / anchoPx;
        asegurar(alto + 50);
        const y0 = y + 2;
        documento.image(imagen, x0, y0, { width: ancho, height: alto });
        documento.rect(x0, y0, ancho, alto).lineWidth(0.6).strokeColor(COLOR.borde).stroke();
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
        documento.polygon(...puntos).fillAndStroke(COLOR.area, COLOR.area);
        documento.fillOpacity(1);
        // Postes y transformadores de la zona, con su icono y su código, de referencia. Dejan libres los números de los
        // vértices del área.
        const reservados = puntos.map(([px, py]) => ({ x: px - 4, y: py - 11, ancho: 18, alto: 15 }));
        dibujarElementos(documento, datos.imagenArea.elementos ?? [], { x: x0, y: y0, ancho, alto }, limites, reservados);
        puntos.forEach(([px, py], i) => {
          documento.circle(px, py, 3).fillAndStroke('#ffffff', COLOR.area);
          documento.fillColor(COLOR.area).font('Helvetica-Bold').fontSize(8).text(String(i + 1), px + 5, py - 10, { lineBreak: false });
        });
        documento.restore();
        const nota = [
          'Área de trabajo marcada, con sus puntos numerados.',
          datos.imagenArea.redes?.length
            ? 'Redes: línea gruesa, media tensión; línea fina, baja tensión; discontinua, subterránea. El color indica el alimentador (gris: sin alimentador).'
            : '',
          datos.imagenArea.elementos?.length ? 'Postes y transformadores (códigos en rojo) de la zona, para ubicarla.' : '',
          'Fondo: manzanas de Geomática.',
        ]
          .filter((frase) => frase !== '')
          .join(' ');
        documento.fillColor(COLOR.suave).font('Helvetica').fontSize(8);
        const altoNota = documento.heightOfString(nota, { width: ancho });
        documento.text(nota, x0, y0 + alto + 5, { width: ancho });
        y = y0 + alto + 5 + altoNota + 12;
      }
      asegurar(FILA * 3 + 20);
      documento.font('Helvetica-Bold').fontSize(10).fillColor(COLOR.azulOscuro).text('Coordenadas de los puntos', x0, y, { lineBreak: false });
      y += 16;
      listaNumerada(
        datos.poligono.map(([lat, lon], i) => [String(i + 1), lat.toFixed(6), lon.toFixed(6)]),
        ['N.º', 'Latitud', 'Longitud'],
        [false, false, false],
        2,
      );
    } else {
      tablaDeDatos([['Área marcada', 'Sin área marcada']]);
    }

    // ---- Especificaciones de marcado ----
    // Van al final, para no cortar la lectura de los códigos. Una vez por categoría, aunque haya varios tipos de la misma.
    const vistas = new Set<string>();
    const conEspecificaciones = datos.elementos.filter((e) => {
      if (!e.especificaciones || vistas.has(e.categoria)) return false;
      vistas.add(e.categoria);
      return true;
    });
    if (conEspecificaciones.length > 0) {
      // El título con su primer recuadro: que no quede el título solo al pie de una página.
      asegurar(44 + 110);
      seccion('ESPECIFICACIONES DE MARCADO');
      const interior = ancho - 2 * 14;
      for (const elemento of conEspecificaciones) {
        const lineas = elemento.especificaciones.split(/\r?\n/).filter((l) => l.trim() !== '');
        documento.font('Helvetica').fontSize(9.5);
        const encabezado = datos.elementos.length > 1 ? 16 : 0;
        const alto = 20 + encabezado + lineas.reduce((suma, l) => suma + documento.heightOfString(l, { width: interior - 12 }) + 4, 0);
        asegurar(alto + 8);
        documento.roundedRect(x0, y, ancho, alto, 8).fillAndStroke(COLOR.naranjaClaro, COLOR.naranja);
        let cy = y + 10;
        if (datos.elementos.length > 1) {
          documento.fillColor(COLOR.naranjaTexto).font('Helvetica-Bold').fontSize(10).text(elemento.categoria, x0 + 14, cy, { lineBreak: false });
          cy += encabezado;
        }
        for (const linea of lineas) {
          documento.fillColor(COLOR.tinta).font('Helvetica').fontSize(9.5);
          documento.text('•', x0 + 14, cy, { lineBreak: false });
          const h = documento.heightOfString(linea, { width: interior - 12 });
          documento.text(linea, x0 + 26, cy, { width: interior - 12 });
          cy += h + 4;
        }
        y += alto + 8;
      }
    }

    // ---- Pie de cada página: documento, solicitud y número de página ----
    const paginas = documento.bufferedPageRange();
    for (let i = paginas.start; i < paginas.start + paginas.count; i++) {
      documento.switchToPage(i);
      // El texto va dentro del margen inferior: sin quitarlo, PDFKit abriría otra página.
      documento.page.margins.bottom = 0;
      const yPie = documento.page.height - 34;
      documento.moveTo(x0, yPie - 8).lineTo(x0 + ancho, yPie - 8).lineWidth(0.6).strokeColor(COLOR.borde).stroke();
      documento
        .fillColor(COLOR.suave)
        .font('Helvetica')
        .fontSize(8)
        .text('Documento generado automáticamente por la Bitácora de elementos · ELECGALAPAGOS S.A.', x0, yPie, { lineBreak: false });
      const derecha = `${datos.numero} · Página ${i - paginas.start + 1} de ${paginas.count}`;
      documento.text(derecha, x0 + ancho - documento.widthOfString(derecha), yPie, { lineBreak: false });
    }

    documento.end();
  });
}
