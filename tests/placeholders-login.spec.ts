import { expect, test, type Page } from '@playwright/test';

// Los campos del ingreso muestran un texto de ayuda, igual en "Iniciar sesión" y en "Crear cuenta".
// Al crear la cuenta, la contraseña se pide en el segundo paso, después de verificar el correo.
async function prepararLogin(page: Page, dominioRestringido: boolean) {
  // Widget de Cloudflare simulado: entrega un token enseguida.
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
  await page.route(/\/auth\/configuracion$/, (ruta) =>
    ruta.fulfill({ json: { dominioRestringido, dominio: '@elecgalapagos.com.ec', turnstileSiteKey: 'clave-prueba' } }));
  await page.route(/\/auth\/registro$/, (ruta) =>
    ruta.fulfill({ json: { mensaje: 'Te enviamos un código de 6 dígitos. Vence en 15 minutos.' } }));
  await page.goto('http://localhost:5173/');
}

for (const [descripcion, dominioRestringido, etiquetaCorreo] of [
  ['con la restricción de dominio', true, 'Correo institucional'],
  ['con el modo de pruebas (cualquier dominio)', false, 'Correo electrónico'],
] as const) {
  test(`el correo y la contraseña tienen su texto de ayuda al iniciar sesión y al crear cuenta, ${descripcion}`, async ({ page }) => {
    await prepararLogin(page, dominioRestringido);
    const textoCorreo = 'MiCorreo@elecgalapagos.com.ec';
    const textoClave = 'ingresar contraseña';

    // Iniciar sesión: correo y contraseña juntos.
    await page.getByRole('tab', { name: 'Iniciar sesión' }).click();
    await expect(page.getByLabel(etiquetaCorreo)).toHaveAttribute('placeholder', textoCorreo);
    await expect(page.getByLabel('Contraseña', { exact: true })).toHaveAttribute('placeholder', textoClave);

    // Crear cuenta, paso 1: solo el correo.
    await page.getByRole('tab', { name: 'Crear cuenta' }).click();
    await expect(page.getByLabel(etiquetaCorreo)).toHaveAttribute('placeholder', textoCorreo);
    await expect(page.getByLabel('Contraseña', { exact: true })).toHaveCount(0);

    // Crear cuenta, paso 2: el código y la contraseña.
    await page.getByLabel(etiquetaCorreo).fill('tecnico@elecgalapagos.com.ec');
    await page.getByRole('button', { name: 'Enviar código de verificación' }).click();
    await expect(page.getByLabel('Contraseña', { exact: true })).toHaveAttribute('placeholder', textoClave);
  });
}
