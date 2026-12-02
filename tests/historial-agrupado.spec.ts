import { expect, test } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// En el historial, cada solicitud es una sola fila con el resumen de sus elementos; "Ver a detalle" muestra cada unidad.
const base = { solicitante: 'tecnico@elecgalapagos.com.ec', puedeEliminar: false, detalles: 'Obra nueva', poligono: null, cantidad: 1 };
const filas = [
  { ...base, id: 10, numero: 'SOL-0010', codigo: '143533', categoria: 'poste', subcategoria: '12m,madera', creadoEn: '2026-12-02T10:00:00Z' },
  { ...base, id: 11, numero: 'SOL-0010', codigo: '143534', categoria: 'poste', subcategoria: '12m,madera', creadoEn: '2026-12-02T10:00:00Z' },
  { ...base, id: 12, numero: 'SOL-0010', codigo: 'EEPG0551', categoria: 'pozo', subcategoria: 'tapa_metal', creadoEn: '2026-12-02T10:00:00Z' },
  { ...base, id: 6, numero: 'SOL-0006', codigo: 'EEPG0552', categoria: 'pozo', subcategoria: 'tapa_metal', detalles: 'Reposición', creadoEn: '2026-11-28T10:00:00Z' },
];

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

test('una solicitud con varios tipos es una sola fila con el resumen de sus elementos', async ({ page }) => {
  // Cuatro unidades, pero solo dos solicitudes.
  await expect(page.getByRole('cell', { name: 'SOL-0010' })).toHaveCount(1);
  await expect(page.getByRole('cell', { name: 'SOL-0006' })).toHaveCount(1);

  const fila = page.getByRole('row').filter({ hasText: 'SOL-0010' });
  await expect(fila).toContainText('Postes · 12 m · Madera × 2');
  await expect(fila).toContainText('Pozos · Tapa de metal × 1');
  // Cantidad total de la solicitud.
  await expect(fila.getByRole('cell', { name: '3', exact: true })).toBeVisible();

  // Los códigos de cada unidad no se muestran hasta abrir el detalle.
  await expect(page.getByText('143533')).toHaveCount(0);
});

test('"Ver a detalle" despliega las unidades con su código y "Ocultar detalle" las oculta', async ({ page }) => {
  const fila = page.getByRole('row').filter({ hasText: 'SOL-0010' });
  await fila.getByRole('button', { name: 'Ver a detalle' }).click();

  await expect(fila.getByRole('button', { name: 'Ocultar detalle' })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('143533')).toBeVisible();
  await expect(page.getByText('143534')).toBeVisible();
  await expect(page.getByText('EEPG0551')).toBeVisible();
  // El detalle de una solicitud no abre el de las demás.
  await expect(page.getByText('EEPG0552')).toHaveCount(0);

  await fila.getByRole('button', { name: 'Ocultar detalle' }).click();
  await expect(page.getByText('143533')).toHaveCount(0);
});

test('hay un solo botón de reporte por solicitud', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Descargar PDF' })).toHaveCount(2);
});
