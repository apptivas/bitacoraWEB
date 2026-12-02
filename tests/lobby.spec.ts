import { expect, test } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// Al entrar, el mapa ocupa la pantalla y la barra de secciones está a la derecha.
test('la pantalla principal muestra el mapa y la barra lateral a la derecha', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: {} }));

  await page.goto('http://localhost:5173/');
  const mapa = page.getByRole('application', { name: 'Mapa de Galápagos' });
  await expect(mapa).toBeVisible();
  // La pantalla principal trae las herramientas para marcar el área de trabajo.
  const herramientas = page.getByRole('toolbar', { name: 'Marcar área de trabajo' });
  await expect(herramientas.getByRole('button', { name: 'Marcar', exact: true })).toBeVisible();
  await expect(herramientas.getByRole('button', { name: 'Borrar', exact: true })).toBeVisible();

  const caja = await mapa.boundingBox();
  const barra = await page.locator('.menu-lateral').boundingBox();
  if (!caja || !barra) throw new Error('No se ve el mapa o la barra');
  expect(barra.x).toBeGreaterThan(caja.x + caja.width / 2);
  await expect(page.getByRole('button', { name: 'Mapa Principal' })).toBeVisible();
});
