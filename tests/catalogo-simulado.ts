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

// Simula GET /catalogo para que la pantalla cargue sin servidor.
export async function simularCatalogo(page: Page): Promise<void> {
  await page.route(/\/catalogo$/, (ruta) => ruta.fulfill({ json: CATALOGO_SIMULADO }));
}
