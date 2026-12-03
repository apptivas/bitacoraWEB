import { expect, test, type Page } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// La opción Contacto del menú lateral muestra cómo comunicarse con el administrador.
async function entrar(page: Page, rol: 'usuario' | 'admin') {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: {} }));
  await page.route(/\/mapa\/simbologia-personal$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.goto('http://localhost:5173/');
  await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeVisible();
}

for (const rol of ['usuario', 'admin'] as const) {
  test(`Contacto muestra los datos del administrador (${rol})`, async ({ page }) => {
    await entrar(page, rol);
    await page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: 'Contacto' }).click();

    await expect(page.getByRole('heading', { name: 'Contactar al administrador' })).toBeVisible();
    const tarjeta = page.getByRole('article', { name: 'Datos del administrador' });
    await expect(tarjeta.getByText('Ing. Xavier Flores')).toBeVisible();
    await expect(tarjeta.getByText('Jefe de Geomática')).toBeVisible();

    // El correo y el teléfono son enlaces que abren el correo y la llamada.
    await expect(tarjeta.getByRole('link', { name: 'xavier.flores@elecgalapagos.com.ec' }))
      .toHaveAttribute('href', 'mailto:xavier.flores@elecgalapagos.com.ec');
    await expect(tarjeta.getByRole('link', { name: '+593 99 882 1783' })).toHaveAttribute('href', 'tel:+593998821783');
  });
}

test('desde Contacto se vuelve al mapa principal', async ({ page }) => {
  await entrar(page, 'usuario');
  const menu = page.getByRole('navigation', { name: 'Secciones' });
  await menu.getByRole('button', { name: 'Contacto' }).click();
  await expect(page.getByRole('heading', { name: 'Contactar al administrador' })).toBeVisible();
  await menu.getByRole('button', { name: 'Mapa Principal' }).click();
  await expect(page.getByRole('application', { name: 'Mapa de Galápagos' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Contactar al administrador' })).toHaveCount(0);
});
