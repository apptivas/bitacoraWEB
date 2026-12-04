import { expect, test, type Page } from '@playwright/test';
import { CATALOGO_CON_CAPACIDADES, simularCatalogo } from './catalogo-simulado';

// La capacidad de un transformador depende de sus fases: monofásico y trifásico tienen capacidades distintas.
// En el catálogo simulado: 5 kVA solo monofásico, 30 kVA solo trifásico, 15 kVA en los dos.
let cuerpoEnviado: { elementos: { categoria: string; subcategoria: string | null; cantidad: number }[] } | null = null;

async function prepararInicio(page: Page, perfil: { correo: string; rol: 'admin' | 'usuario' } = { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' }) {
  cuerpoEnviado = null;
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page, CATALOGO_CON_CAPACIDADES);
  await page.route(/\/auth\/perfil$/, (ruta) => ruta.fulfill({ json: perfil }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: {} }));
  await page.route(/\/mapa\/simbologia-personal$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => {
    if (ruta.request().method() === 'POST') {
      cuerpoEnviado = ruta.request().postDataJSON();
      return ruta.fulfill({ status: 201, json: [] });
    }
    return ruta.fulfill({ json: [] });
  });
  await page.goto('http://localhost:5173/');
}

const selectDe = (page: Page, nombre: string) => page.locator('label', { hasText: new RegExp(`^${nombre}`) }).locator('select');
const textos = (select: ReturnType<typeof selectDe>) => select.locator('option').allTextContents();

async function abrirFormularioDeTransformador(page: Page) {
  await page.getByRole('button', { name: 'SOLICITUDES' }).click();
  await page.getByText('Solicitar elementos', { exact: true }).click();
  await selectDe(page, 'Categoría').selectOption('transformador');
}

test('en Solicitar, la capacidad espera a la fase y solo ofrece las capacidades de esa fase', async ({ page }) => {
  await prepararInicio(page);
  await abrirFormularioDeTransformador(page);

  // Sin fase elegida, la capacidad está bloqueada y lo explica.
  await expect(selectDe(page, 'Capacidad')).toBeDisabled();
  expect(await textos(selectDe(page, 'Capacidad'))).toEqual(['Elige primero Fases']);

  await selectDe(page, 'Fases').selectOption('monofasico');
  await expect(selectDe(page, 'Capacidad')).toBeEnabled();
  expect(await textos(selectDe(page, 'Capacidad'))).toEqual(['Elige una opción', '5 kVA', '15 kVA']);

  await selectDe(page, 'Fases').selectOption('trifasico');
  expect(await textos(selectDe(page, 'Capacidad'))).toEqual(['Elige una opción', '15 kVA', '30 kVA']);
});

test('al cambiar la fase se conserva la capacidad que también le corresponde y se borra la que no', async ({ page }) => {
  await prepararInicio(page);
  await abrirFormularioDeTransformador(page);

  // 15 kVA existe en las dos fases: se conserva.
  await selectDe(page, 'Fases').selectOption('monofasico');
  await selectDe(page, 'Capacidad').selectOption('15_kva');
  await selectDe(page, 'Fases').selectOption('trifasico');
  await expect(selectDe(page, 'Capacidad')).toHaveValue('15_kva');

  // 30 kVA solo existe en trifásico: al pasar a monofásico se borra y hay que elegir otra.
  await selectDe(page, 'Capacidad').selectOption('30_kva');
  await selectDe(page, 'Fases').selectOption('monofasico');
  await expect(selectDe(page, 'Capacidad')).toHaveValue('');
});

test('la solicitud del transformador se envía con su fase y su capacidad', async ({ page }) => {
  await prepararInicio(page);
  await abrirFormularioDeTransformador(page);
  await page.getByLabel('Nombre del proyecto').fill('Alimentador Sur');
  await page.getByLabel('Nombre del solicitante').fill('María Loor');
  await page.getByPlaceholder('Explica por qué se solicitan estos materiales').fill('Obra nueva');

  await selectDe(page, 'Fases').selectOption('trifasico');
  await selectDe(page, 'Capacidad').selectOption('30_kva');
  await page.getByRole('button', { name: /^Enviar solicitud/ }).click();
  await expect.poll(() => cuerpoEnviado?.elementos).toEqual([{ categoria: 'transformador', subcategoria: 'trifasico,30_kva', cantidad: 1 }]);
});

