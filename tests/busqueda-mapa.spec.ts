import { expect, test } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// Buscador de códigos seriales del mapa principal. Se simulan las respuestas del servicio de Geomática
// que traen la cláusula UPPER(...) de la búsqueda; las consultas normales de las capas pasan al servicio real.
type Elemento = { codigo: string; x: number; y: number };

async function prepararMapa(page: import('@playwright/test').Page, porCapa: { 11: Elemento[]; 5: Elemento[] }) {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: {} }));
  await page.route(/\/mapa\/simbologia-personal$/, (ruta) => ruta.fulfill({ json: [] }));
  for (const capa of [11, 5] as const) {
    const campo = capa === 11 ? 'CODIGOELEMENTO' : 'TRAFO';
    await page.route(
      (url) => url.href.includes(`FeatureServer/${capa}/query`) && decodeURIComponent(url.href).includes('UPPER('),
      (ruta) =>
        ruta.fulfill({
          json: {
            features: porCapa[capa].map((e) => ({ attributes: { [campo]: e.codigo }, geometry: { x: e.x, y: e.y } })),
          },
        }),
    );
  }
  await page.goto('http://localhost:5173/');
  await expect(page.locator('[data-listo="true"]')).toBeAttached();
}

test('al buscar un código serial el mapa se acerca a ese elemento', async ({ page }) => {
  await prepararMapa(page, { 11: [{ codigo: '114461', x: -90.3135, y: -0.7415 }], 5: [] });
  await expect(page.locator('.indicador-zoom')).not.toContainText('Zoom 19');

  await page.getByRole('searchbox', { name: 'Buscar poste o transformador' }).fill('114461');
  await page.getByRole('button', { name: 'Buscar' }).click();

  await expect(page.getByRole('status').filter({ hasText: 'Poste 114461' })).toBeVisible();
  await expect(page.locator('.indicador-zoom')).toContainText('Zoom 19', { timeout: 15000 });
});

test('si el código no existe, avisa y no mueve el mapa', async ({ page }) => {
  await prepararMapa(page, { 11: [], 5: [] });
  await page.getByRole('searchbox', { name: 'Buscar poste o transformador' }).fill('NOEXISTE1');
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(page.getByText('No se encontró ningún elemento con ese código.')).toBeVisible();
  await expect(page.locator('.indicador-zoom')).not.toContainText('Zoom 19');
});

test('con varias coincidencias se elige una de la lista', async ({ page }) => {
  await prepararMapa(page, {
    11: [{ codigo: 'OID84863', x: -89.6118, y: -0.9014 }],
    5: [{ codigo: 'OID84864', x: -89.6119, y: -0.9015 }],
  });
  await page.getByRole('searchbox', { name: 'Buscar poste o transformador' }).fill('OID848');
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(page.getByText('2 coincidencias: elige una.')).toBeVisible();

  await page.getByRole('button', { name: /OID84864/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Transformador OID84864' })).toBeVisible();
  await expect(page.locator('.indicador-zoom')).toContainText('Zoom 19', { timeout: 15000 });
});

test('al tocar otra parte del mapa el elemento buscado se desmarca', async ({ page }) => {
  await prepararMapa(page, { 11: [{ codigo: '114461', x: -90.3135, y: -0.7415 }], 5: [] });
  await page.getByRole('searchbox', { name: 'Buscar poste o transformador' }).fill('114461');
  await page.getByRole('button', { name: 'Buscar' }).click();
  const aviso = page.getByRole('status').filter({ hasText: 'Poste 114461' });
  await expect(aviso).toBeVisible();
  await expect(page.locator('.indicador-zoom')).toContainText('Zoom 19', { timeout: 15000 });
  await page.waitForTimeout(1500);

  // Un clic lejos de la marca (que queda en el centro del mapa) la quita.
  const mapa = page.getByRole('application', { name: 'Mapa de Galápagos' });
  const caja = (await mapa.boundingBox())!;
  await mapa.click({ position: { x: caja.width * 0.15, y: caja.height * 0.75 } });
  await expect(aviso).toBeHidden();
});
