import { expect, test, type Page } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// La opción Contacto del menú lateral muestra cómo comunicarse con el administrador. Los datos vienen del servidor y un
// administrador los edita con el botón "Editar contacto".
const INICIAL = {
  nombre: 'Ing. Xavier Flores',
  descripcion: 'Jefe de Geomática',
  correo: 'xavier.flores@elecgalapagos.com.ec',
  telefono: '+593 99 882 1783',
  actualizadoEn: '2026-12-03T10:00:00.000Z',
};

interface Servidor {
  guardados: Record<string, string>[]
}

async function entrar(page: Page, rol: 'usuario' | 'admin', respuestaGuardar?: { status: number; mensaje: string }): Promise<Servidor> {
  const servidor: Servidor = { guardados: [] };
  let actual = { ...INICIAL };
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol } }));
  await page.route(/\/contacto$/, (ruta) => {
    if (ruta.request().method() === 'PUT') {
      const cuerpo = ruta.request().postDataJSON();
      servidor.guardados.push(cuerpo);
      if (respuestaGuardar) return ruta.fulfill({ status: respuestaGuardar.status, json: { message: respuestaGuardar.mensaje } });
      actual = { ...actual, ...cuerpo, actualizadoEn: '2026-12-03T11:00:00.000Z' };
    }
    return ruta.fulfill({ json: actual });
  });
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: {} }));
  await page.route(/\/mapa\/simbologia-personal$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.goto('http://localhost:5173/');
  await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: 'Contacto' }).click();
  return servidor;
}

const tarjeta = (page: Page) => page.getByRole('article', { name: 'Datos del administrador' });
const formulario = (page: Page) => page.getByRole('form', { name: 'Editar los datos de contacto' });

for (const rol of ['usuario', 'admin'] as const) {
  test(`Contacto muestra los datos del administrador (${rol})`, async ({ page }) => {
    await entrar(page, rol);

    await expect(page.getByRole('heading', { name: 'Contactar al administrador' })).toBeVisible();
    await expect(tarjeta(page).getByText('Ing. Xavier Flores')).toBeVisible();
    await expect(tarjeta(page).getByText('Jefe de Geomática')).toBeVisible();

    // El correo y el teléfono son enlaces que abren el correo y la llamada.
    await expect(tarjeta(page).getByRole('link', { name: 'xavier.flores@elecgalapagos.com.ec' }))
      .toHaveAttribute('href', 'mailto:xavier.flores@elecgalapagos.com.ec');
    await expect(tarjeta(page).getByRole('link', { name: '+593 99 882 1783' })).toHaveAttribute('href', 'tel:+593998821783');
  });
}

