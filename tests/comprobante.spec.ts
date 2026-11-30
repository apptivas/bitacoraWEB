import { expect, test } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// Una solicitud de dos unidades (mismo número) y una de una sola unidad. Se simula la API.
const filas = [
  { id: 1, numero: 'SOL-0005', codigo: 'EEPG2062', cantidad: 1, categoria: 'transformador', subcategoria: 'trifasico', solicitante: 'tecnico@elecgalapagos.com.ec', puedeEliminar: false, detalles: 'Reemplazo', isla: 'Isabela', destino: 'Puerto Villamil', ubicacion: null, creadoEn: '2026-11-27T10:00:00Z' },
  { id: 2, numero: 'SOL-0005', codigo: 'EEPG2063', cantidad: 1, categoria: 'transformador', subcategoria: 'trifasico', solicitante: 'tecnico@elecgalapagos.com.ec', puedeEliminar: false, detalles: 'Reemplazo', isla: 'Isabela', destino: 'Puerto Villamil', ubicacion: null, creadoEn: '2026-11-27T10:00:00Z' },
  { id: 3, numero: 'SOL-0006', codigo: 'EEPG2064', cantidad: 1, categoria: 'pozo', subcategoria: 'tapa_metal', solicitante: 'tecnico@elecgalapagos.com.ec', puedeEliminar: false, detalles: 'Nuevo', isla: 'Santa Cruz', destino: 'Barrio Albatros', ubicacion: null, creadoEn: '2026-11-28T10:00:00Z' },
];

test('el historial ofrece el comprobante PDF una vez por número de solicitud', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: filas }));

  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'CONSULTAS' }).click();
  await page.getByText('Historial de solicitudes', { exact: true }).click();

  // Dos solicitudes distintas: un botón por número, no uno por unidad.
  await expect(page.getByRole('button', { name: 'Descargar PDF' })).toHaveCount(2);
});

test('descargar el comprobante entrega un archivo con el número de la solicitud', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: filas }));
  await page.route(/\/solicitudes\/numero\/SOL-0005\/comprobante$/, (ruta) =>
    ruta.fulfill({ status: 200, contentType: 'application/pdf', body: Buffer.from('%PDF-1.4\n%%EOF') }));

  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'CONSULTAS' }).click();
  await page.getByText('Historial de solicitudes', { exact: true }).click();

  const descarga = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar PDF' }).first().click();
  const archivo = await descarga;
  expect(archivo.suggestedFilename()).toBe('comprobante-SOL-0005.pdf');
});
