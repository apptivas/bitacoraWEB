import { expect, test } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// El formulario de solicitud marca un polígono con clics en el mapa. Se simula la API del backend.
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

test('el formulario marca un área con clics en el mapa', async ({ page }) => {
  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'SOLICITUDES' }).click();
  await page.getByText('Solicitar elementos', { exact: true }).click();

  const mapa = page.getByRole('application', { name: 'Mapa de Galápagos' });
  await expect(mapa).toBeVisible();
  await expect(page.getByText('Haz clic en el mapa para marcar el área', { exact: false })).toBeVisible();

  const caja = await mapa.boundingBox();
  if (!caja) throw new Error('El mapa no tiene tamaño');
  await mapa.click({ position: { x: caja.width * 0.3, y: caja.height * 0.3 } });
  await mapa.click({ position: { x: caja.width * 0.6, y: caja.height * 0.3 } });
  await mapa.click({ position: { x: caja.width * 0.45, y: caja.height * 0.6 } });

  await expect(page.getByText('3 puntos marcados.')).toBeVisible();
  await page.getByRole('button', { name: 'Deshacer último punto' }).click();
  await expect(page.getByText('2 puntos marcados.')).toBeVisible();
  await page.getByRole('button', { name: 'Borrar área' }).click();
  await expect(page.getByText('Haz clic en el mapa para marcar el área', { exact: false })).toBeVisible();
});

test('las capas de Geomática se pueden encender y apagar', async ({ page }) => {
  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'SOLICITUDES' }).click();
  await page.getByText('Solicitar elementos', { exact: true }).click();

  const poste = page.getByLabel('Poste', { exact: true });
  await expect(poste).toBeVisible();
  // Todas las capas vienen marcadas al abrir.
  await expect(poste).toBeChecked();
  await poste.uncheck();
  await expect(poste).not.toBeChecked();
});

// Al acercarse, el mapa muestra la imagen de Geomática con la simbología del visor.
test('al acercarse se muestra la imagen del mapa de Geomática', async ({ page }) => {
  let pidioImagen = false;
  await page.route(/\/mapa\/imagen\?/, (ruta) => {
    pidioImagen = true;
    return ruta.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgo=', 'base64') });
  });
  await page.goto('http://localhost:5173/');
  await expect(page.getByRole('application', { name: 'Mapa de Galápagos' })).toBeVisible();
  // Se marca la capa y un tipo en la leyenda: sin tipos marcados no se pide la imagen.
  await page.getByRole('button', { name: 'Leyenda' }).click();
  const leyenda = page.getByRole('region', { name: 'Leyenda del mapa' });
  await leyenda.getByLabel('Poste', { exact: true }).check();
  await leyenda.getByLabel('Poste Madera').check();
  // Un clic a la vez: el mapa termina su animación de zoom entre clics.
  await page.locator('.leaflet-control-zoom-in').click();
  await page.waitForTimeout(800);
  await page.locator('.leaflet-control-zoom-in').click();
  await page.waitForTimeout(800);
  await expect(page.locator('img.leaflet-image-layer')).toHaveCount(1);
  expect(pidioImagen).toBe(true);
});
