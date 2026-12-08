import { expect, test, type Page } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// Iniciar sesión pide la verificación de seguridad de Cloudflare Turnstile, igual que crear cuenta.
interface Widget {
  // Cuántas veces se dibujó y se reinició el widget, y con qué clave.
  dibujados: number;
  reinicios: number;
  claves: string[];
}

async function preparar(
  page: Page,
  opciones: { entregaToken?: boolean; claveDelSitio?: string; login?: { status: number; json: unknown } } = {},
) {
  const { entregaToken = true, claveDelSitio = 'clave-prueba', login } = opciones;
  const enviados: unknown[] = [];
  await page.addInitScript((entrega) => {
    const registro = { dibujados: 0, reinicios: 0, claves: [] as string[] };
    (window as unknown as { __widget: typeof registro }).__widget = registro;
    let n = 0;
    (window as unknown as { turnstile: unknown }).turnstile = {
      render: (_contenedor: unknown, o: { sitekey: string; callback: (token: string) => void }) => {
        registro.dibujados++;
        registro.claves.push(o.sitekey);
        n++;
        if (entrega) setTimeout(() => o.callback(`token-${n}`), 0);
        return `widget-${n}`;
      },
      // Al reiniciar, el widget queda esperando que la persona lo resuelva otra vez (no entrega token solo).
      reset: () => {
        registro.reinicios++;
      },
      remove: () => undefined,
    };
  }, entregaToken);
  await simularCatalogo(page);
  await page.route(/\/auth\/configuracion$/, (ruta) =>
    ruta.fulfill({ json: { dominioRestringido: true, dominio: '@elecgalapagos.com.ec', turnstileSiteKey: claveDelSitio } }));
  await page.route(/\/auth\/login$/, (ruta) => {
    enviados.push(ruta.request().postDataJSON());
    if (login) return ruta.fulfill({ status: login.status, json: login.json });
    return ruta.fulfill({ json: { token: 'token-simulado', usuario: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } } });
  });
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: {} }));
  await page.route(/\/mapa\/simbologia-personal$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.goto('http://localhost:5173/');
  await expect(page.getByRole('button', { name: 'Ingresar' })).toBeVisible();
  return enviados;
}

const widget = (page: Page) => page.evaluate(() => (window as unknown as { __widget: Widget }).__widget);

async function llenar(page: Page, clave = 'ClaveSegura1') {
  await page.getByLabel('Correo institucional').fill('tecnico@elecgalapagos.com.ec');
  await page.getByLabel('Contraseña', { exact: true }).fill(clave);
}

test('el formulario de iniciar sesión muestra la verificación con la clave del sitio', async ({ page }) => {
  await preparar(page);
  await expect.poll(async () => (await widget(page)).dibujados).toBe(1);
  expect((await widget(page)).claves).toEqual(['clave-prueba']);
});

test('al ingresar envía el token de la verificación junto con el correo y la contraseña', async ({ page }) => {
  const enviados = await preparar(page);
  await llenar(page);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
  expect(enviados).toEqual([{ correo: 'tecnico@elecgalapagos.com.ec', clave: 'ClaveSegura1', turnstileToken: 'token-1' }]);
});

test('sin completar la verificación no se envía nada', async ({ page }) => {
  const enviados = await preparar(page, { entregaToken: false });
  await llenar(page);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByRole('alert')).toHaveText('Completa la verificación de seguridad antes de continuar.');
  expect(enviados).toEqual([]);
});

test('si el servidor no tiene configurada la verificación, avisa y no envía', async ({ page }) => {
  const enviados = await preparar(page, { claveDelSitio: '' });
  await llenar(page);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByRole('alert')).toHaveText('La verificación de seguridad no está configurada en el servidor.');
  expect(enviados).toEqual([]);
});

test('tras un intento fallido reinicia la verificación, porque cada token sirve una sola vez', async ({ page }) => {
  const enviados = await preparar(page, { login: { status: 401, json: { message: 'Correo o contraseña incorrectos.' } } });
  await llenar(page, 'ClaveEquivocada1');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByRole('alert')).toHaveText('Correo o contraseña incorrectos.');
  expect((await widget(page)).reinicios).toBe(1);

  // Sin una verificación nueva no deja volver a intentar con el token ya usado.
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByRole('alert')).toHaveText('Completa la verificación de seguridad antes de continuar.');
  expect(enviados).toHaveLength(1);
});

test('al pasar a Crear cuenta y volver, cada formulario dibuja su propia verificación', async ({ page }) => {
  await preparar(page);
  await expect.poll(async () => (await widget(page)).dibujados).toBe(1);
  await page.getByRole('tab', { name: 'Crear cuenta' }).click();
  await expect.poll(async () => (await widget(page)).dibujados).toBe(2);
  await page.getByRole('tab', { name: 'Iniciar sesión' }).click();
  await expect.poll(async () => (await widget(page)).dibujados).toBe(3);
});
