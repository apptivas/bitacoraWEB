import { expect, test, type Page } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// Al iniciar sesión aparece una ventana modal centrada con el aviso de elegir el área de trabajo.
// Se cierra con su botón, con Escape o sola a los 5 segundos. Al recargar con la sesión guardada no vuelve a salir.
const TEXTO = 'Seleccione el área donde van a ir destinados los elementos.';

async function simularServidor(page: Page) {
  // Widget de Cloudflare simulado (iniciar sesión pide la verificación): entrega un token enseguida.
  await page.addInitScript(() => {
    (window as unknown as { turnstile: unknown }).turnstile = {
      render: (_contenedor: unknown, opciones: { callback: (token: string) => void }) => {
        setTimeout(() => opciones.callback('token-prueba'), 0);
        return 'widget-prueba';
      },
      reset: () => undefined,
      remove: () => undefined,
    };
  });
  await simularCatalogo(page);
  await page.route(/\/auth\/configuracion$/, (ruta) =>
    ruta.fulfill({ json: { dominioRestringido: false, dominio: '@elecgalapagos.com.ec', turnstileSiteKey: 'clave-prueba' } }));
  await page.route(/\/auth\/login$/, (ruta) =>
    ruta.fulfill({ json: { token: 'token-simulado', usuario: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } } }));
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: {} }));
}

async function iniciarSesion(page: Page) {
  await simularServidor(page);
  await page.goto('http://localhost:5173/');
  await page.getByRole('tab', { name: 'Iniciar sesión' }).click();
  await page.getByLabel('Correo electrónico').fill('tecnico@elecgalapagos.com.ec');
  await page.getByLabel('Contraseña', { exact: true }).fill('ClaveSegura1');
  await page.getByRole('button', { name: 'Ingresar' }).click();
}

test('al iniciar sesión aparece el aviso centrado y se cierra con su botón', async ({ page }) => {
  await iniciarSesion(page);
  const aviso = page.getByRole('dialog');
  await expect(aviso).toBeVisible();
  await expect(aviso).toContainText(TEXTO);

  // Centrado en los dos ejes de la ventana.
  const caja = await aviso.boundingBox();
  const ventana = page.viewportSize();
  if (!caja || !ventana) throw new Error('No se ve el aviso');
  expect(Math.abs(caja.x + caja.width / 2 - ventana.width / 2)).toBeLessThan(2);
  expect(Math.abs(caja.y + caja.height / 2 - ventana.height / 2)).toBeLessThan(2);

  await aviso.getByRole('button', { name: 'Cerrar aviso' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('application', { name: 'Mapa de Galápagos' })).toBeVisible();
});

test('el aviso se cierra solo a los 5 segundos', async ({ page }) => {
  await iniciarSesion(page);
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.waitForTimeout(4000);
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 3000 });
});

test('Escape cierra el aviso', async ({ page }) => {
  await iniciarSesion(page);
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('al recargar con la sesión guardada no vuelve a salir el aviso', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularServidor(page);
  await page.goto('http://localhost:5173/');
  await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
