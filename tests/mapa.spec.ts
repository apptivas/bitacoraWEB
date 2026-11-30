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
  await page.route(/\/mapa\/capas\/\d+\?/, (ruta) =>
    ruta.fulfill({ json: { type: 'FeatureCollection', capa: 'Poste', limitado: false, features: [] } }));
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
