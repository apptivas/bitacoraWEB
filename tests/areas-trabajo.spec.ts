import { expect, test } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// Consultas → Visualizar áreas de trabajo: cada área se dibuja y, al hacer clic, abre su panel con el número de solicitud y el solicitante.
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
          creadoEn: '2026-11-30T10:00:00Z',
          solicitante: 'tecnico.a@elecgalapagos.com.ec', nombreSolicitante: 'Ana Pérez',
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

  // El mapa centra las áreas: un clic en el centro abre el panel del área.
  const mapa = page.getByRole('application', { name: 'Mapa de Galápagos' });
  await expect(mapa).toBeVisible();
  await expect(page.locator('[data-listo="true"]')).toBeAttached();
  const caja = (await mapa.boundingBox())!;
  const panel = page.getByRole('complementary', { name: 'Detalles del área de trabajo' });
  // El encuadre de las áreas es una animación: se repite el clic hasta que el panel aparece.
  for (let intento = 0; intento < 6 && !(await panel.isVisible()); intento++) {
    await page.waitForTimeout(1200);
    await mapa.click({ position: { x: caja.width / 2, y: caja.height / 2 } });
    await page.waitForTimeout(300);
  }
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('SOL-0001');
  await expect(panel).toContainText('Reemplazo');
  // Todos los usuarios ven quién solicitó el área.
  await expect(panel).toContainText('Ana Pérez (tecnico.a@elecgalapagos.com.ec)');
});
