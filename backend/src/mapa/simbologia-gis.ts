// Simbología de una capa de Geomática, traducida a lo que necesita el mapa.
// Los iconos de punto son las mismas imágenes que usa el visor (se entregan en base64).
export type Simbolo =
  | { tipo: 'imagen'; src: string; ancho: number; alto: number }
  | { tipo: 'punto'; color: string; radio: number }
  | { tipo: 'linea'; color: string; grosor: number }
  | { tipo: 'area'; relleno: string; borde: string; grosor: number };

// Un tipo de elemento de la leyenda: su valor, su nombre y su símbolo.
export interface ItemLeyenda {
  valor: string;
  etiqueta: string;
  simbolo: Simbolo;
}

// Entrada de la leyenda para los tramos de red que no tienen alimentador (o tienen uno sin color). El servicio no los
// dibuja porque su estilo no trae símbolo por defecto; el mapa los dibuja con este símbolo gris.
export const VALOR_SIN_ALIMENTADOR = '__sin_alimentador__';
const SIMBOLO_SIN_ALIMENTADOR: Simbolo = { tipo: 'linea', color: 'rgba(123,135,148,1)', grosor: 2 };

export interface SimbologiaCapa {
  // Tipos de la capa con su nombre, para la leyenda del mapa.
  leyenda: ItemLeyenda[];
  // Escala mínima de visualización de la capa (denominador, por ejemplo 2500 = 1:2500). 0 = sin límite.
  escalaMinima: number;
  // Campo que decide el símbolo (SUBTIPO, ALIMENTADORID...). Null si todos los elementos se dibujan igual.
  campo: string | null;
  porDefecto: Simbolo;
  porValor: Record<string, Simbolo>;
}

// Símbolo de respaldo, por si el servicio no entrega uno para un valor.
function defectoPara(geometria: string | undefined): Simbolo {
  if (geometria === 'esriGeometryPolyline') return { tipo: 'linea', color: 'rgba(43,123,185,1)', grosor: 2 };
  if (geometria === 'esriGeometryPolygon') {
    return { tipo: 'area', relleno: 'rgba(43,123,185,0.15)', borde: 'rgba(43,123,185,1)', grosor: 1 };
  }
  return { tipo: 'punto', color: 'rgba(11,79,108,1)', radio: 4 };
}

// Color de ArcGIS [rojo, verde, azul, alfa (0-255)] a color CSS.
function colorEsri(c: number[] | undefined | null, respaldo: string): string {
  if (!c || c.length < 3) return respaldo;
  const alfa = c.length > 3 ? (c[3] ?? 255) / 255 : 1;
  return `rgba(${c[0]},${c[1]},${c[2]},${alfa})`;
}

interface SimboloEsri {
  type?: string;
  imageData?: string;
  contentType?: string;
  width?: number;
  height?: number;
  size?: number;
  color?: number[] | null;
  outline?: { color?: number[] | null; width?: number } | null;
}

export function convertirSimbolo(simbolo: SimboloEsri | null | undefined, geometria: string | undefined): Simbolo {
  const respaldo = defectoPara(geometria);
  if (!simbolo) return respaldo;
  switch (simbolo.type) {
    case 'esriPMS':
      if (simbolo.imageData) {
        return {
          tipo: 'imagen',
          src: `data:${simbolo.contentType ?? 'image/png'};base64,${simbolo.imageData}`,
          ancho: simbolo.width ?? 8,
          alto: simbolo.height ?? 8,
        };
      }
      return respaldo;
    case 'esriSMS':
      return {
        tipo: 'punto',
        color: colorEsri(simbolo.color, 'rgba(11,79,108,1)'),
        radio: Math.max(2, (simbolo.size ?? 8) / 2),
      };
    case 'esriSLS':
      return { tipo: 'linea', color: colorEsri(simbolo.color, 'rgba(43,123,185,1)'), grosor: simbolo.width ?? 1 };
    case 'esriSFS':
      return {
        tipo: 'area',
        relleno: colorEsri(simbolo.color, 'rgba(43,123,185,0.15)'),
        borde: colorEsri(simbolo.outline?.color, 'rgba(43,123,185,1)'),
        grosor: simbolo.outline?.width ?? 1,
      };
    default:
      return respaldo;
  }
}

