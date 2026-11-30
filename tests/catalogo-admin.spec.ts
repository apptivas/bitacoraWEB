import { expect, test } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// El administrador ve la pantalla de catálogo dentro de ADMINISTRACIÓN, con sus formularios de alta.
test('el administrador gestiona el catálogo desde ADMINISTRACIÓN', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'bitacorasistema572@gmail.com', rol: 'admin' } }));
  await page.route(/\/catalogo\/administracion$/, (ruta) =>
    ruta.fulfill({ json: [{ clave: 'poste', etiqueta: 'Postes', prefijo: '', digitos: 6, inicio: 143533, activa: true, grupos: [] }] }));

  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'ADMINISTRACIÓN' }).click();
  await page.getByText('Catálogo de materiales', { exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Catálogo de materiales' })).toBeVisible();
  await expect(page.getByText('Postes', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Agregar categoría' })).toBeVisible();
});

// Un usuario común no ve la opción de catálogo en su menú.
test('un usuario común no ve la administración del catálogo', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));

  await page.goto('http://localhost:5173/');
  await expect(page.getByRole('button', { name: 'ADMINISTRACIÓN' })).toHaveCount(0);
});
