import { expect, test } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// El administrador busca un código serial en el historial del sistema. Se simula la API.
const filas = [
  { id: 1, numero: 'SOL-0005', codigo: 'EEPG2062', cantidad: 1, categoria: 'transformador', subcategoria: 'trifasico', solicitante: 'a@elecgalapagos.com.ec', puedeEliminar: false, detalles: 'Reemplazo', ubicacion: null, creadoEn: '2026-11-27T10:00:00Z' },
  { id: 2, numero: 'SOL-0005', codigo: 'EEPG2063', cantidad: 1, categoria: 'transformador', subcategoria: 'trifasico', solicitante: 'a@elecgalapagos.com.ec', puedeEliminar: true, detalles: 'Reemplazo', ubicacion: null, creadoEn: '2026-11-27T10:00:00Z' },
];

test('el administrador busca un código serial en el historial del sistema', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'bitacorasistema572@gmail.com', rol: 'admin' } }));
  await page.route(/\/solicitudes\/todas(\?.*)?$/, (ruta) => ruta.fulfill({ json: filas }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));

  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'CONSULTAS' }).click();
  await page.getByText('Historial de solicitudes', { exact: true }).click();

  // Las dos unidades forman una sola solicitud: los códigos aparecen al abrir el detalle.
  await expect(page.getByRole('cell', { name: 'SOL-0005' })).toHaveCount(1);
  await expect(page.getByText('EEPG2062')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver a detalle' }).click();
  await expect(page.getByText('EEPG2062')).toBeVisible();
  await expect(page.getByText('EEPG2063')).toBeVisible();

  // Al buscar, el detalle se abre solo y queda únicamente la unidad que coincide.
  await page.getByRole('button', { name: 'Ocultar detalle' }).click();
  await page.getByLabel('Buscar por código serial').fill('2063');
  await expect(page.getByText('EEPG2063')).toBeVisible();
  await expect(page.getByText('EEPG2062')).toHaveCount(0);
});
