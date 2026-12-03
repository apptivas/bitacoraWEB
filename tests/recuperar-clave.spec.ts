import { expect, test, type Page } from '@playwright/test';

// "¿Olvidaste tu contraseña?" lleva a la recuperación en dos pasos: el código por correo y la contraseña nueva.
interface Llamadas {
  recuperar: { correo: string }[];
  restablecer: { correo: string; codigo: string; clave: string }[];
}

async function prepararLogin(page: Page): Promise<Llamadas> {
  const llamadas: Llamadas = { recuperar: [], restablecer: [] };
  await page.route(/\/auth\/configuracion$/, (ruta) =>
    ruta.fulfill({ json: { dominioRestringido: true, dominio: '@elecgalapagos.com.ec', turnstileSiteKey: '' } }));
  await page.route(/\/auth\/recuperar$/, (ruta) => {
    llamadas.recuperar.push(ruta.request().postDataJSON());
    return ruta.fulfill({
      status: 200,
      json: { mensaje: 'Si el correo está registrado, te enviamos un código de 6 dígitos. Vence en 15 minutos.' },
    });
  });
  await page.route(/\/auth\/restablecer$/, (ruta) => {
    const cuerpo = ruta.request().postDataJSON();
    llamadas.restablecer.push(cuerpo);
    if (cuerpo.codigo !== '123456') {
      return ruta.fulfill({ status: 400, json: { message: 'El código no es válido o ya venció. Pide uno nuevo.' } });
    }
    return ruta.fulfill({ status: 200, json: { mensaje: 'Tu contraseña fue actualizada. Ya puedes iniciar sesión.' } });
  });
  await page.goto('http://localhost:5173/');
  return llamadas;
}

test('recuperar la contraseña: pide el código, lo escribe y vuelve a iniciar sesión', async ({ page }) => {
  const llamadas = await prepararLogin(page);
  await page.getByLabel('Correo institucional').fill('tecnico@elecgalapagos.com.ec');
  await page.getByRole('button', { name: '¿Olvidaste tu contraseña?' }).click();

  // Paso 1: el correo ya escrito pasa a la recuperación.
  await expect(page.getByRole('heading', { name: 'Recuperar contraseña' })).toBeVisible();
  await expect(page.getByLabel('Correo de tu cuenta')).toHaveValue('tecnico@elecgalapagos.com.ec');
  await page.getByRole('button', { name: 'Enviar código' }).click();
  expect(llamadas.recuperar).toEqual([{ correo: 'tecnico@elecgalapagos.com.ec' }]);

  // Paso 2: código y contraseña nueva.
  await expect(page.getByText('te enviamos un código de 6 dígitos')).toBeVisible();
  const codigo = page.getByLabel('Código de 6 dígitos');
  await codigo.fill('12ab34');
  await expect(codigo).toHaveValue('1234'); // solo acepta números

  // Validaciones del formulario, sin llamar al servidor.
  await codigo.fill('1234');
  await page.getByLabel('Nueva contraseña', { exact: true }).fill('clave-nueva-2');
  await page.getByLabel('Repite la nueva contraseña').fill('clave-nueva-2');
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(page.getByRole('alert')).toHaveText('El código tiene 6 dígitos.');

  await codigo.fill('123456');
  await page.getByLabel('Nueva contraseña', { exact: true }).fill('corta');
  await page.getByLabel('Repite la nueva contraseña').fill('corta');
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(page.getByRole('alert')).toContainText('al menos 8 caracteres');

  await page.getByLabel('Nueva contraseña', { exact: true }).fill('clave-nueva-2');
  await page.getByLabel('Repite la nueva contraseña').fill('otra-clave-distinta');
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(page.getByRole('alert')).toHaveText('Las contraseñas no coinciden.');
  expect(llamadas.restablecer).toHaveLength(0);

  // Un código equivocado muestra el mensaje del servidor.
  await codigo.fill('999999');
  await page.getByLabel('Repite la nueva contraseña').fill('clave-nueva-2');
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(page.getByRole('alert')).toHaveText('El código no es válido o ya venció. Pide uno nuevo.');

  // El código correcto cambia la contraseña y vuelve al ingreso con el correo ya escrito.
  await codigo.fill('123456');
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(page.getByText('Tu contraseña fue actualizada. Ya puedes iniciar sesión.')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Iniciar sesión' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Correo institucional')).toHaveValue('tecnico@elecgalapagos.com.ec');
  await expect(page.getByLabel('Contraseña', { exact: true })).toHaveValue('');
  expect(llamadas.restablecer.at(-1)).toEqual({
    correo: 'tecnico@elecgalapagos.com.ec',
    codigo: '123456',
    clave: 'clave-nueva-2',
  });
});

test('se puede pedir otro código, usar otro correo o volver a iniciar sesión', async ({ page }) => {
  const llamadas = await prepararLogin(page);
  await page.getByRole('button', { name: '¿Olvidaste tu contraseña?' }).click();
  await page.getByLabel('Correo de tu cuenta').fill('a@elecgalapagos.com.ec');
  await page.getByRole('button', { name: 'Enviar código' }).click();
  await expect(page.getByLabel('Código de 6 dígitos')).toBeVisible();

  await page.getByRole('button', { name: 'Enviar otro código' }).click();
  await expect.poll(() => llamadas.recuperar.length).toBe(2);

  await page.getByRole('button', { name: 'Usar otro correo' }).click();
  await expect(page.getByLabel('Correo de tu cuenta')).toBeVisible();
  await page.getByLabel('Correo de tu cuenta').fill('b@elecgalapagos.com.ec');
  await page.getByRole('button', { name: 'Enviar código' }).click();
  expect(llamadas.recuperar.at(-1)).toEqual({ correo: 'b@elecgalapagos.com.ec' });

  await page.getByRole('button', { name: 'Volver a iniciar sesión' }).click();
  await expect(page.getByRole('tab', { name: 'Iniciar sesión' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ingresar' })).toBeVisible();
});

test('pedir el código sin escribir el correo muestra un aviso y no llama al servidor', async ({ page }) => {
  const llamadas = await prepararLogin(page);
  await page.getByRole('button', { name: '¿Olvidaste tu contraseña?' }).click();
  await page.getByRole('button', { name: 'Enviar código' }).click();
  await expect(page.getByRole('alert')).toHaveText('Escribe el correo de tu cuenta.');
  expect(llamadas.recuperar).toHaveLength(0);
});
