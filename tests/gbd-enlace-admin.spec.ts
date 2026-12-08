import { expect, test, type Page } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// Solo el administrador ve y edita el enlace de descarga de la GBD que se envía por correo a los usuarios, y él lo
// descarga directamente desde ese apartado (no lo recibe por correo).
const POR_DEFECTO = 'https://drive.google.com/file/d/POR-DEFECTO/view?usp=sharing';
const NUEVO = 'https://drive.google.com/file/d/ENLACE-NUEVO/view?usp=sharing';

async function entrar(page: Page, rol: 'usuario' | 'admin', respuestaGuardar?: { status: number; mensaje: string }) {
  const guardados: unknown[] = [];
  let actual = { enlace: POR_DEFECTO, personalizado: false, actualizadoEn: null as string | null, actualizadoPor: '' };
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'admin@elecgalapagos.com.ec', rol } }));
  await page.route(/\/gbd\/enlace$/, (ruta) => {
    const peticion = ruta.request();
    if (peticion.method() === 'PUT') {
      const cuerpo = peticion.postDataJSON();
      guardados.push(cuerpo);
      if (respuestaGuardar) return ruta.fulfill({ status: respuestaGuardar.status, json: { message: respuestaGuardar.mensaje } });
      actual = { enlace: cuerpo.enlace, personalizado: true, actualizadoEn: '2026-12-04T15:00:00.000Z', actualizadoPor: 'admin@elecgalapagos.com.ec' };
    }
    return ruta.fulfill({ json: actual });
  });
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: {} }));
  await page.route(/\/mapa\/simbologia-personal$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.goto('http://localhost:5173/');
  await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeVisible();
  return guardados;
}

async function abrirPantalla(page: Page) {
  await page.getByRole('button', { name: 'ADMINISTRACIÓN' }).click();
  await page.getByText('Enlace de la GBD', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Enlace de descarga de la GBD' })).toBeVisible();
}

test('un usuario común no tiene la opción para editar el enlace de la GBD', async ({ page }) => {
  await entrar(page, 'usuario');
  await expect(page.getByRole('button', { name: 'ADMINISTRACIÓN' })).toHaveCount(0);
  await expect(page.getByText('Enlace de la GBD', { exact: true })).toHaveCount(0);
});

test('el administrador ve el enlace actual y de dónde viene', async ({ page }) => {
  await entrar(page, 'admin');
  await abrirPantalla(page);
  const tarjeta = page.getByRole('article', { name: 'Enlace actual de la GBD' });
  await expect(tarjeta.getByRole('link', { name: POR_DEFECTO })).toHaveAttribute('href', POR_DEFECTO);
  await expect(tarjeta).toContainText('Enlace por defecto del sistema');
});

test('el administrador descarga la GBD directamente desde su apartado', async ({ page }) => {
  await entrar(page, 'admin');
  await abrirPantalla(page);
  const descargar = page.getByRole('article', { name: 'Enlace actual de la GBD' }).getByRole('link', { name: 'Descargar GBD' });
  await expect(descargar).toHaveAttribute('href', POR_DEFECTO);
  await expect(descargar).toHaveAttribute('target', '_blank');
});

test('el botón Descargar GBD del menú lleva al administrador a su apartado, sin enviar correo', async ({ page }) => {
  await entrar(page, 'admin');
  // Se registra después, así que atiende primero: anota el método y deja seguir al simulador de entrar().
  const metodos: string[] = [];
  await page.route(/\/gbd\/enlace$/, (ruta) => {
    metodos.push(ruta.request().method());
    return ruta.fallback();
  });
  await page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: 'Descargar GBD' }).click();
  await expect(page.getByRole('heading', { name: 'Enlace de descarga de la GBD' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Descargar GBD' })).toHaveAttribute('href', POR_DEFECTO);
  await expect(page.getByRole('button', { name: 'Editar enlace' })).toBeVisible();
  expect(metodos).not.toContain('POST');
});

test('el administrador cambia el enlace y queda guardado con quién lo cambió', async ({ page }) => {
  const guardados = await entrar(page, 'admin');
  await abrirPantalla(page);
  await page.getByRole('button', { name: 'Editar enlace' }).click();
  const campo = page.getByLabel('Enlace de descarga');
  await expect(campo).toHaveValue(POR_DEFECTO);
  await campo.fill(NUEVO);
  await page.getByRole('button', { name: 'Guardar' }).click();

  await expect(page.getByText('El enlace se guardó.')).toBeVisible();
  expect(guardados).toEqual([{ enlace: NUEVO }]);
  const tarjeta = page.getByRole('article', { name: 'Enlace actual de la GBD' });
  await expect(tarjeta.getByRole('link', { name: NUEVO })).toBeVisible();
  await expect(tarjeta).toContainText('por admin@elecgalapagos.com.ec');
});

test('avisa sin llamar al servidor si el enlace está vacío o no es https', async ({ page }) => {
  const guardados = await entrar(page, 'admin');
  await abrirPantalla(page);
  await page.getByRole('button', { name: 'Editar enlace' }).click();
  const campo = page.getByLabel('Enlace de descarga');
  for (const [valor, aviso] of [
    ['', 'Escribe el enlace.'],
    ['drive.google.com/archivo', 'Escribe un enlace válido'],
    ['http://ejemplo.test/gbd', 'El enlace debe empezar con https://'],
    ['javascript:alert(1)', 'El enlace debe empezar con https://'],
  ]) {
    await campo.fill(valor);
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('alert')).toContainText(aviso);
  }
  expect(guardados).toEqual([]);
});

test('Cancelar descarta el cambio y si el servidor rechaza se muestra su mensaje', async ({ page }) => {
  await entrar(page, 'admin', { status: 403, mensaje: 'Solo un administrador puede cambiar el enlace de la GBD.' });
  await abrirPantalla(page);
  await page.getByRole('button', { name: 'Editar enlace' }).click();
  await page.getByLabel('Enlace de descarga').fill(NUEVO);
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('alert')).toContainText('Solo un administrador puede cambiar el enlace de la GBD.');
  await expect(page.getByLabel('Enlace de descarga')).toBeVisible();

  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('link', { name: POR_DEFECTO })).toBeVisible();
});