test('sin capacidad el servidor rechaza la solicitud y el formulario muestra lo que falta', async ({ page }) => {
  await prepararInicio(page);
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) =>
    ruta.request().method() === 'POST'
      ? ruta.fulfill({ status: 400, json: { message: 'Debe elegir: Capacidad.' } })
      : ruta.fulfill({ json: [] }));
  await abrirFormularioDeTransformador(page);
  await page.getByLabel('Nombre del proyecto').fill('Alimentador Sur');
  await page.getByLabel('Nombre del solicitante').fill('María Loor');
  await page.getByPlaceholder('Explica por qué se solicitan estos materiales').fill('Obra nueva');
  await selectDe(page, 'Fases').selectOption('trifasico');
  await page.getByRole('button', { name: /^Enviar solicitud/ }).click();
  await expect(page.getByText('Debe elegir: Capacidad.')).toBeVisible();
});

test('en el catálogo hay un tipo por cada capacidad de cada fase', async ({ page }) => {
  await prepararInicio(page);
  await page.getByRole('button', { name: 'CONSULTAS' }).click();
  await page.getByText('Catálogo', { exact: true }).first().click();

  const filas = page.getByRole('row').filter({ hasText: 'Transformadores' });
  await expect(filas).toHaveCount(4);
  await expect(filas.nth(0)).toContainText('Monofásico · 5 kVA');
  const texto = (await filas.allTextContents()).join('|');
  expect(texto).toContain('Monofásico · 15 kVA');
  expect(texto).toContain('Trifásico · 15 kVA');
  expect(texto).toContain('Trifásico · 30 kVA');
  // Las combinaciones que no existen no salen.
  expect(texto).not.toContain('Monofásico · 30 kVA');
  expect(texto).not.toContain('Trifásico · 5 kVA');
});

test('el filtro del catálogo muestra las capacidades de la fase elegida y quita las que dejan de corresponder', async ({ page }) => {
  await prepararInicio(page);
  await page.getByRole('button', { name: 'CONSULTAS' }).click();
  await page.getByText('Catálogo', { exact: true }).first().click();
  await page.getByRole('button', { name: /^Todas/ }).click();
  const panel = page.getByRole('group', { name: 'Categorías' });
  const opcion = (nombre: string) => panel.getByLabel(nombre, { exact: true });

  // Sin fase elegida, el filtro muestra todas las capacidades.
  await expect(opcion('5 kVA')).toBeVisible();
  await expect(opcion('30 kVA')).toBeVisible();

  // Con una fase elegida, solo las suyas.
  await opcion('Monofásico').check();
  await expect(opcion('5 kVA')).toBeVisible();
  await expect(opcion('15 kVA')).toBeVisible();
  await expect(opcion('30 kVA')).toHaveCount(0);

  // Una capacidad elegida que la nueva fase no tiene se quita sola.
  await opcion('5 kVA').check();
  await opcion('Monofásico').uncheck();
  await opcion('Trifásico').check();
  await expect(opcion('5 kVA')).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Categorías seleccionadas' }).getByText('5 kVA')).toHaveCount(0);

  // Y se filtra: trifásico, 30 kVA.
  await opcion('30 kVA').check();
  await panel.getByRole('button', { name: 'Listo' }).click();
  const filas = page.getByRole('row').filter({ hasText: 'Transformadores' });
  await expect(filas).toHaveCount(1);
  await expect(filas.first()).toContainText('Trifásico · 30 kVA');
});

test('el filtro por una capacidad que está en las dos fases muestra las dos', async ({ page }) => {
  await prepararInicio(page);
  await page.getByRole('button', { name: 'CONSULTAS' }).click();
  await page.getByText('Catálogo', { exact: true }).first().click();
  await page.getByRole('button', { name: /^Todas/ }).click();
  await page.getByRole('group', { name: 'Categorías' }).getByLabel('15 kVA', { exact: true }).check();
  await page.getByRole('group', { name: 'Categorías' }).getByRole('button', { name: 'Listo' }).click();
  const filas = page.getByRole('row').filter({ hasText: 'Transformadores' });
  await expect(filas).toHaveCount(2);
  expect((await filas.allTextContents()).join('|')).toMatch(/Monofásico · 15 kVA.*Trifásico · 15 kVA/);
});

// ---- Administración ----
const ADMIN = { correo: 'bitacorasistema572@gmail.com', rol: 'admin' as const };

function catalogoDeAdministracion() {
  return CATALOGO_CON_CAPACIDADES.map((c) =>
    c.clave !== 'transformador'
      ? c
      : {
          ...c,
          grupos: [
            { ...c.grupos[0], dependeDeGrupoId: null, opciones: c.grupos[0].opciones.map((o) => ({ ...o, padres: [] })) },
            c.grupos[1],
          ],
        },
  );
}

