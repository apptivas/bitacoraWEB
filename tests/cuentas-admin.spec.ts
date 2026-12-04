import { expect, test, type Page } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// ADMINISTRACIÓN → Administradores y cuentas: restablecer la contraseña de un usuario y deshabilitar o habilitar una cuenta.
type Estado = 'activa' | 'deshabilitada' | 'pendiente';
interface Cuenta {
  correo: string;
  rol: 'admin' | 'usuario';
  creadoEn: string;
  estado: Estado;
  esPrincipal: boolean;
  puedeCambiarRol: boolean;
  puedeDeshabilitar: boolean;
  puedeRestablecerClave: boolean;
}

const cuenta = (correo: string, extra: Partial<Cuenta> = {}): Cuenta => ({
  correo,
  rol: 'usuario',
  creadoEn: '2026-11-27T16:00:00Z',
  estado: 'activa',
  esPrincipal: false,
  puedeCambiarRol: true,
  puedeDeshabilitar: true,
  puedeRestablecerClave: extra.estado === undefined || extra.estado === 'activa',
  ...extra,
});

interface Servidor {
  restablecidas: string[];
  habilitadas: { correo: string; habilitada: boolean }[];
}

async function entrar(
  page: Page,
  cuentas: Cuenta[],
  opciones: { restablecer?: { status: number; json: unknown }; habilitar?: { status: number; json: unknown } } = {},
): Promise<Servidor> {
  const servidor: Servidor = { restablecidas: [], habilitadas: [] };
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'bitacorasistema572@gmail.com', rol: 'admin' } }));
  await page.route(/\/admin\/usuarios$/, (ruta) => ruta.fulfill({ json: cuentas }));
  await page.route(/\/admin\/usuarios\/[^/]+\/restablecer-clave$/, (ruta) => {
    const correo = decodeURIComponent(new URL(ruta.request().url()).pathname.split('/')[3]);
    servidor.restablecidas.push(correo);
    const respuesta = opciones.restablecer ?? { status: 201, json: { correo, claveTemporal: 'Kd7mRq3Xwp', correoEnviado: true } };
    return ruta.fulfill({ status: respuesta.status, json: respuesta.json });
  });
  await page.route(/\/admin\/usuarios\/[^/]+\/habilitada$/, (ruta) => {
    const correo = decodeURIComponent(new URL(ruta.request().url()).pathname.split('/')[3]);
    const cuerpo = ruta.request().postDataJSON();
    servidor.habilitadas.push({ correo, habilitada: cuerpo.habilitada });
    const respuesta = opciones.habilitar ?? { status: 200, json: { correo, habilitada: cuerpo.habilitada } };
    return ruta.fulfill({ status: respuesta.status, json: respuesta.json });
  });
  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'ADMINISTRACIÓN' }).click();
  await page.getByText('Administradores y cuentas', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Administradores y cuentas' })).toBeVisible();
  return servidor;
}

const fila = (page: Page, correo: string) => page.getByRole('row').filter({ hasText: correo });

test('la lista muestra el estado de cada cuenta: activa, deshabilitada y pendiente', async ({ page }) => {
  await entrar(page, [
    cuenta('bitacorasistema572@gmail.com', { rol: 'admin', esPrincipal: true, puedeCambiarRol: false, puedeDeshabilitar: false, puedeRestablecerClave: false }),
    cuenta('ana@elecgalapagos.com.ec'),
    cuenta('beto@elecgalapagos.com.ec', { estado: 'deshabilitada' }),
    cuenta('carla@elecgalapagos.com.ec', { estado: 'pendiente' }),
  ]);
  await expect(fila(page, 'ana@elecgalapagos.com.ec').getByText('Activa', { exact: true })).toBeVisible();
  await expect(fila(page, 'beto@elecgalapagos.com.ec').getByText('Deshabilitada', { exact: true })).toBeVisible();
  await expect(fila(page, 'carla@elecgalapagos.com.ec').getByText('Pendiente de activación', { exact: true })).toBeVisible();

  // Una activa ofrece deshabilitar; una deshabilitada, habilitar.
  await expect(fila(page, 'ana@elecgalapagos.com.ec').getByRole('button', { name: 'Deshabilitar cuenta' })).toBeVisible();
  await expect(fila(page, 'beto@elecgalapagos.com.ec').getByRole('button', { name: 'Habilitar cuenta' })).toBeVisible();
  // La principal no se puede cambiar ni deshabilitar.
  await expect(fila(page, 'bitacorasistema572@gmail.com').getByText('No se puede cambiar')).toBeVisible();
  await expect(fila(page, 'bitacorasistema572@gmail.com').getByRole('button')).toHaveCount(0);
});

