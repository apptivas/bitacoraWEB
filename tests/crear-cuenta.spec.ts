import { expect, test, type Page } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// Crear una cuenta tiene dos pasos: el correo recibe un código de verificación y con él se elige la contraseña, lo que
// habilita la cuenta y abre la sesión.
interface Llamadas {
  solicitar: { correo: string; turnstileToken: string }[];
  confirmar: { correo: string; codigo: string; clave: string }[];
}

async function prepararCreacion(page: Page, respuestaSolicitud?: { status: number; mensaje: string }): Promise<Llamadas> {
  const llamadas: Llamadas = { solicitar: [], confirmar: [] };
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
  await simularCatalogo(page);
  await page.route(/\/auth\/configuracion$/, (ruta) =>
    ruta.fulfill({ json: { dominioRestringido: true, dominio: '@elecgalapagos.com.ec', turnstileSiteKey: 'clave-prueba' } }));
  await page.route(/\/auth\/registro$/, (ruta) => {
    llamadas.solicitar.push(ruta.request().postDataJSON());
    if (respuestaSolicitud && respuestaSolicitud.status !== 200) {
      return ruta.fulfill({ status: respuestaSolicitud.status, json: { message: respuestaSolicitud.mensaje } });
    }
    return ruta.fulfill({
      status: 200,
      json: { mensaje: 'Te enviamos un código de 6 dígitos a tecnico@elecgalapagos.com.ec. Vence en 15 minutos.' },
    });
  });
  await page.route(/\/auth\/registro\/confirmar$/, (ruta) => {
    const cuerpo = ruta.request().postDataJSON();
    llamadas.confirmar.push(cuerpo);
    if (cuerpo.codigo !== '123456') {
      return ruta.fulfill({ status: 400, json: { message: 'El código no es válido o ya venció. Pide uno nuevo.' } });
    }
    return ruta.fulfill({
      status: 201,
      json: { token: 'token-simulado', usuario: { correo: cuerpo.correo, rol: 'usuario' } },
    });
  });
  // Pantalla de inicio, a la que se entra al habilitar la cuenta.
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: {} }));
  await page.route(/\/mapa\/simbologia-personal$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.goto('http://localhost:5173/');
  await page.getByRole('tab', { name: 'Crear cuenta' }).click();
  return llamadas;
}

