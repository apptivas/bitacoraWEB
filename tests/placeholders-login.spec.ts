import { expect, test } from '@playwright/test';

// Los campos del ingreso muestran un texto de ayuda, igual en "Iniciar sesión" y en "Crear cuenta".
test('el correo y la contraseña tienen su texto de ayuda al iniciar sesión y al crear cuenta', async ({ page }) => {
  await page.route(/\/auth\/configuracion$/, (ruta) =>
    ruta.fulfill({ json: { dominioRestringido: true, dominio: '@elecgalapagos.com.ec', turnstileSiteKey: '' } }));
  await page.goto('http://localhost:5173/');

  for (const pestana of ['Iniciar sesión', 'Crear cuenta']) {
    await page.getByRole('tab', { name: pestana }).click();
    await expect(page.getByRole('tab', { name: pestana })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByLabel('Correo institucional')).toHaveAttribute('placeholder', 'MiCorreo@elecgalapagos.com.ec');
    await expect(page.getByLabel('Contraseña', { exact: true })).toHaveAttribute('placeholder', 'ingresar contraseña');
  }
});

test('con el modo de pruebas (cualquier dominio) los textos de ayuda son los mismos', async ({ page }) => {
  await page.route(/\/auth\/configuracion$/, (ruta) =>
    ruta.fulfill({ json: { dominioRestringido: false, dominio: '@elecgalapagos.com.ec', turnstileSiteKey: '' } }));
  await page.goto('http://localhost:5173/');

  for (const pestana of ['Iniciar sesión', 'Crear cuenta']) {
    await page.getByRole('tab', { name: pestana }).click();
    await expect(page.getByLabel('Correo electrónico')).toHaveAttribute('placeholder', 'MiCorreo@elecgalapagos.com.ec');
    await expect(page.getByLabel('Contraseña', { exact: true })).toHaveAttribute('placeholder', 'ingresar contraseña');
  }
});