test('el botón de deshabilitar solo sale donde el servidor lo permite', async ({ page }) => {
  await entrar(page, [
    cuenta('bitacorasistema572@gmail.com', { rol: 'admin', esPrincipal: true, puedeCambiarRol: false, puedeDeshabilitar: false, puedeRestablecerClave: false }),
    // Otro administrador visto por un administrador común: no puede tocarlo.
    cuenta('otro.admin@elecgalapagos.com.ec', { rol: 'admin', puedeCambiarRol: false, puedeDeshabilitar: false, puedeRestablecerClave: false }),
    cuenta('ana@elecgalapagos.com.ec', { puedeCambiarRol: false }),
  ]);
  await expect(fila(page, 'otro.admin@elecgalapagos.com.ec').getByRole('button')).toHaveCount(0);
  await expect(fila(page, 'otro.admin@elecgalapagos.com.ec').getByText('Solo el administrador principal')).toBeVisible();
  await expect(fila(page, 'ana@elecgalapagos.com.ec').getByRole('button', { name: 'Deshabilitar cuenta' })).toBeVisible();
  await expect(fila(page, 'ana@elecgalapagos.com.ec').getByRole('button', { name: 'Hacer administrador' })).toHaveCount(0);
});

test('deshabilitar una cuenta pide confirmación y, si se acepta, la deshabilita', async ({ page }) => {
  const servidor = await entrar(page, [cuenta('ana@elecgalapagos.com.ec')]);
  const mensajes: string[] = [];
  page.on('dialog', (dialogo) => {
    mensajes.push(dialogo.message());
    void dialogo.accept();
  });
  await fila(page, 'ana@elecgalapagos.com.ec').getByRole('button', { name: 'Deshabilitar cuenta' }).click();

  await expect(page.getByRole('status').filter({ hasText: 'La cuenta ana@elecgalapagos.com.ec se deshabilitó.' })).toBeVisible();
  expect(servidor.habilitadas).toEqual([{ correo: 'ana@elecgalapagos.com.ec', habilitada: false }]);
  expect(mensajes[0]).toContain('¿Deshabilitar la cuenta ana@elecgalapagos.com.ec?');
  expect(mensajes[0]).toContain('su sesión abierta se cerrará');
});

