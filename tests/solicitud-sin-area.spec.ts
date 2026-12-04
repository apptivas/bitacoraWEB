import { expect, test, type Page } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// El área de trabajo es opcional: la solicitud se puede enviar sin marcarla. Con menos de 3 puntos tampoco forma un
// área, así que se envía sin ella (el servidor rechazaría un área de 1 o 2 puntos).
async function abrirFormulario(page: Page) {
  const enviados: { poligono: unknown }[] = [];
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: {} }));
  await page.route(/\/mapa\/simbologia-personal$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => {
    if (ruta.request().method() === 'POST') {
      enviados.push(ruta.request().postDataJSON());
      return ruta.fulfill({
        status: 201,
        json: [{ id: 10, numero: 'SOL-0010', codigo: 'EEPG0551', cantidad: 1, categoria: 'pozo', subcategoria: 'tapa_metal',
          solicitante: 'tecnico@elecgalapagos.com.ec', detalles: 'Obra nueva', poligono: null, creadoEn: '2026-12-02T10:00:00Z', puedeEliminar: false }],
      });
    }
    return ruta.fulfill({ json: [] });
  });
  await page.goto('http://localhost:5173/');
  await expect(page.locator('[data-listo="true"]')).toBeAttached();
  await page.getByRole('button', { name: 'SOLICITUDES' }).click();
  await page.getByText('Solicitar elementos', { exact: true }).click();
  return enviados;
}

async function llenar(page: Page) {
  await page.getByLabel('Nombre del proyecto').fill('Alimentador Sur');
  await page.getByLabel('Nombre del solicitante').fill('María Loor');
  await page.locator('label', { hasText: 'Categoría' }).locator('select').selectOption('pozo');
  await page.locator('label', { hasText: 'Tapa' }).locator('select').selectOption('tapa_metal');
  await page.getByLabel('Motivo', { exact: true }).fill('Obra nueva');
}

test('se puede enviar la solicitud sin marcar un área', async ({ page }) => {
  const enviados = await abrirFormulario(page);
  await expect(page.getByText('El área de trabajo es opcional: puedes enviar la solicitud sin marcarla.')).toBeVisible();
  await llenar(page);
  await page.getByRole('button', { name: 'Enviar solicitud' }).click();

  await expect(page.getByText('SOL-0010').first()).toBeVisible();
  expect(enviados).toHaveLength(1);
  expect(enviados[0].poligono).toBeNull();
});

test('con solo 2 puntos marcados avisa y envía la solicitud sin área', async ({ page }) => {
  const enviados = await abrirFormulario(page);
  await page.getByRole('button', { name: 'Marcar el área en el mapa principal' }).click();
  // Se marcan 2 puntos en el mapa (el zoom 16 es el mínimo para marcar).
  const { acercarAlZoom } = await import('./zoom-mapa');
  await acercarAlZoom(page);
  await page.getByRole('toolbar', { name: 'Marcar área de trabajo' }).getByRole('button', { name: 'Marcar', exact: true }).click();
  const mapa = page.getByRole('application', { name: 'Mapa de Galápagos' });
  const caja = (await mapa.boundingBox())!;
  for (const [x, y] of [[0.3, 0.3], [0.6, 0.3]]) {
    await mapa.click({ position: { x: caja.width * x, y: caja.height * y } });
    await page.waitForTimeout(250);
  }
  await expect(page.getByRole('toolbar', { name: 'Marcar área de trabajo' })).toHaveAttribute('data-puntos', '2');

  // Se vuelve al formulario por el menú (el botón Solicitar del mapa exige 3 puntos).
  await page.getByRole('button', { name: 'SOLICITUDES' }).click();
  await page.getByText('Solicitar elementos', { exact: true }).click();
  await expect(page.getByText('Marcaste 2 puntos: hacen falta al menos 3 para formar un área.')).toBeVisible();
  await llenar(page);
  await page.getByRole('button', { name: 'Enviar solicitud' }).click();

  await expect(page.getByText('SOL-0010').first()).toBeVisible();
  expect(enviados).toHaveLength(1);
  expect(enviados[0].poligono).toBeNull();
});
