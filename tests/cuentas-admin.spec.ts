import { expect, test, type Page } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// ADMINISTRACIÓN → Administradores y cuentas: crear un usuario y deshabilitar o habilitar una cuenta.
type Estado = 'activa' | 'deshabilitada' | 'pendiente';
interface Cuenta {
  correo: string;
  rol: 'admin' | 'usuario';
  creadoEn: string;
  estado: Estado;
  esPrincipal: boolean;
  puedeCambiarRol: boolean;
  puedeDeshabilitar: boolean;
}

const cuenta = (correo: string, extra: Partial<Cuenta> = {}): Cuenta => ({
  correo,
  rol: 'usuario',
  creadoEn: '2026-11-27T16:00:00Z',
  estado: 'activa',
  esPrincipal: false,
  puedeCambiarRol: true,
  puedeDeshabilitar: true,
  ...extra,
});

interface Servidor {
  creadas: { correo: string }[];
  habilitadas: { correo: string; habilitada: boolean }[];
}

async function entrar(
  page: Page,
  cuentas: Cuenta[],
  opciones: { crear?: { status: number; json: unknown }; habilitar?: { status: number; json: unknown } } = {},
): Promise<Servidor> {
  const servidor: Servidor = { creadas: [], habilitadas: [] };
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'bitacorasistema572@gmail.com', rol: 'admin' } }));
  await page.route(/\/admin\/usuarios$/, (ruta) => {
    if (ruta.request().method() === 'POST') {
      const cuerpo = ruta.request().postDataJSON();
      servidor.creadas.push(cuerpo);
      const respuesta = opciones.crear ?? { status: 201, json: { correo: cuerpo.correo, rol: 'usuario', estado: 'pendiente', invitacionEnviada: true } };
      return ruta.fulfill({ status: respuesta.status, json: respuesta.json });
    }
    return ruta.fulfill({ json: cuentas });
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
    cuenta('bitacorasistema572@gmail.com', { rol: 'admin', esPrincipal: true, puedeCambiarRol: false, puedeDeshabilitar: false }),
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
    cuenta('bitacorasistema572@gmail.com', { rol: 'admin', esPrincipal: true, puedeCambiarRol: false, puedeDeshabilitar: false }),
    // Otro administrador visto por un administrador común: no puede tocarlo.
    cuenta('otro.admin@elecgalapagos.com.ec', { rol: 'admin', puedeCambiarRol: false, puedeDeshabilitar: false }),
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

test('crear un usuario: se escribe solo el correo y se explica cómo la activa su dueño', async ({ page }) => {
  const servidor = await entrar(page, [cuenta('ana@elecgalapagos.com.ec')]);
  const formulario = page.getByRole('form', { name: 'Crear usuario' });
  await expect(formulario.getByText('queda pendiente de activación', { exact: false })).toBeVisible();
  // Solo pide el correo: no hay campo de contraseña.
  await expect(formulario.getByLabel('Correo del nuevo usuario')).toBeVisible();
  await expect(formulario.locator('input[type="password"]')).toHaveCount(0);

  await formulario.getByLabel('Correo del nuevo usuario').fill('  nuevo@elecgalapagos.com.ec ');
  await formulario.getByRole('button', { name: 'Crear usuario' }).click();

  await expect(
    page.getByRole('status').filter({ hasText: 'Se creó la cuenta de nuevo@elecgalapagos.com.ec. Se le envió un correo con los pasos para activarla.' }),
  ).toBeVisible();
  expect(servidor.creadas).toEqual([{ correo: 'nuevo@elecgalapagos.com.ec' }]);
  // El campo queda vacío para crear otro.
  await expect(formulario.getByLabel('Correo del nuevo usuario')).toHaveValue('');
});

test('si el correo de aviso no se pudo enviar, se le dice al administrador que avise él', async ({ page }) => {
  await entrar(page, [cuenta('ana@elecgalapagos.com.ec')], {
    crear: { status: 201, json: { correo: 'nuevo@elecgalapagos.com.ec', rol: 'usuario', estado: 'pendiente', invitacionEnviada: false } },
  });
  await page.getByLabel('Correo del nuevo usuario').fill('nuevo@elecgalapagos.com.ec');
  await page.getByRole('button', { name: 'Crear usuario' }).click();
  await expect(page.getByRole('status')).toContainText('pero no se pudo enviar el correo');
  await expect(page.getByRole('status')).toContainText('desde "Crear cuenta"');
});

test('crear un usuario sin correo avisa sin llamar al servidor, y los errores del servidor se muestran', async ({ page }) => {
  const servidor = await entrar(page, [cuenta('ana@elecgalapagos.com.ec')], {
    crear: { status: 409, json: { message: 'Ya existe una cuenta con ese correo.' } },
  });
  await page.getByRole('button', { name: 'Crear usuario' }).click();
  await expect(page.getByRole('alert')).toHaveText('Escribe el correo del nuevo usuario.');
  expect(servidor.creadas).toHaveLength(0);

  await page.getByLabel('Correo del nuevo usuario').fill('ana@elecgalapagos.com.ec');
  await page.getByRole('button', { name: 'Crear usuario' }).click();
  await expect(page.getByRole('alert')).toHaveText('Ya existe una cuenta con ese correo.');
  // El correo escrito se conserva para corregirlo.
  await expect(page.getByLabel('Correo del nuevo usuario')).toHaveValue('ana@elecgalapagos.com.ec');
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