test('si se cancela la confirmación, no se deshabilita nada', async ({ page }) => {
  const servidor = await entrar(page, [cuenta('ana@elecgalapagos.com.ec')]);
  page.on('dialog', (dialogo) => void dialogo.dismiss());
  await fila(page, 'ana@elecgalapagos.com.ec').getByRole('button', { name: 'Deshabilitar cuenta' }).click();
  await page.waitForTimeout(500);
  expect(servidor.habilitadas).toHaveLength(0);
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('habilitar una cuenta deshabilitada no pide confirmación', async ({ page }) => {
  const servidor = await entrar(page, [cuenta('beto@elecgalapagos.com.ec', { estado: 'deshabilitada' })]);
  let dialogos = 0;
  page.on('dialog', (dialogo) => {
    dialogos++;
    void dialogo.accept();
  });
  await fila(page, 'beto@elecgalapagos.com.ec').getByRole('button', { name: 'Habilitar cuenta' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'La cuenta beto@elecgalapagos.com.ec se habilitó.' })).toBeVisible();
  expect(servidor.habilitadas).toEqual([{ correo: 'beto@elecgalapagos.com.ec', habilitada: true }]);
  expect(dialogos).toBe(0);
});

test('si el servidor rechaza el cambio de estado, muestra su mensaje', async ({ page }) => {
  await entrar(page, [cuenta('ana@elecgalapagos.com.ec')], {
    habilitar: { status: 403, json: { message: 'Solo el administrador principal puede deshabilitar a otro administrador.' } },
  });
  page.on('dialog', (dialogo) => void dialogo.accept());
  await fila(page, 'ana@elecgalapagos.com.ec').getByRole('button', { name: 'Deshabilitar cuenta' }).click();
  await expect(page.getByRole('alert')).toHaveText('Solo el administrador principal puede deshabilitar a otro administrador.');
});

test('ya no hay formulario para crear usuarios', async ({ page }) => {
  await entrar(page, [cuenta('ana@elecgalapagos.com.ec')]);
  await expect(page.getByRole('form', { name: 'Crear usuario' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Crear usuario' })).toHaveCount(0);
});

test('restablecer la contraseña: pide confirmación y muestra la temporal una sola vez, con aviso del correo', async ({ page }) => {
  const servidor = await entrar(page, [cuenta('ana@elecgalapagos.com.ec')]);
  const mensajes: string[] = [];
  page.on('dialog', (dialogo) => {
    mensajes.push(dialogo.message());
    void dialogo.accept();
  });
  await fila(page, 'ana@elecgalapagos.com.ec').getByRole('button', { name: 'Restablecer contraseña' }).click();

  const panel = page.getByRole('status', { name: 'Contraseña temporal' });
  await expect(panel).toContainText('Contraseña temporal de ana@elecgalapagos.com.ec');
  await expect(panel.locator('[data-clave-temporal]')).toHaveText('Kd7mRq3Xwp');
  await expect(panel).toContainText('También se envió a su correo');
  await expect(panel).toContainText('Se muestra solo ahora');
  expect(servidor.restablecidas).toEqual(['ana@elecgalapagos.com.ec']);
  expect(mensajes[0]).toContain('¿Restablecer la contraseña de ana@elecgalapagos.com.ec?');

  await panel.getByRole('button', { name: 'Cerrar' }).click();
  await expect(panel).toHaveCount(0);
});

test('si se cancela la confirmación, no se restablece nada', async ({ page }) => {
  const servidor = await entrar(page, [cuenta('ana@elecgalapagos.com.ec')]);
  page.on('dialog', (dialogo) => void dialogo.dismiss());
  await fila(page, 'ana@elecgalapagos.com.ec').getByRole('button', { name: 'Restablecer contraseña' }).click();
  await page.waitForTimeout(500);
  expect(servidor.restablecidas).toHaveLength(0);
  await expect(page.getByRole('status', { name: 'Contraseña temporal' })).toHaveCount(0);
});

test('si el correo no se pudo enviar, se le dice al administrador que entregue la contraseña por otro medio', async ({ page }) => {
  await entrar(page, [cuenta('ana@elecgalapagos.com.ec')], {
    restablecer: { status: 201, json: { correo: 'ana@elecgalapagos.com.ec', claveTemporal: 'Kd7mRq3Xwp', correoEnviado: false } },
  });
  page.on('dialog', (dialogo) => void dialogo.accept());
  await fila(page, 'ana@elecgalapagos.com.ec').getByRole('button', { name: 'Restablecer contraseña' }).click();
  await expect(page.getByRole('status', { name: 'Contraseña temporal' })).toContainText('No se pudo enviar el correo');
});

test('los errores del servidor al restablecer se muestran', async ({ page }) => {
  await entrar(page, [cuenta('ana@elecgalapagos.com.ec')], {
    restablecer: { status: 409, json: { message: 'Esa cuenta está deshabilitada: habilítala primero.' } },
  });
  page.on('dialog', (dialogo) => void dialogo.accept());
  await fila(page, 'ana@elecgalapagos.com.ec').getByRole('button', { name: 'Restablecer contraseña' }).click();
  await expect(page.getByRole('alert')).toHaveText('Esa cuenta está deshabilitada: habilítala primero.');
});

test('el botón de restablecer solo sale donde el servidor lo permite', async ({ page }) => {
  await entrar(page, [
    cuenta('bitacorasistema572@gmail.com', { rol: 'admin', esPrincipal: true, puedeCambiarRol: false, puedeDeshabilitar: false, puedeRestablecerClave: false }),
    cuenta('otro.admin@elecgalapagos.com.ec', { rol: 'admin', puedeCambiarRol: false, puedeDeshabilitar: false, puedeRestablecerClave: false }),
    cuenta('ana@elecgalapagos.com.ec'),
    cuenta('beto@elecgalapagos.com.ec', { estado: 'deshabilitada' }),
    cuenta('carla@elecgalapagos.com.ec', { estado: 'pendiente' }),
  ]);
  await expect(fila(page, 'ana@elecgalapagos.com.ec').getByRole('button', { name: 'Restablecer contraseña' })).toBeVisible();
  for (const correo of ['bitacorasistema572@gmail.com', 'otro.admin@elecgalapagos.com.ec', 'beto@elecgalapagos.com.ec', 'carla@elecgalapagos.com.ec']) {
    await expect(fila(page, correo).getByRole('button', { name: 'Restablecer contraseña' })).toHaveCount(0);
  }
});

test('un usuario común no ve la administración de cuentas', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.goto('http://localhost:5173/');
  await expect(page.getByRole('button', { name: 'ADMINISTRACIÓN' })).toHaveCount(0);
});
