import { expect, test } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// Altura y Material son obligatorios al solicitar un poste. Se simula la API para no tocar la base real.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => {
    if (ruta.request().method() === 'GET') return ruta.fulfill({ json: [] });
    return ruta.fulfill({ status: 201, json: {} });
  });
});

test('el poste exige altura y material, sin opción "Sin especificar"', async ({ page }) => {
  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'SOLICITUDES' }).click();
  await page.getByText('Solicitar elementos', { exact: true }).click();

  const altura = page.getByLabel('Altura');
  const material = page.getByLabel('Material');
  await expect(altura).toHaveAttribute('required', '');
  await expect(material).toHaveAttribute('required', '');
  await expect(altura.locator('option', { hasText: 'Sin especificar' })).toHaveCount(0);
  await expect(altura.locator('option', { hasText: '12 m' })).toHaveCount(1);
  await expect(material.locator('option', { hasText: 'Madera' })).toHaveCount(1);
});

test('la fase del transformador también es obligatoria', async ({ page }) => {
  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'SOLICITUDES' }).click();
  await page.getByText('Solicitar elementos', { exact: true }).click();

  await page.getByLabel('Categoría').selectOption('transformador');
  await expect(page.getByLabel('Fases')).toHaveAttribute('required', '');
});