async function abrirCatalogoAdmin(page: Page) {
  await prepararInicio(page, ADMIN);
  await page.route(/\/catalogo\/administracion$/, (ruta) => ruta.fulfill({ json: catalogoDeAdministracion() }));
  const enviados: { ruta: string; cuerpo: Record<string, unknown> }[] = [];
  await page.route(/\/catalogo\/(categorias|grupos)(\/[^/]+)*$/, (ruta) => {
    if (ruta.request().method() !== 'POST') return ruta.fallback();
    enviados.push({ ruta: new URL(ruta.request().url()).pathname, cuerpo: ruta.request().postDataJSON() });
    return ruta.fulfill({ status: 201, json: { id: 99 } });
  });
  await page.getByRole('button', { name: 'ADMINISTRACIÓN' }).click();
  await page.getByText('Catálogo de materiales', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Catálogo de materiales' })).toBeVisible();
  return enviados;
}

test('el administrador ve de qué grupo depende la capacidad y a qué fases aplica cada una', async ({ page }) => {
  await abrirCatalogoAdmin(page);
  const bloque = page.locator('.catalogo-bloque', { hasText: 'Transformadores' }).first();
  await expect(bloque.getByText('· depende de Fases')).toBeVisible();
  await expect(bloque.locator('li', { hasText: /^5 kVA/ })).toContainText('aplica a Monofásico');
  await expect(bloque.locator('li', { hasText: /^5 kVA/ })).not.toContainText('Trifásico');
  await expect(bloque.locator('li', { hasText: /^30 kVA/ })).toContainText('aplica a Trifásico');
  await expect(bloque.locator('li', { hasText: /^15 kVA/ })).toContainText('aplica a Monofásico, Trifásico');
});

test('al agregar una capacidad hay que marcar a qué fases aplica, y se envía con esas fases', async ({ page }) => {
  const enviados = await abrirCatalogoAdmin(page);
  const bloque = page.locator('.catalogo-bloque', { hasText: 'Transformadores' }).first();
  const formulario = bloque.locator('form.catalogo-opcion-form').last();
  await expect(formulario.getByText('Aplica a (Fases)')).toBeVisible();

  // Sin marcar ninguna, no se envía.
  await formulario.getByLabel('Nombre').fill('25 kVA');
  await formulario.getByRole('button', { name: 'Agregar opción' }).click();
  await expect(formulario.getByRole('alert')).toHaveText('Marca al menos una opción de Fases.');
  expect(enviados).toHaveLength(0);

  await formulario.getByLabel('Monofásico').check();
  await formulario.getByRole('button', { name: 'Agregar opción' }).click();
  await expect(page.getByRole('status')).toHaveText('Opción "25 kVA" agregada.');
  expect(enviados).toEqual([{ ruta: '/catalogo/grupos/8/opciones', cuerpo: { etiqueta: '25 kVA', padres: ['monofasico'] } }]);
});

test('un grupo independiente no pide "aplica a", y un grupo nuevo puede depender de otro', async ({ page }) => {
  const enviados = await abrirCatalogoAdmin(page);
  // Las opciones de Fases (grupo independiente) no llevan "aplica a".
  const fases = page.locator('.catalogo-grupo', { hasText: 'Fases' }).first();
  await expect(fases.getByText('Aplica a')).toHaveCount(0);

  const bloque = page.locator('.catalogo-bloque', { hasText: 'Transformadores' }).first();
  const formularioGrupo = bloque.locator('form.catalogo-form').filter({ hasText: 'Agregar grupo' });
  await formularioGrupo.getByLabel('Nombre del grupo').fill('Tensión');
  await formularioGrupo.getByLabel('Depende de (opcional)').selectOption({ label: 'Fases' });
  await formularioGrupo.getByRole('button', { name: 'Agregar grupo' }).click();
  await expect(page.getByRole('status')).toHaveText('Grupo "Tensión" agregado.');
  expect(enviados).toEqual([{ ruta: '/catalogo/categorias/transformador/grupos', cuerpo: { etiqueta: 'Tensión', dependeDeGrupoId: 5 } }]);

  // Sin elegir de qué depende, no se manda la dependencia.
  await formularioGrupo.getByLabel('Nombre del grupo').fill('Marca');
  await formularioGrupo.getByRole('button', { name: 'Agregar grupo' }).click();
  await expect(page.getByRole('status')).toHaveText('Grupo "Marca" agregado.');
  expect(enviados[1].cuerpo).toEqual({ etiqueta: 'Marca' });
});
