import type { ElementoMapa, IconoElemento, LimitesImagen, TramoRed } from '../mapa/imagen-area.service.js';

// Dibujo de las redes eléctricas y de los postes y transformadores sobre la imagen del área de trabajo del reporte. Las
// redes van debajo; cada elemento lleva su icono y su código al lado, sin que los códigos se encimen entre sí ni tapen
// otros iconos.

export interface Rect {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

export function seSolapan(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.ancho && a.x + a.ancho > b.x && a.y < b.y + b.alto && a.y + a.alto > b.y;
}

function contenido(r: Rect, marco: Rect): boolean {
  return r.x >= marco.x && r.y >= marco.y && r.x + r.ancho <= marco.x + marco.ancho && r.y + r.alto <= marco.y + marco.alto;
}

// Dónde poner la etiqueta de un icono: a la derecha, a la izquierda, arriba o abajo, la primera posición que quede
// dentro del mapa y no choque con nada ya dibujado. Si ninguna sirve devuelve null (la etiqueta se omite).
export function ubicarEtiqueta(
  centro: { x: number; y: number },
  radio: number,
  ancho: number,
  alto: number,
  ocupados: Rect[],
  marco: Rect,
): Rect | null {
  const separacion = 1.5;
  const candidatas: Rect[] = [
    { x: centro.x + radio + separacion, y: centro.y - alto / 2, ancho, alto },
    { x: centro.x - radio - separacion - ancho, y: centro.y - alto / 2, ancho, alto },
    { x: centro.x - ancho / 2, y: centro.y - radio - separacion - alto, ancho, alto },
    { x: centro.x - ancho / 2, y: centro.y + radio + separacion, ancho, alto },
  ];
  return candidatas.find((c) => contenido(c, marco) && !ocupados.some((o) => seSolapan(c, o))) ?? null;
}

// Medidas con las que se dibuja el icono en el reporte, en puntos. Se ve bien aunque el icono original sea muy pequeño.
export function medidasDelIcono(icono: IconoElemento): { ancho: number; alto: number } {
  if (icono.tipo === 'punto') {
    const diametro = Math.min(8, Math.max(4, icono.radio * 1.8));
    return { ancho: diametro, alto: diametro };
  }
  const ancho = Math.min(13, Math.max(7, icono.ancho * 0.8));
  const alto = Math.min(14, Math.max(7, ancho * (icono.alto / Math.max(1, icono.ancho))));
  return { ancho, alto };
}

// Lo que necesita dibujar: un documento de pdfkit (solo se usan sus funciones de dibujo y de texto).
type Documento = PDFKit.PDFDocument;

function dibujarPunto(documento: Documento, x: number, y: number, ancho: number, color: [number, number, number]) {
  documento.save();
  documento.lineWidth(0.6).fillColor(color).strokeColor('#ffffff').circle(x, y, ancho / 2).fillAndStroke();
  documento.restore();
}

// Grosor de las redes en el reporte, en puntos: la media tensión se ve más gruesa que la baja.
const GROSOR_RED = { baja: 1.0, media: 2.0 };

// Dibuja las redes de baja y media tensión sobre el mapa que ocupa `marco` y cubre `limites`, cada tramo con el color de
// su alimentador. Las subterráneas van discontinuas, y la media tensión encima de la baja. Devuelve cuántas líneas se
// dibujaron.
export function dibujarRedes(documento: Documento, redes: TramoRed[], marco: Rect, limites: LimitesImagen): number {
  const proyectar = (lon: number, lat: number): [number, number] => [
    marco.x + ((lon - limites.minLon) / (limites.maxLon - limites.minLon)) * marco.ancho,
    marco.y + ((limites.maxLat - lat) / (limites.maxLat - limites.minLat)) * marco.alto,
  ];
  // La baja tensión primero: la media tensión, más importante, queda encima donde se cruzan.
  const ordenadas = [...redes].sort((a, b) => Number(a.tension === 'media') - Number(b.tension === 'media'));
  let dibujadas = 0;
  documento.save();
  documento.rect(marco.x, marco.y, marco.ancho, marco.alto).clip();
  documento.lineCap('round').lineJoin('round');
  for (const tramo of ordenadas) {
    documento.lineWidth(GROSOR_RED[tramo.tension]).strokeColor(tramo.color);
    if (tramo.subterranea) documento.dash(3.2, { space: 2.2 });
    else documento.undash();
    for (const linea of tramo.lineas) {
      if (linea.length < 2) continue;
      const [primero, ...resto] = linea.map(([lon, lat]) => proyectar(lon, lat));
      documento.moveTo(primero[0], primero[1]);
      for (const [x, y] of resto) documento.lineTo(x, y);
      documento.stroke();
      dibujadas++;
    }
  }
  documento.undash();
  documento.restore();
  return dibujadas;
}

// Dibuja los elementos sobre el mapa que ocupa `marco` y cubre `limites`. `reservados` son zonas que no deben taparse
// (por ejemplo los números de los vértices del área). Devuelve cuántos iconos y etiquetas se dibujaron.
export function dibujarElementos(
  documento: Documento,
  elementos: ElementoMapa[],
  marco: Rect,
  limites: LimitesImagen,
  reservados: Rect[] = [],
): { iconos: number; etiquetas: number } {
  const proyectados = elementos
    .map((elemento) => ({
      elemento,
      x: marco.x + ((elemento.lon - limites.minLon) / (limites.maxLon - limites.minLon)) * marco.ancho,
      y: marco.y + ((limites.maxLat - elemento.lat) / (limites.maxLat - limites.minLat)) * marco.alto,
    }))
    .filter((p) => p.x >= marco.x && p.x <= marco.x + marco.ancho && p.y >= marco.y && p.y <= marco.y + marco.alto);

  const ocupados: Rect[] = [...reservados];
  const tamanos: { ancho: number; alto: number }[] = [];

  // Primero todos los iconos, para que ninguna etiqueta tape el icono de otro elemento.
  documento.save();
  documento.rect(marco.x, marco.y, marco.ancho, marco.alto).clip();
  for (const p of proyectados) {
    const medidas = medidasDelIcono(p.elemento.icono);
    tamanos.push(medidas);
    ocupados.push({ x: p.x - medidas.ancho / 2, y: p.y - medidas.alto / 2, ancho: medidas.ancho, alto: medidas.alto });
    const icono = p.elemento.icono;
    if (icono.tipo === 'imagen') {
      try {
        documento.image(icono.datos, p.x - medidas.ancho / 2, p.y - medidas.alto / 2, { width: medidas.ancho, height: medidas.alto });
        continue;
      } catch {
        // Imagen dañada: se dibuja un punto en su lugar.
      }
      dibujarPunto(documento, p.x, p.y, 5, [90, 98, 110]);
    } else {
      dibujarPunto(documento, p.x, p.y, medidas.ancho, icono.color);
    }
  }

  // Después los códigos, de a uno, en la primera posición libre. Si no hay lugar, ese código se omite.
  documento.font('Helvetica-Bold').fontSize(6);
  const altoTexto = 7;
  let etiquetas = 0;
  for (const [indice, p] of proyectados.entries()) {
    const texto = p.elemento.codigo;
    const ancho = documento.widthOfString(texto) + 1;
    const medidas = tamanos[indice];
    const lugar = ubicarEtiqueta({ x: p.x, y: p.y }, Math.max(medidas.ancho, medidas.alto) / 2, ancho, altoTexto, ocupados, marco);
    if (!lugar) continue;
    ocupados.push(lugar);
    etiquetas++;
    const color = p.elemento.categoria === 'transformador' ? '#8a1c1c' : '#1b1b1b';
    // Borde blanco alrededor de las letras, para leerlas sobre las calles y las redes.
    documento.lineWidth(1.6).lineJoin('round').strokeColor('#ffffff');
    documento.text(texto, lugar.x, lugar.y + 0.5, { lineBreak: false, stroke: true, fill: false });
    documento.fillColor(color).text(texto, lugar.x, lugar.y + 0.5, { lineBreak: false });
  }
  documento.restore();
  return { iconos: proyectados.length, etiquetas };
}
