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
  await expect(poste).toBeChecked();
  await poste.uncheck();
  await expect(poste).not.toBeChecked();
});

// Cada elemento se dibuja con el icono del visor según su subtipo.
test('un poste de subtipo 6 se dibuja con su icono del visor de Geomática', async ({ page }) => {
  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'SOLICITUDES' }).click();
  await page.getByText('Solicitar elementos', { exact: true }).click();

  // Los elementos se cargan desde el zoom 13: se acerca el mapa con su botón de zoom.
  await expect(page.locator('.leaflet-control-zoom-in')).toBeVisible();
  // Un clic a la vez: el mapa termina su animación de zoom entre clics.
  await page.locator('.leaflet-control-zoom-in').click();
  await page.waitForTimeout(800);
  await page.locator('.leaflet-control-zoom-in').click();
  await page.waitForTimeout(800);

  const icono = page.locator('img.leaflet-marker-icon[src^="data:image/png"]');
  await expect(icono).toHaveCount(1);
});

// Un polígono con muchos puntos: clics seguidos no deben perder ninguno.
test('se pueden marcar muchos puntos sin perder ninguno', async ({ page }) => {
  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'SOLICITUDES' }).click();
  await page.getByText('Solicitar elementos', { exact: true }).click();

  const mapa = page.getByRole('application', { name: 'Mapa de Galápagos' });
  const caja = await mapa.boundingBox();
  if (!caja) throw new Error('El mapa no tiene tamaño');
  const posiciones = [
    [0.2, 0.2], [0.8, 0.2], [0.85, 0.5], [0.8, 0.8], [0.5, 0.9], [0.2, 0.8], [0.15, 0.5], [0.45, 0.45],
  ];
  for (const [x, y] of posiciones) {
    await mapa.click({ position: { x: caja.width * x, y: caja.height * y } });
  }
  await expect(page.getByText('8 puntos marcados.')).toBeVisible();
});

// Un vértice se arrastra para ajustarlo: se mueve sin crear un punto nuevo.
test('un vértice marcado se arrastra para ajustarlo', async ({ page }) => {
  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'SOLICITUDES' }).click();
  await page.getByText('Solicitar elementos', { exact: true }).click();

  const mapa = page.getByRole('application', { name: 'Mapa de Galápagos' });
  const caja = await mapa.boundingBox();
  if (!caja) throw new Error('El mapa no tiene tamaño');
  for (const [x, y] of [[0.3, 0.3], [0.6, 0.3], [0.45, 0.6]]) {
    await mapa.click({ position: { x: caja.width * x, y: caja.height * y } });
  }
  await expect(page.getByText('3 puntos marcados.')).toBeVisible();

  const vertice = page.locator('.vertice-mapa').first();
  const antes = await vertice.boundingBox();
  if (!antes) throw new Error('No se ve el vértice');
  await page.mouse.move(antes.x + antes.width / 2, antes.y + antes.height / 2);
  await page.mouse.down();
  await page.mouse.move(antes.x + antes.width / 2 + 40, antes.y + antes.height / 2 + 30, { steps: 8 });
  await page.mouse.up();

  const despues = await vertice.boundingBox();
  if (!despues) throw new Error('El vértice desapareció');
  expect(Math.abs(despues.x - antes.x)).toBeGreaterThan(20);
  await expect(page.getByText('3 puntos marcados.')).toBeVisible();
});

// La leyenda muestra las capas encendidas con sus tipos y símbolos.
test('la leyenda muestra las capas encendidas con su significado', async ({ page }) => {
  // La leyenda está en el mapa principal, que es la pantalla de entrada.
  await page.goto('http://localhost:5173/');

  await page.getByRole('button', { name: 'Leyenda' }).click();
  const leyenda = page.getByRole('region', { name: 'Leyenda del mapa' });
  await expect(leyenda).toBeVisible();
  await expect(leyenda.getByRole('heading', { name: 'Poste' })).toBeVisible();
  await expect(leyenda).toContainText('Poste Madera');
});