test('crear cuenta: se pide el correo, llega el código y con él se elige la contraseña y se entra', async ({ page }) => {
  const llamadas = await prepararCreacion(page);

  // Paso 1: solo el correo. La contraseña todavía no se pide.
  await expect(page.getByLabel('Contraseña', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Te enviaremos un código a tu correo para confirmar que es tuyo.')).toBeVisible();
  await page.getByLabel('Correo institucional').fill('tecnico@elecgalapagos.com.ec');
  await page.getByRole('button', { name: 'Enviar código de verificación' }).click();
  await expect.poll(() => llamadas.solicitar.length).toBe(1);
  expect(llamadas.solicitar[0]).toEqual({ correo: 'tecnico@elecgalapagos.com.ec', turnstileToken: 'token-prueba' });

  // Paso 2: el código y la contraseña.
  await expect(page.getByText('Te enviamos un código de 6 dígitos a tecnico@elecgalapagos.com.ec')).toBeVisible();
  await expect(page.getByText('Revisa el correo')).toBeVisible();
  const codigo = page.getByLabel('Código de verificación');
  await codigo.fill('12ab34');
  await expect(codigo).toHaveValue('1234'); // solo acepta números

  // Validaciones del formulario, sin llamar al servidor.
  await page.getByLabel('Contraseña', { exact: true }).fill('ClaveSegura1');
  await page.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('El código tiene 6 dígitos.');
  await codigo.fill('123456');
  await page.getByLabel('Contraseña', { exact: true }).fill('corta');
  await page.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('La contraseña debe tener de 8 a 16 caracteres, solo letras y números.');
  // Con símbolos tampoco se acepta.
  await page.getByLabel('Contraseña', { exact: true }).fill('clave-segura-1');
  await page.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('solo letras y números');
  // Al crear la cuenta la contraseña no pasa de 16 caracteres (al iniciar sesión no se limita).
  const clave = page.getByLabel('Contraseña', { exact: true });
  await expect(clave).toHaveAttribute('maxlength', '16');
  await expect(page.getByText('De 8 a 16 caracteres, solo letras y números (puedes usar mayúsculas).')).toBeVisible();
  expect(llamadas.confirmar).toHaveLength(0);

  // Un código equivocado muestra el mensaje del servidor y no deja entrar.
  await codigo.fill('999999');
  await page.getByLabel('Contraseña', { exact: true }).fill('ClaveSegura1');
  await page.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('El código no es válido o ya venció. Pide uno nuevo.');
  await expect(page.getByRole('navigation', { name: 'Secciones' })).toHaveCount(0);

  // El código correcto habilita la cuenta y abre la sesión.
  await codigo.fill('123456');
  await page.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeVisible();
  expect(llamadas.confirmar.at(-1)).toEqual({
    correo: 'tecnico@elecgalapagos.com.ec',
    codigo: '123456',
    clave: 'ClaveSegura1',
  });
});

test('con otro dominio no se pide el código y no se llama al servidor', async ({ page }) => {
  const llamadas = await prepararCreacion(page);
  await page.getByLabel('Correo institucional').fill('alguien@gmail.com');
  await page.getByRole('button', { name: 'Enviar código de verificación' }).click();
  await expect(page.getByRole('alert')).toHaveText('El correo debe terminar en @elecgalapagos.com.ec.');
  expect(llamadas.solicitar).toHaveLength(0);
});

test('si la cuenta ya existe o falla el envío, el aviso del servidor se muestra y se queda en el primer paso', async ({ page }) => {
  const llamadas = await prepararCreacion(page, { status: 409, mensaje: 'Ya existe una cuenta con ese correo.' });
  await page.getByLabel('Correo institucional').fill('tecnico@elecgalapagos.com.ec');
  await page.getByRole('button', { name: 'Enviar código de verificación' }).click();
  await expect(page.getByRole('alert')).toHaveText('Ya existe una cuenta con ese correo.');
  await expect(page.getByLabel('Código de verificación')).toHaveCount(0);
  expect(llamadas.solicitar).toHaveLength(1);
});

test('se puede pedir otro código o cambiar el correo volviendo al primer paso', async ({ page }) => {
  const llamadas = await prepararCreacion(page);
  await page.getByLabel('Correo institucional').fill('tecnico@elecgalapagos.com.ec');
  await page.getByRole('button', { name: 'Enviar código de verificación' }).click();
  await expect(page.getByLabel('Código de verificación')).toBeVisible();

  await page.getByRole('button', { name: 'Pedir otro código o cambiar el correo' }).click();
  // Vuelve al correo, que sigue escrito, y se pide otro código con una verificación de seguridad nueva.
  await expect(page.getByLabel('Correo institucional')).toHaveValue('tecnico@elecgalapagos.com.ec');
  await page.getByRole('button', { name: 'Enviar código de verificación' }).click();
  await expect.poll(() => llamadas.solicitar.length).toBe(2);
});

test('cambiar de pestaña reinicia la creación de cuenta', async ({ page }) => {
  await prepararCreacion(page);
  await page.getByLabel('Correo institucional').fill('tecnico@elecgalapagos.com.ec');
  await page.getByRole('button', { name: 'Enviar código de verificación' }).click();
  await expect(page.getByLabel('Código de verificación')).toBeVisible();

  await page.getByRole('tab', { name: 'Iniciar sesión' }).click();
  await page.getByRole('tab', { name: 'Crear cuenta' }).click();
  await expect(page.getByLabel('Código de verificación')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Enviar código de verificación' })).toBeVisible();
});
