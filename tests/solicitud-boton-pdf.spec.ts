import { expect, test } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// Después de solicitar aparece el mensaje de registro y el botón para descargar el PDF.
test('tras solicitar aparece el botón para descargar el comprobante', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: {} }));
  await page.route(/\/solicitudes\/numero\/SOL-0006\/comprobante$/, (ruta) =>
    ruta.fulfill({ status: 200, contentType: 'application/pdf', body: Buffer.from('%PDF-1.4\n%%EOF') }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => {
    if (ruta.request().method() === 'POST') {
      return ruta.fulfill({
        status: 201,
        json: [
          { id: 6, numero: 'SOL-0006', codigo: '143533', cantidad: 1, categoria: 'poste', subcategoria: '12m,madera', solicitante: 'tecnico@elecgalapagos.com.ec', detalles: 'Reemplazo', isla: 'Isabela', destino: 'Puerto Villamil', poligono: null, creadoEn: '2026-11-30T10:00:00Z', puedeEliminar: false },
        ],
      });
    }
    return ruta.fulfill({ json: [] });
  });

  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'SOLICITUDES' }).click();
  await page.getByText('Solicitar elementos', { exact: true }).click();

  await page.locator('label', { hasText: 'Categoría' }).locator('select').selectOption('poste');
  await page.locator('label', { hasText: 'Altura' }).locator('select').selectOption('12m');
  await page.locator('label', { hasText: 'Material' }).locator('select').selectOption('madera');
  await page.getByLabel('Cantidad', { exact: true }).fill('1');
  await page.getByLabel('Destino (dirección)', { exact: true }).fill('Puerto Villamil');
  await page.getByLabel('Motivo', { exact: true }).fill('Reemplazo');
  await page.getByRole('button', { name: 'Enviar solicitud' }).click();

  await expect(page.getByText('Tu solicitud SOL-0006 ha sido registrada.', { exact: false })).toBeVisible();
  const boton = page.getByRole('button', { name: 'Descargar comprobante PDF' });
  await expect(boton).toBeVisible();

  const descarga = page.waitForEvent('download');
  await boton.click();
  expect((await descarga).suggestedFilename()).toBe('comprobante-SOL-0006.pdf');
});
