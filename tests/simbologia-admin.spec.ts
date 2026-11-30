import { expect, test } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

const simbologia = {
  11: {
    campo: 'SUBTIPO',
    escalaMinima: 2500,
    leyenda: [{ valor: '6', etiqueta: 'Poste Madera', simbolo: { tipo: 'punto', color: 'rgba(0,0,0,1)', radio: 4 } }],
    porDefecto: { tipo: 'punto', color: 'rgba(0,0,0,1)', radio: 4 },
    porValor: {},
  },
};

async function preparar(page: import('@playwright/test').Page, rol: 'admin' | 'usuario') {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'correo@elecgalapagos.com.ec', rol } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [{ id: 11, nombre: 'Poste', geometria: 'punto' }] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: simbologia }));
  await page.route(/\/mapa\/simbologia-personal$/, (ruta) => ruta.fulfill({ json: [] }));
}

test('el administrador cambia la simbología de cada tipo desde Administración', async ({ page }) => {
  await preparar(page, 'admin');
  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'ADMINISTRACIÓN' }).click();
  await page.getByText('Cambiar simbología', { exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Cambiar simbología' })).toBeVisible();
  await expect(page.getByText('Poste Madera', { exact: false })).toBeVisible();
  await expect(page.getByText('Cambiar icono').first()).toBeVisible();
});

test('un usuario común no ve la opción de cambiar simbología', async ({ page }) => {
  await preparar(page, 'usuario');
  await page.goto('http://localhost:5173/');
  await expect(page.getByRole('button', { name: 'ADMINISTRACIÓN' })).toHaveCount(0);
});
