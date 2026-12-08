import { condicionDeTipos, convertirSimbolo, simbologiaDeCapa, VALOR_SIN_ALIMENTADOR } from './simbologia-gis.js';

describe('simbología del mapa', () => {
  it('convierte una imagen de punto a un icono con su tamaño', () => {
    const s = convertirSimbolo({ type: 'esriPMS', imageData: 'AAAA', contentType: 'image/png', width: 6, height: 6 }, 'esriGeometryPoint');
    expect(s).toEqual({ tipo: 'imagen', src: 'data:image/png;base64,AAAA', ancho: 6, alto: 6 });
  });

  it('convierte líneas y áreas con sus colores de ArcGIS', () => {
    expect(convertirSimbolo({ type: 'esriSLS', color: [255, 0, 0, 255], width: 2 }, 'esriGeometryPolyline')).toEqual({
      tipo: 'linea',
      color: 'rgba(255,0,0,1)',
      grosor: 2,
    });
    expect(
      convertirSimbolo({ type: 'esriSFS', color: [0, 0, 255, 128], outline: { color: [0, 0, 0, 255], width: 1 } }, 'esriGeometryPolygon'),
    ).toEqual({ tipo: 'area', relleno: 'rgba(0,0,255,0.5019607843137255)', borde: 'rgba(0,0,0,1)', grosor: 1 });
  });

  it('usa un símbolo de respaldo si el servicio no entrega uno', () => {
    expect(convertirSimbolo(undefined, 'esriGeometryPoint').tipo).toBe('punto');
    expect(convertirSimbolo({ type: 'esriPMS' }, 'esriGeometryPolyline').tipo).toBe('linea');
  });

  it('agrupa los símbolos por el valor del campo (subtipo o alimentador)', () => {
    const capa = simbologiaDeCapa({
      geometryType: 'esriGeometryPoint',
      drawingInfo: {
        renderer: {
          type: 'uniqueValue',
          field1: 'SUBTIPO',
          defaultSymbol: { type: 'esriPMS', imageData: 'DEF', width: 8, height: 8 },
          uniqueValueInfos: [
            { value: 6, symbol: { type: 'esriPMS', imageData: 'SEIS', width: 6, height: 6 } },
            { value: '8', symbol: { type: 'esriPMS', imageData: 'OCHO', width: 7, height: 7 } },
          ],
        },
      },
    });
    expect(capa.campo).toBe('SUBTIPO');
    expect(capa.porValor['6']).toMatchObject({ src: 'data:image/png;base64,SEIS' });
    expect(capa.porValor['8']).toMatchObject({ src: 'data:image/png;base64,OCHO' });
    expect(capa.porDefecto).toMatchObject({ src: 'data:image/png;base64,DEF' });
  });

  it('una capa con un solo símbolo no tiene campo', () => {
    const capa = simbologiaDeCapa({
      geometryType: 'esriGeometryPolygon',
      drawingInfo: { renderer: { type: 'simple', symbol: { type: 'esriSFS', color: [1, 2, 3, 255] } } },
    });
    expect(capa.campo).toBeNull();
    expect(capa.porDefecto.tipo).toBe('area');
  });
});

describe('leyenda "Sin alimentador"', () => {
  const metadatos = {
    geometryType: 'esriGeometryPolyline',
    drawingInfo: {
      renderer: {
        type: 'uniqueValue',
        field1: 'ALIMENTADORID',
        uniqueValueInfos: [
          { value: '19A', label: 'Alimentador A', symbol: { type: 'esriSLS', color: [0, 128, 0, 255], width: 1 } },
          { value: '19B', label: 'Alimentador B', symbol: { type: 'esriSLS', color: [255, 0, 0, 255], width: 1 } },
        ],
      },
    },
  };

  it('en las redes se agrega al final de la leyenda, en gris', () => {
    const capa = simbologiaDeCapa(metadatos, true);
    expect(capa.leyenda.map((i) => i.etiqueta)).toEqual(['Alimentador A', 'Alimentador B', 'Sin alimentador']);
    const sin = capa.leyenda[2];
    expect(sin.valor).toBe(VALOR_SIN_ALIMENTADOR);
    expect(sin.simbolo).toEqual({ tipo: 'linea', color: 'rgba(123,135,148,1)', grosor: 2 });
    expect(capa.porValor[VALOR_SIN_ALIMENTADOR]).toEqual(sin.simbolo);
  });

  it('en las demás capas no se agrega', () => {
    expect(simbologiaDeCapa(metadatos).leyenda).toHaveLength(2);
  });

  it('una capa sin campo no recibe la entrada', () => {
    const capa = simbologiaDeCapa({ geometryType: 'esriGeometryPolyline', drawingInfo: { renderer: { type: 'simple' } } }, true);
    expect(capa.leyenda).toEqual([]);
  });
});

describe('condicionDeTipos', () => {
  const todos = ['19A', '19B', VALOR_SIN_ALIMENTADOR];

  it('con todos los tipos marcados no filtra', () => {
    expect(condicionDeTipos('ALIMENTADORID', todos, todos)).toBeNull();
  });

  it('con algunos alimentadores marcados, pide solo esos', () => {
    expect(condicionDeTipos('ALIMENTADORID', ['19A'], todos)).toBe("ALIMENTADORID IN ('19A')");
  });

  it('solo "Sin alimentador" pide los tramos vacíos o con un alimentador que no está en la leyenda', () => {
    expect(condicionDeTipos('ALIMENTADORID', [VALOR_SIN_ALIMENTADOR], todos)).toBe(
      "ALIMENTADORID IS NULL OR ALIMENTADORID NOT IN ('19A','19B')",
    );
  });

  it('"Sin alimentador" junto con otros se combina con O', () => {
    expect(condicionDeTipos('ALIMENTADORID', ['19B', VALOR_SIN_ALIMENTADOR], todos)).toBe(
      "ALIMENTADORID IN ('19B') OR ALIMENTADORID IS NULL OR ALIMENTADORID NOT IN ('19A','19B')",
    );
  });

  it('los subtipos numéricos van sin comillas', () => {
    expect(condicionDeTipos('SUBTIPO', ['6', '8'], ['6', '8', '9'])).toBe('SUBTIPO IN (6,8)');
  });
});
