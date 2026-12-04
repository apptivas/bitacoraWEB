import { expect, test, type Page } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';
import { acercarAlZoom } from './zoom-mapa';

// Al marcar el área en el mapa principal desde el formulario de solicitud, lo que ya se había escrito no se pierde y
// el mapa ofrece un botón para seguir con la solicitud.
async function prepararInicio(page: Page) {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: {} }));
  await page.route(/\/mapa\/simbologia-personal$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.goto('http://localhost:5173/');
  await expect(page.locator('[data-listo="true"]')).toBeAttached();
}

async function abrirFormulario(page: Page) {
  await page.getByRole('button', { name: 'SOLICITUDES' }).click();
  await page.getByText('Solicitar elementos', { exact: true }).click();
}

async function llenarFormulario(page: Page) {
  await page.getByLabel('Nombre del proyecto').fill('Alimentador Sur');
  await page.getByLabel('Nombre del solicitante').fill('María Loor');
  await page.locator('label', { hasText: 'Categoría' }).locator('select').selectOption('pozo');
  await page.locator('label', { hasText: 'Tapa' }).locator('select').selectOption('tapa_metal');
  await page.getByLabel('Cantidad', { exact: true }).fill('4');
  await page.getByLabel('Motivo', { exact: true }).fill('Obra nueva');
}

async function marcarArea(page: Page) {
  const mapa = page.getByRole('application', { name: 'Mapa de Galápagos' });
  await expect(page.locator('[data-listo="true"]')).toBeAttached();
  await acercarAlZoom(page);
  await page.getByRole('toolbar', { name: 'Marcar área de trabajo' }).getByRole('button', { name: 'Marcar', exact: true }).click();
  const caja = (await mapa.boundingBox())!;
  for (const [x, y] of [[0.3, 0.3], [0.6, 0.3], [0.45, 0.6]]) {
    await mapa.click({ position: { x: caja.width * x, y: caja.height * y } });
    await page.waitForTimeout(250);
  }
}

async function comprobarFormularioConservado(page: Page) {
  await expect(page.getByLabel('Nombre del proyecto')).toHaveValue('Alimentador Sur');
  await expect(page.getByLabel('Nombre del solicitante')).toHaveValue('María Loor');
  await expect(page.getByLabel('Cantidad', { exact: true })).toHaveValue('4');
  await expect(page.getByPlaceholder('Explica por qué se solicitan estos materiales')).toHaveValue('Obra nueva');
  await expect(page.locator('label', { hasText: 'Categoría' }).locator('select')).toHaveValue('pozo');
  await expect(page.getByText('Área marcada en el mapa principal: 3 puntos.')).toBeVisible();
}

test('tras marcar el área aparece Seguir con la solicitud y el formulario conserva lo escrito', async ({ page }) => {
  await prepararInicio(page);
  await abrirFormulario(page);
  await llenarFormulario(page);
  await page.getByRole('button', { name: 'Marcar el área en el mapa principal' }).click();

  // Sin área marcada todavía, no hay botón para seguir.
  const seguir = page.getByRole('button', { name: 'Seguir con la solicitud' });
  await expect(seguir).toHaveCount(0);

  await marcarArea(page);
  await expect(seguir).toBeVisible();
  await seguir.click();

  await comprobarFormularioConservado(page);
  // En el mapa ya no queda el botón una vez de vuelta en el formulario.
  await expect(seguir).toHaveCount(0);
});

test('el botón Solicitar del mapa también conserva lo escrito en el formulario', async ({ page }) => {
  await prepararInicio(page);
  await abrirFormulario(page);
  await llenarFormulario(page);
  await page.getByRole('button', { name: 'Marcar el área en el mapa principal' }).click();
  await marcarArea(page);

  await page.getByRole('toolbar', { name: 'Marcar área de trabajo' }).getByRole('button', { name: 'Solicitar' }).click();
  await comprobarFormularioConservado(page);
});

test('al mapa desde el menú, sin una solicitud en curso, no aparece Seguir con la solicitud', async ({ page }) => {
  await prepararInicio(page);
  await marcarArea(page);
  await expect(page.getByRole('toolbar', { name: 'Marcar área de trabajo' })).toHaveAttribute('data-puntos', '3');
  await expect(page.getByRole('button', { name: 'Seguir con la solicitud' })).toHaveCount(0);
});
