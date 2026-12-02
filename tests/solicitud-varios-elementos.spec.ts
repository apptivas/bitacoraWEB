import { expect, test, type Page } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// En una misma solicitud se pueden pedir elementos de distintos tipos: un botón agrega otro tipo y cada uno se puede quitar.
let cuerpoEnviado: { detalles: string; proyecto: string; nombreSolicitante: string; elementos: { categoria: string; subcategoria: string | null; cantidad: number }[] } | null = null;

async function abrirFormulario(page: Page) {
  cuerpoEnviado = null;
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: {} }));
  await page.route(/\/mapa\/simbologia-personal$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => {
    if (ruta.request().method() === 'POST') {
      cuerpoEnviado = ruta.request().postDataJSON();
      const fila = { numero: 'SOL-0010', solicitante: 'tecnico@elecgalapagos.com.ec', detalles: 'Obra nueva', poligono: null, creadoEn: '2026-12-02T10:00:00Z', puedeEliminar: false };
      return ruta.fulfill({
        status: 201,
        json: [
          { ...fila, id: 10, codigo: '143533', cantidad: 1, categoria: 'poste', subcategoria: '12m,madera' },
          { ...fila, id: 11, codigo: '143534', cantidad: 1, categoria: 'poste', subcategoria: '12m,madera' },
          { ...fila, id: 12, codigo: 'EEPG0551', cantidad: 1, categoria: 'pozo', subcategoria: 'tapa_metal' },
        ],
      });
    }
    return ruta.fulfill({ json: [] });
  });
  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'SOLICITUDES' }).click();
  await page.getByText('Solicitar elementos', { exact: true }).click();
}

const linea = (page: Page, n: number) => page.getByRole('group', { name: `Elemento ${n}` });

test('se agregan y se quitan tipos de elemento en una misma solicitud', async ({ page }) => {
  await abrirFormulario(page);
  await expect(linea(page, 1)).toBeVisible();
  await expect(linea(page, 2)).toHaveCount(0);
  // Con un solo elemento no se puede quitar.
  await expect(page.getByRole('button', { name: 'Quitar el elemento 1' })).toBeDisabled();

  await page.getByRole('button', { name: '+ Agregar otro elemento' }).click();
  await page.getByRole('button', { name: '+ Agregar otro elemento' }).click();
  await expect(linea(page, 3)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Quitar el elemento 1' })).toBeEnabled();

  // Se quita el elemento 2: el que era el 3 pasa a ser el 2.
  await linea(page, 3).locator('label', { hasText: 'Categoría' }).locator('select').selectOption('pozo');
  await page.getByRole('button', { name: 'Quitar el elemento 2' }).click();
  await expect(linea(page, 3)).toHaveCount(0);
  await expect(linea(page, 2).locator('label', { hasText: 'Categoría' }).locator('select')).toHaveValue('pozo');

  // Quitar el primero deja el que quedaba, y con uno solo ya no se puede quitar.
  await page.getByRole('button', { name: 'Quitar el elemento 1' }).click();
  await expect(linea(page, 2)).toHaveCount(0);
  await expect(linea(page, 1).locator('label', { hasText: 'Categoría' }).locator('select')).toHaveValue('pozo');
  await expect(page.getByRole('button', { name: 'Quitar el elemento 1' })).toBeDisabled();
});

test('la solicitud se envía con todos los tipos de elemento elegidos', async ({ page }) => {
  await abrirFormulario(page);

  const primero = linea(page, 1);
  await primero.locator('label', { hasText: 'Categoría' }).locator('select').selectOption('poste');
  await primero.locator('label', { hasText: 'Altura' }).locator('select').selectOption('12m');
  await primero.locator('label', { hasText: 'Material' }).locator('select').selectOption('madera');
  await primero.getByLabel('Cantidad').fill('2');

  await page.getByRole('button', { name: '+ Agregar otro elemento' }).click();
  const segundo = linea(page, 2);
  await segundo.locator('label', { hasText: 'Categoría' }).locator('select').selectOption('pozo');
  await segundo.locator('label', { hasText: 'Tapa' }).locator('select').selectOption('tapa_metal');
  await segundo.getByLabel('Cantidad').fill('1');

  await page.getByLabel('Nombre del proyecto').fill('Alimentador Sur');
  await page.getByLabel('Nombre del solicitante').fill('María Loor');
  await page.getByLabel('Motivo', { exact: true }).fill('Obra nueva');
  await page.getByRole('button', { name: 'Enviar solicitud' }).click();

  await expect(page.getByText('Tu solicitud SOL-0010 ha sido registrada con 3 unidades.', { exact: false })).toBeVisible();
  expect(cuerpoEnviado?.detalles).toBe('Obra nueva');
  expect(cuerpoEnviado?.proyecto).toBe('Alimentador Sur');
  expect(cuerpoEnviado?.nombreSolicitante).toBe('María Loor');
  expect(cuerpoEnviado?.elementos).toEqual([
    { categoria: 'poste', subcategoria: '12m,madera', cantidad: 2 },
    { categoria: 'pozo', subcategoria: 'tapa_metal', cantidad: 1 },
  ]);

  // Al registrarla, el formulario vuelve a tener un solo elemento.
  await expect(linea(page, 2)).toHaveCount(0);
});

test('no se envía sin el nombre del proyecto ni el del solicitante', async ({ page }) => {
  await abrirFormulario(page);
  const primero = linea(page, 1);
  await primero.locator('label', { hasText: 'Categoría' }).locator('select').selectOption('pozo');
  await primero.locator('label', { hasText: 'Tapa' }).locator('select').selectOption('tapa_metal');
  await primero.getByLabel('Cantidad').fill('1');
  await page.getByLabel('Motivo', { exact: true }).fill('Obra nueva');

  await page.getByRole('button', { name: 'Enviar solicitud' }).click();
  await expect(page.getByText('Escribe el nombre del proyecto.')).toBeVisible();

  await page.getByLabel('Nombre del proyecto').fill('Alimentador Sur');
  await page.getByRole('button', { name: 'Enviar solicitud' }).click();
  await expect(page.getByText('Escribe el nombre del solicitante.')).toBeVisible();
  expect(cuerpoEnviado).toBeNull();
});