// Respuesta de GET .../FeatureServer/:id?f=json, reducida a lo que usa la simbología.
export interface MetadatosCapaGis {
  name?: string;
  geometryType?: string;
  minScale?: number;
  drawingInfo?: {
    renderer?: {
      type?: string;
      symbol?: SimboloEsri;
      field1?: string;
      defaultSymbol?: SimboloEsri;
      uniqueValueInfos?: { value: string | number; label?: string; symbol?: SimboloEsri }[];
    };
  };
}

// conSinAlimentador: agrega al final de la leyenda la entrada "Sin alimentador" (solo en las redes).
export function simbologiaDeCapa(metadatos: MetadatosCapaGis, conSinAlimentador = false): SimbologiaCapa {
  const capa: SimbologiaCapa = { ...simbologiaDeRenderer(metadatos), escalaMinima: metadatos.minScale ?? 0 };
  if (conSinAlimentador && capa.campo) {
    capa.leyenda = [...capa.leyenda, { valor: VALOR_SIN_ALIMENTADOR, etiqueta: 'Sin alimentador', simbolo: SIMBOLO_SIN_ALIMENTADOR }];
    capa.porValor = { ...capa.porValor, [VALOR_SIN_ALIMENTADOR]: SIMBOLO_SIN_ALIMENTADOR };
  }
  return capa;
}

// Condición del servicio para mostrar solo los tipos marcados en la leyenda; null si están todos marcados.
// "Sin alimentador" muestra los tramos con el campo vacío o con un valor que no está en la leyenda.
export function condicionDeTipos(campo: string, valores: string[], todos: string[]): string | null {
  if (todos.length > 0 && todos.every((v) => valores.includes(v))) return null;
  const numerico = campo === 'SUBTIPO' && valores.every((v) => /^\d+$/.test(v));
  const lista = (items: string[]) => items.map((v) => (numerico ? v : `'${v.replace(/'/g, "''")}'`)).join(',');
  const conocidos = valores.filter((v) => v !== VALOR_SIN_ALIMENTADOR);
  const partes: string[] = [];
  if (conocidos.length > 0) partes.push(`${campo} IN (${lista(conocidos)})`);
  if (valores.includes(VALOR_SIN_ALIMENTADOR)) {
    const delServicio = todos.filter((v) => v !== VALOR_SIN_ALIMENTADOR);
    partes.push(`${campo} IS NULL`);
    if (delServicio.length > 0) partes.push(`${campo} NOT IN (${lista(delServicio)})`);
  }
  return partes.join(' OR ');
}

function simbologiaDeRenderer(metadatos: MetadatosCapaGis): Omit<SimbologiaCapa, 'escalaMinima'> {
  const geometria = metadatos.geometryType;
  const renderer = metadatos.drawingInfo?.renderer;
  if (!renderer) return { leyenda: [], campo: null, porDefecto: defectoPara(geometria), porValor: {} };

  if (renderer.type === 'uniqueValue') {
    const porValor: Record<string, Simbolo> = {};
    const leyenda: ItemLeyenda[] = [];
    for (const info of renderer.uniqueValueInfos ?? []) {
      const simbolo = convertirSimbolo(info.symbol, geometria);
      porValor[String(info.value)] = simbolo;
      leyenda.push({ valor: String(info.value), etiqueta: info.label ?? String(info.value), simbolo });
    }
    return {
      leyenda,
      campo: renderer.field1 ?? null,
      porDefecto: convertirSimbolo(renderer.defaultSymbol, geometria),
      porValor,
    };
  }
  return { leyenda: [], campo: null, porDefecto: convertirSimbolo(renderer.symbol, geometria), porValor: {} };
}
