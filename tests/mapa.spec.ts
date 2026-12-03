import { expect, test, type Page } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// Pruebas del mapa. Se simula la API del backend.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/capas$/, (ruta) =>
    ruta.fulfill({
      json: [
        { id: 11, nombre: 'Poste', geometria: 'punto' },
        { id: 5, nombre: 'Puesto Transformación Distribución', geometria: 'punto' },
      ],
    }));
  // Simbología del visor: el subtipo 6 de postes tiene su propio icono.
  await page.route(/\/mapa\/simbologia$/, (ruta) =>
    ruta.fulfill({
      json: {
        11: {
          campo: 'SUBTIPO',
          leyenda: [{ valor: '6', etiqueta: 'Poste Madera', simbolo: { tipo: 'imagen', src: 'data:image/png;base64,iVBORw0KGgo=', ancho: 6, alto: 6 } }],
          porDefecto: { tipo: 'punto', color: 'rgba(0,0,0,1)', radio: 4 },
          porValor: {
            '6': { tipo: 'imagen', src: 'data:image/png;base64,iVBORw0KGgo=', ancho: 6, alto: 6 },
          },
        },
      },
    }));
  await page.route(/\/mapa\/capas\/\d+\?/, (ruta) =>
    ruta.fulfill({
      json: {
        type: 'FeatureCollection',
        capa: 'Poste',
        limitado: false,
        features: [
          { type: 'Feature', properties: { id: 1, valor: '6' }, geometry: { type: 'Point', coordinates: [-90.31, -0.74] } },
        ],
      },
    }));
});

test('las capas de Geomática se pueden encender y apagar', async ({ page }) => {
  await page.goto('http://localhost:5173/');
  // Las capas se encienden y apagan desde la leyenda del mapa principal.
  await page.getByRole('button', { name: 'Leyenda' }).click();
  const leyenda = page.getByRole('region', { name: 'Leyenda del mapa' });

  const poste = leyenda.getByLabel('Poste', { exact: true });
  await expect(poste).toBeVisible();
  // Todas las capas vienen marcadas al abrir.
  await expect(poste).toBeChecked();
  await poste.uncheck();
  await expect(poste).not.toBeChecked();
});

// Al acercarse, el mapa muestra la imagen de Geomática con la simbología del visor.
test('al acercarse, las capas de Geomática se consultan en el servicio', async ({ page }) => {
  const consultas: string[] = [];
  page.on('request', (peticion) => {
    if (peticion.url().includes('FeatureServer/11/query')) consultas.push(peticion.url());
  });
  await page.goto('http://localhost:5173/');
  await expect(page.getByRole('application', { name: 'Mapa de Galápagos' })).toBeVisible();
  const mapa = page.getByRole('application', { name: 'Mapa de Galápagos' });
  const caja = (await mapa.boundingBox())!;
  for (let i = 0; i < 16; i++) {
    await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
    await page.mouse.wheel(0, -400);
    await page.waitForTimeout(700);
  }
  await expect.poll(() => consultas.length).toBeGreaterThan(0);
});

// En baja tensión no se muestran las acometidas ni las bajantes a luminarias (subtipos Acometida y Bajante).
test('las redes de baja tensión piden sin acometidas ni bajantes, y las de media tensión sin ese filtro', async ({ page }) => {
  await page.route(/\/mapa\/capas$/, (ruta) =>
    ruta.fulfill({
      json: [
        { id: 6, nombre: 'Tramo BT Aereo', geometria: 'linea' },
        { id: 8, nombre: 'Tramo MT Aereo', geometria: 'linea' },
      ],
    }));
  const consultas: Record<number, string[]> = { 6: [], 8: [] };
  page.on('request', (peticion) => {
    const capa = /FeatureServer\/(6|8)\/query/.exec(peticion.url());
    if (capa) consultas[Number(capa[1])].push(decodeURIComponent(peticion.url().replace(/\+/g, ' ')));
  });
  await page.goto('http://localhost:5173/');
  const mapa = page.getByRole('application', { name: 'Mapa de Galápagos' });
  await expect(mapa).toBeVisible();
  const caja = (await mapa.boundingBox())!;
  for (let i = 0; i < 16; i++) {
    await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
    await page.mouse.wheel(0, -400);
    await page.waitForTimeout(700);
  }
  await expect.poll(() => consultas[6].length).toBeGreaterThan(0);
  await expect.poll(() => consultas[8].length).toBeGreaterThan(0);
  expect(consultas[6].every((u) => u.includes('SUBTIPO IS NULL OR SUBTIPO NOT IN (4, 5, 6, 7, 8, 9)'))).toBe(true);
  expect(consultas[8].some((u) => u.includes('SUBTIPO'))).toBe(false);
});

// Los píxeles grises mínimos que deben verse en el mapa cuando se dibujan los tramos sin alimentador.
const UMBRAL_GRIS = 400;

// Los tramos de red sin alimentador (el servicio no les da color) se dibujan en gris, para que no queden calles sin red.
async function pixelesDeColor(page: Page, png: Buffer, color: [number, number, number], tolerancia: number) {
  return page.evaluate(
    async ({ base64, color, tolerancia }) => {
      const imagen = new Image();
      imagen.src = `data:image/png;base64,${base64}`;
      await imagen.decode();
      const lienzo = document.createElement('canvas');
      lienzo.width = imagen.width;
      lienzo.height = imagen.height;
      const contexto = lienzo.getContext('2d')!;
      contexto.drawImage(imagen, 0, 0);
      const datos = contexto.getImageData(0, 0, lienzo.width, lienzo.height).data;
      let total = 0;
      for (let i = 0; i < datos.length; i += 4) {
        if (Math.abs(datos[i] - color[0]) <= tolerancia && Math.abs(datos[i + 1] - color[1]) <= tolerancia && Math.abs(datos[i + 2] - color[2]) <= tolerancia) total++;
      }
      return total;
    },
    { base64: png.toString('base64'), color, tolerancia },
  );
}

test('los tramos de red sin alimentador se dibujan en gris', async ({ page }) => {
  await page.route(/\/mapa\/capas$/, (ruta) =>
    ruta.fulfill({ json: [{ id: 6, nombre: 'Tramo BT Aereo', geometria: 'linea' }] }));
  await page.goto('http://localhost:5173/');
  const mapa = page.getByRole('application', { name: 'Mapa de Galápagos' });
  await expect(mapa).toBeVisible();
  await expect(page.locator('[data-listo="true"]')).toBeAttached();
  // El poste 113152 está junto a calles cuya red principal no tiene alimentador asignado.
  await page.getByPlaceholder(/Buscar código serial/).fill('113152');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await page.waitForTimeout(12000);
  const imagen = await mapa.screenshot();
  const grises = await pixelesDeColor(page, imagen, [123, 135, 148], 6);
  expect(grises).toBeGreaterThan(UMBRAL_GRIS);
});