test('desde Contacto se vuelve al mapa principal', async ({ page }) => {
  await entrar(page, 'usuario');
  await expect(page.getByRole('heading', { name: 'Contactar al administrador' })).toBeVisible();
  await page.getByRole('button', { name: 'Mapa Principal' }).click();
  await expect(page.getByRole('application', { name: 'Mapa de Galápagos' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Contactar al administrador' })).toHaveCount(0);
});

test('el botón Volver lleva de Contacto al mapa y no aparece en el mapa', async ({ page }) => {
  await entrar(page, 'usuario');
  await expect(page.getByRole('heading', { name: 'Contactar al administrador' })).toBeVisible();
  await page.getByRole('button', { name: 'Volver' }).click();
  await expect(page.getByRole('application', { name: 'Mapa de Galápagos' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Volver' })).toHaveCount(0);
});

test('solo el administrador ve el botón para editar el contacto', async ({ page }) => {
  await entrar(page, 'usuario');
  await expect(tarjeta(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Editar contacto' })).toHaveCount(0);
});

test('el administrador edita el nombre, la descripción, el correo y el teléfono, y se guardan', async ({ page }) => {
  const servidor = await entrar(page, 'admin');
  await page.getByRole('button', { name: 'Editar contacto' }).click();

  // El formulario trae los datos actuales.
  await expect(formulario(page)).toBeVisible();
  await expect(page.getByLabel('Nombre')).toHaveValue('Ing. Xavier Flores');
  await expect(page.getByLabel('Descripción')).toHaveValue('Jefe de Geomática');
  await expect(page.getByLabel('Correo')).toHaveValue('xavier.flores@elecgalapagos.com.ec');
  await expect(page.getByLabel('Teléfono')).toHaveValue('+593 99 882 1783');

  await page.getByLabel('Nombre').fill('Ing. María Loor');
  await page.getByLabel('Descripción').fill('Soporte de la Plataforma SIG, de lunes a viernes');
  await page.getByLabel('Correo').fill('maria.loor@elecgalapagos.com.ec');
  await page.getByLabel('Teléfono').fill('+593 98 765 4321');
  await page.getByRole('button', { name: 'Guardar' }).click();

  await expect.poll(() => servidor.guardados).toEqual([
    {
      nombre: 'Ing. María Loor',
      descripcion: 'Soporte de la Plataforma SIG, de lunes a viernes',
      correo: 'maria.loor@elecgalapagos.com.ec',
      telefono: '+593 98 765 4321',
    },
  ]);

  // Vuelve a la tarjeta, con los datos nuevos y un aviso.
  await expect(formulario(page)).toHaveCount(0);
  await expect(page.getByText('Los datos de contacto se guardaron.')).toBeVisible();
  await expect(tarjeta(page).getByText('Ing. María Loor')).toBeVisible();
  await expect(tarjeta(page).getByText('Soporte de la Plataforma SIG, de lunes a viernes')).toBeVisible();
  await expect(tarjeta(page).getByRole('link', { name: 'maria.loor@elecgalapagos.com.ec' }))
    .toHaveAttribute('href', 'mailto:maria.loor@elecgalapagos.com.ec');
  await expect(tarjeta(page).getByRole('link', { name: '+593 98 765 4321' })).toHaveAttribute('href', 'tel:+593987654321');
});

test('Cancelar descarta los cambios y no guarda nada', async ({ page }) => {
  const servidor = await entrar(page, 'admin');
  await page.getByRole('button', { name: 'Editar contacto' }).click();
  await page.getByLabel('Nombre').fill('Un nombre que no se guarda');
  await page.getByRole('button', { name: 'Cancelar' }).click();

  await expect(formulario(page)).toHaveCount(0);
  await expect(tarjeta(page).getByText('Ing. Xavier Flores')).toBeVisible();
  expect(servidor.guardados).toHaveLength(0);

  // Al volver a editar, el formulario trae otra vez los datos guardados, no los descartados.
  await page.getByRole('button', { name: 'Editar contacto' }).click();
  await expect(page.getByLabel('Nombre')).toHaveValue('Ing. Xavier Flores');
});

test('la descripción puede quedar vacía: no se muestra en la tarjeta', async ({ page }) => {
  const servidor = await entrar(page, 'admin');
  await page.getByRole('button', { name: 'Editar contacto' }).click();
  await page.getByLabel('Descripción').fill('');
  await page.getByRole('button', { name: 'Guardar' }).click();

  await expect.poll(() => servidor.guardados[0]?.descripcion).toBe('');
  await expect(tarjeta(page).getByText('Ing. Xavier Flores')).toBeVisible();
  await expect(tarjeta(page).getByText('Jefe de Geomática')).toHaveCount(0);
});

test('avisa sin llamar al servidor si falta el nombre, el correo o el teléfono, o no son válidos', async ({ page }) => {
  const servidor = await entrar(page, 'admin');
  await page.getByRole('button', { name: 'Editar contacto' }).click();

  await page.getByLabel('Nombre').fill('   ');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('alert')).toHaveText('Escribe el nombre.');
  await page.getByLabel('Nombre').fill('Ing. Ana Ruiz');

  await page.getByLabel('Correo').fill('');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('alert')).toHaveText('Escribe el correo.');
  await page.getByLabel('Correo').fill('correo-sin-arroba');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('alert')).toHaveText('Escribe un correo válido.');
  await page.getByLabel('Correo').fill('ana.ruiz@elecgalapagos.com.ec');

  await page.getByLabel('Teléfono').fill('');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('alert')).toHaveText('Escribe el teléfono.');
  for (const telefono of ['abc', '12345', '099 882 17x3']) {
    await page.getByLabel('Teléfono').fill(telefono);
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('alert')).toContainText('teléfono válido');
  }
  expect(servidor.guardados).toHaveLength(0);

  // Con todo bien, se guarda.
  await page.getByLabel('Teléfono').fill('0998821783');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(formulario(page)).toHaveCount(0);
  await expect.poll(() => servidor.guardados.length).toBe(1);
});

test('si el servidor rechaza el cambio, se muestra su mensaje y el formulario sigue abierto', async ({ page }) => {
  await entrar(page, 'admin', { status: 403, mensaje: 'Solo un administrador puede cambiar los datos de contacto.' });
  await page.getByRole('button', { name: 'Editar contacto' }).click();
  await page.getByLabel('Nombre').fill('Ing. Ana Ruiz');
  await page.getByRole('button', { name: 'Guardar' }).click();

  await expect(page.getByRole('alert')).toHaveText('Solo un administrador puede cambiar los datos de contacto.');
  await expect(formulario(page)).toBeVisible();
  await expect(page.getByLabel('Nombre')).toHaveValue('Ing. Ana Ruiz');
});

test('los campos del formulario limitan su largo', async ({ page }) => {
  await entrar(page, 'admin');
  await page.getByRole('button', { name: 'Editar contacto' }).click();
  await expect(page.getByLabel('Nombre')).toHaveAttribute('maxlength', '150');
  await expect(page.getByLabel('Descripción')).toHaveAttribute('maxlength', '300');
  await expect(page.getByLabel('Correo')).toHaveAttribute('maxlength', '255');
  await expect(page.getByLabel('Teléfono')).toHaveAttribute('maxlength', '30');
});
