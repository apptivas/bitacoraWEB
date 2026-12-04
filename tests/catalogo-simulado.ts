import type { Page } from '@playwright/test';

// Catálogo de ejemplo con la misma forma que responde GET /catalogo. Se usa para no tocar la base real.
export const CATALOGO_SIMULADO = [
  {
    clave: 'poste', etiqueta: 'Postes', prefijo: '', digitos: 6, inicio: 143533, activa: true,
    grupos: [
      {
        id: 1, clave: 'altura', etiqueta: 'Altura', activo: true,
        opciones: [
          { id: 1, valor: '12m', etiqueta: '12 m', activa: true },
          { id: 2, valor: '9m', etiqueta: '9 m', activa: true },
        ],
      },
      {
        id: 2, clave: 'material', etiqueta: 'Material', activo: true,
        opciones: [
          { id: 3, valor: 'hormigon', etiqueta: 'Hormigón', activa: true },
          { id: 4, valor: 'madera', etiqueta: 'Madera', activa: true },
        ],
      },
    ],
  },
  {
    clave: 'transformador', etiqueta: 'Transformadores', prefijo: 'EEPG', digitos: 4, inicio: 2062, activa: true,
    grupos: [
      {
        id: 5, clave: 'fases', etiqueta: 'Fases', activo: true,
        opciones: [
          { id: 6, valor: 'monofasico', etiqueta: 'Monofásico', activa: true },
          { id: 7, valor: 'trifasico', etiqueta: 'Trifásico', activa: true },
        ],
      },
      { id: 8, clave: 'capacidad', etiqueta: 'Capacidad', activo: true, opciones: [] },
    ],
  },
  {
    clave: 'pozo', etiqueta: 'Pozos', prefijo: 'EEPG', digitos: 4, inicio: 551, activa: true,
    grupos: [
      {
        id: 9, clave: 'tapa', etiqueta: 'Tapa', activo: true,
        opciones: [
          { id: 10, valor: 'tapa_metal', etiqueta: 'Tapa de metal', activa: true },
          { id: 11, valor: 'tapa_hormigon', etiqueta: 'Tapa de hormigón', activa: true },
        ],
      },
    ],
  },
  { clave: 'gabinete', etiqueta: 'Gabinetes', prefijo: 'EEPG', digitos: 4, inicio: 1, activa: true, grupos: [] },
];

// El mismo catálogo, pero con la capacidad de los transformadores según sus fases: 5 kVA solo monofásico, 30 kVA solo
// trifásico y 15 kVA en los dos.
export const CATALOGO_CON_CAPACIDADES = CATALOGO_SIMULADO.map((categoria) =>
  categoria.clave !== 'transformador'
    ? categoria
    : {
        ...categoria,
        grupos: [
          categoria.grupos[0],
          {
            id: 8, clave: 'capacidad', etiqueta: 'Capacidad', activo: true, dependeDeGrupoId: 5,
            opciones: [
              { id: 20, valor: '5_kva', etiqueta: '5 kVA', activa: true, padres: ['monofasico'] },
              { id: 21, valor: '15_kva', etiqueta: '15 kVA', activa: true, padres: ['monofasico', 'trifasico'] },
              { id: 22, valor: '30_kva', etiqueta: '30 kVA', activa: true, padres: ['trifasico'] },
            ],
          },
        ],
      },
);

// Simula GET /catalogo para que la pantalla cargue sin servidor.
export async function simularCatalogo(page: Page, catalogo: unknown = CATALOGO_SIMULADO): Promise<void> {
  await page.route(/\/catalogo$/, (ruta) => ruta.fulfill({ json: catalogo }));
}
