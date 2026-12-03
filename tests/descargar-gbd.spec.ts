import { expect, test, type Page } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// Botón "Descargar GBD" de la barra lateral: pide que se envíe al correo de la cuenta el enlace de descarga.
async function entrar(page: Page, respuesta: { status: number; json: unknown; demora?: number }) {
  const pedidos: string[] = [];
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/gbd\/enlace$/, async (ruta) => {
    pedidos.push(`${ruta.request().method()} ${ruta.request().headers()['authorization'] ?? ''}`);
    if (respuesta.demora) await new Promise((resolver) => setTimeout(resolver, respuesta.demora));
    await ruta.fulfill({ status: respuesta.status, json: respuesta.json });
  });
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: {} }));
  await page.route(/\/mapa\/simbologia-personal$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.goto('http://localhost:5173/');
  await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeVisible();
  return pedidos;
}

const menu = (page: Page) => page.getByRole('navigation', { name: 'Secciones' });

test('la barra lateral tiene el botón Descargar GBD, al final, con el mismo aspecto que Contacto', async ({ page }) => {
  await entrar(page, { status: 200, json: { mensaje: 'x' } });
  const contacto = menu(page).getByRole('button', { name: 'Contacto' });
  const gbd = menu(page).getByRole('button', { name: 'Descargar GBD' });
  await expect(gbd).toBeVisible();
  await expect(gbd).toBeEnabled();
  // Va debajo de Contacto.
  const cajaContacto = (await contacto.boundingBox())!;
  const cajaGbd = (await gbd.boundingBox())!;
  expect(cajaGbd.y).toBeGreaterThan(cajaContacto.y);
  // Ningún enlace se muestra en la pantalla: llega por correo.
  await expect(page.locator('a[href*="drive.google.com"]')).toHaveCount(0);
});

test('al pulsarlo pide el enlace con la sesión y avisa que lo envió al correo', async ({ page }) => {
  const pedidos = await entrar(page, {
    status: 200,
    json: { mensaje: 'Te enviamos el enlace de la GBD a tecnico@elecgalapagos.com.ec.' },
    demora: 600,
  });
  await menu(page).getByRole('button', { name: 'Descargar GBD' }).click();

  // Mientras se envía, el botón cambia y no se puede pulsar otra vez.
  const enviando = menu(page).getByRole('button', { name: 'Enviando…' });
  await expect(enviando).toBeVisible();
  await expect(enviando).toBeDisabled();

  await expect(page.getByRole('status').filter({ hasText: 'Te enviamos el enlace de la GBD a tecnico@elecgalapagos.com.ec.' })).toBeVisible();
  await expect(menu(page).getByRole('button', { name: 'Descargar GBD' })).toBeEnabled();
  // Un solo pedido, por POST y con el token de la sesión.
  expect(pedidos).toEqual(['POST Bearer token-simulado']);
});

test('si se pide demasiado pronto, muestra el aviso del servidor', async ({ page }) => {
  await entrar(page, {
    status: 429,
    json: { message: 'Ya te enviamos el enlace hace un momento. Revisa tu correo (también la carpeta de spam) y vuelve a intentarlo en un minuto.' },
  });
  await menu(page).getByRole('button', { name: 'Descargar GBD' }).click();
  await expect(page.getByRole('alert')).toContainText('Ya te enviamos el enlace hace un momento');
  await expect(menu(page).getByRole('button', { name: 'Descargar GBD' })).toBeEnabled();
});

test('si el correo no se pudo enviar, muestra el error', async ({ page }) => {
  await entrar(page, { status: 503, json: { message: 'No pudimos enviar el correo. Inténtalo de nuevo en unos minutos.' } });
  await menu(page).getByRole('button', { name: 'Descargar GBD' }).click();
  await expect(page.getByRole('alert')).toHaveText('No pudimos enviar el correo. Inténtalo de nuevo en unos minutos.');
});

test('el botón sigue en la barra lateral al cambiar de pantalla', async ({ page }) => {
  await entrar(page, { status: 200, json: { mensaje: 'Te enviamos el enlace de la GBD a tecnico@elecgalapagos.com.ec.' } });
  await menu(page).getByRole('button', { name: 'Descargar GBD' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Te enviamos el enlace' })).toBeVisible();

  // En otra pantalla, la barra lateral conserva el botón.
  await menu(page).getByRole('button', { name: 'Contacto' }).click();
  await expect(menu(page).getByRole('button', { name: 'Descargar GBD' })).toBeVisible();
});
