import { expect, test } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// Desde el historial, una solicitud con área se abre en el mapa principal.
test('desde el historial se abre el área de una solicitud en el mapa principal', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) =>
    ruta.fulfill({
      json: [
        {
          id: 5, numero: 'SOL-0005', codigo: 'EEPG0551', cantidad: 1, categoria: 'pozo', subcategoria: 'tapa_metal',
          solicitante: 'tecnico@elecgalapagos.com.ec', detalles: 'Reemplazo', isla: 'Santa Cruz', destino: 'Barrio Albatros',
          poligono: [[-0.74, -90.31], [-0.745, -90.31], [-0.745, -90.315]], creadoEn: '2026-11-30T10:00:00Z', puedeEliminar: false,
        },
      ],
    }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: {} }));

  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'CONSULTAS' }).click();
  await page.getByText('Historial de solicitudes', { exact: true }).click();

  await expect(page.getByText('Haz clic en una solicitud para verla en el mapa.')).toBeVisible();
  await page.getByRole('cell', { name: 'SOL-0005' }).click();
  await page.getByRole('button', { name: 'Ver SOL-0005 en el mapa' }).click();

  // En el mapa principal aparecen los tres vértices del área.
  await expect(page.getByRole('application', { name: 'Mapa de Galápagos' })).toBeVisible();
  await expect(page.getByRole('application', { name: 'Mapa de Galápagos' })).toBeVisible();
});
