import { expect, test } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// El historial muestra 10 solicitudes por página y trae botones para pasar de página.
const base = { solicitante: 'tecnico@elecgalapagos.com.ec', puedeEliminar: false, detalles: 'Obra nueva', poligono: null, cantidad: 1 };
// 25 solicitudes de la más reciente (SOL-0025) a la más antigua (SOL-0001).
const filas = Array.from({ length: 25 }, (_, i) => {
  const n = 25 - i;
  return { ...base, id: n, numero: `SOL-${String(n).padStart(4, '0')}`, codigo: `EEPG${String(n).padStart(4, '0')}`, categoria: 'pozo', subcategoria: 'tapa_metal', creadoEn: '2026-12-02T10:00:00Z' };
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: filas }));
  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'CONSULTAS' }).click();
  await page.getByText('Historial de solicitudes', { exact: true }).click();
});

test('al abrir el historial se muestran solo las primeras 10 solicitudes', async ({ page }) => {
  await expect(page.getByRole('cell', { name: /^SOL-/ })).toHaveCount(10);
  await expect(page.getByRole('cell', { name: 'SOL-0025' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'SOL-0016' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'SOL-0015' })).toHaveCount(0);

  const paginacion = page.getByRole('navigation', { name: 'Paginación de mis solicitudes' });
  await expect(paginacion).toContainText('Mostrando 1–10 de 25 solicitudes');
  await expect(paginacion.getByRole('button', { name: 'Anterior' })).toBeDisabled();
  await expect(paginacion.getByRole('button', { name: 'Página 1' })).toHaveAttribute('aria-current', 'page');
});

test('Siguiente, Anterior y los números cambian de página', async ({ page }) => {
  const paginacion = page.getByRole('navigation', { name: 'Paginación de mis solicitudes' });
  await paginacion.getByRole('button', { name: 'Siguiente' }).click();
  await expect(paginacion).toContainText('Mostrando 11–20 de 25 solicitudes');
  await expect(page.getByRole('cell', { name: /^SOL-/ })).toHaveCount(10);
  await expect(page.getByRole('cell', { name: 'SOL-0015' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'SOL-0025' })).toHaveCount(0);

  // La última página tiene las 5 restantes y no deja pasar más.
  await paginacion.getByRole('button', { name: 'Página 3' }).click();
  await expect(paginacion).toContainText('Mostrando 21–25 de 25 solicitudes');
  await expect(page.getByRole('cell', { name: /^SOL-/ })).toHaveCount(5);
  await expect(paginacion.getByRole('button', { name: 'Siguiente' })).toBeDisabled();

  await paginacion.getByRole('button', { name: 'Anterior' }).click();
  await expect(paginacion).toContainText('Mostrando 11–20 de 25 solicitudes');
});

test('con 10 solicitudes o menos no hay botones de página, solo el resumen', async ({ page }) => {
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: filas.slice(0, 4) }));
  await page.reload();
  await page.getByRole('button', { name: 'CONSULTAS' }).click();
  await page.getByText('Historial de solicitudes', { exact: true }).click();
  const paginacion = page.getByRole('navigation', { name: 'Paginación de mis solicitudes' });
  await expect(paginacion).toContainText('Mostrando 1–4 de 4 solicitudes');
  await expect(paginacion.getByRole('button')).toHaveCount(0);
});
