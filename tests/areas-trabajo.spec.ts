import { expect, test } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// Consultas → Visualizar áreas de trabajo: cada área se dibuja y, al hacer clic, abre su panel con el número de solicitud.
test('visualiza las áreas de trabajo y muestra el panel de una área', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes\/areas$/, (ruta) =>
    ruta.fulfill({
      json: [
        {
          numero: 'SOL-0001', categoria: 'Postes', subcategoria: '12 m · Madera', unidades: 2, detalles: 'Reemplazo',
          isla: 'Isabela', destino: 'Puerto Villamil', creadoEn: '2026-11-30T10:00:00Z',
          poligono: [[-0.74, -90.31], [-0.741, -90.31], [-0.741, -90.312]],
        },
      ],
    }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: {} }));

  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'CONSULTAS' }).click();
  await page.getByText('Visualizar áreas de trabajo', { exact: true }).click();

  const area = page.locator('path.leaflet-interactive').first();
  await expect(area).toBeAttached();
  await area.click({ force: true });

  // El número de la solicitud se ve sobre el área, sin necesidad de acercar el mapa.
  await expect(page.locator('.leaflet-tooltip', { hasText: 'SOL-0001' })).toBeVisible();

  const panel = page.getByRole('complementary', { name: 'Detalles del área de trabajo' });
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('SOL-0001');
  await expect(panel).toContainText('Puerto Villamil');
});
