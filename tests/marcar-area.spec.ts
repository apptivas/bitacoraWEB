import { expect, test, type Page } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';
import { acercarAlZoom } from './zoom-mapa';

// Desde el mapa principal se marca el área de trabajo, y el formulario de solicitud la muestra en un minimapa.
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

async function marcarPuntos(page: Page, puntos: [number, number][]) {
  const mapa = page.getByRole('application', { name: 'Mapa de Galápagos' });
  const caja = (await mapa.boundingBox())!;
  for (const [x, y] of puntos) {
    await mapa.click({ position: { x: caja.width * x, y: caja.height * y } });
    await page.waitForTimeout(250);
  }
}

const TRES: [number, number][] = [[0.3, 0.3], [0.6, 0.3], [0.45, 0.6]];

test('en el mapa principal se marca el área con los botones y se corrige', async ({ page }) => {
  await prepararInicio(page);
  const herramientas = page.getByRole('toolbar', { name: 'Marcar área de trabajo' });
  await expect(herramientas.getByRole('button', { name: 'Solicitar' })).toBeDisabled();
  await expect(herramientas.getByRole('button', { name: 'Deshacer', exact: true })).toBeDisabled();

  // Sin pulsar el marcador, los clics no agregan puntos.
  await marcarPuntos(page, [[0.5, 0.5]]);
  await expect(herramientas).toHaveAttribute('data-puntos', '0');

  await acercarAlZoom(page);

  await herramientas.getByRole('button', { name: 'Marcar', exact: true }).click();
  await marcarPuntos(page, TRES);
  await expect(herramientas).toHaveAttribute('data-puntos', '3');
  await expect(herramientas.getByRole('button', { name: 'Solicitar' })).toBeEnabled();

  // Con el polígono ya formado, se sigue agregando puntos.
  await marcarPuntos(page, [[0.7, 0.6]]);
  await expect(herramientas).toHaveAttribute('data-puntos', '4');

  await herramientas.getByRole('button', { name: 'Deshacer', exact: true }).click();
  await expect(herramientas).toHaveAttribute('data-puntos', '3');
  await acercarAlZoom(page);
  await herramientas.getByRole('button', { name: 'Marcar', exact: true }).click();
  await expect(herramientas).toHaveAttribute('data-puntos', '3');

  await herramientas.getByRole('button', { name: 'Borrar', exact: true }).click();
  await expect(herramientas).toHaveAttribute('data-puntos', '0');
  await expect(herramientas.getByRole('button', { name: 'Solicitar' })).toBeDisabled();
});

test('Solicitar lleva al formulario con el área ya marcada en un minimapa sin filtros', async ({ page }) => {
  await prepararInicio(page);
  await acercarAlZoom(page);
  await page.getByRole('toolbar', { name: 'Marcar área de trabajo' }).getByRole('button', { name: 'Marcar', exact: true }).click();
  await marcarPuntos(page, TRES);
  await page.getByRole('button', { name: 'Solicitar', exact: true }).click();

  await expect(page.getByText('Área marcada en el mapa principal: 3 puntos.')).toBeVisible();
  await expect(page.getByRole('application', { name: 'Mapa del área de trabajo' })).toBeVisible();
  // El minimapa no tiene filtros de capas ni leyenda, ni deja marcar puntos.
  await expect(page.getByText('Capas de Geomática')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Leyenda' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Deshacer', exact: true })).toHaveCount(0);

  // El área se puede cambiar volviendo al mapa principal, donde sigue marcada.
  await page.getByRole('button', { name: 'Cambiar el área en el mapa principal' }).click();
  await expect(page.getByRole('toolbar', { name: 'Marcar área de trabajo' })).toHaveAttribute('data-puntos', '3');
});

test('sin área marcada, el formulario dice que el área es opcional e invita a marcarla', async ({ page }) => {
  await prepararInicio(page);
  await page.getByRole('button', { name: 'SOLICITUDES' }).click();
  await page.getByText('Solicitar elementos', { exact: true }).click();
  await expect(page.getByText('El área de trabajo es opcional: puedes enviar la solicitud sin marcarla.')).toBeVisible();
  await page.getByRole('button', { name: 'Marcar el área en el mapa principal' }).click();
  await expect(page.getByRole('toolbar', { name: 'Marcar área de trabajo' })).toBeVisible();
});

test('el área solo se marca desde el zoom 16: más lejos, Marcar está deshabilitado y el mapa lo explica', async ({ page }) => {
  await prepararInicio(page);
  const herramientas = page.getByRole('toolbar', { name: 'Marcar área de trabajo' });
  const marcar = herramientas.getByRole('button', { name: 'Marcar', exact: true });
  await expect(page.locator('.indicador-zoom')).toContainText('Zoom 9');
  await expect(marcar).toBeDisabled();
  await expect(page.getByText('Acerca el mapa al zoom 16 o más para marcar el área.')).toBeVisible();

  await acercarAlZoom(page, 15);
  await expect(marcar).toBeDisabled();

  await acercarAlZoom(page, 16);
  await expect(marcar).toBeEnabled();
  await expect(page.getByText('Acerca el mapa al zoom 16 o más para marcar el área.')).toHaveCount(0);
  await marcar.click();
  await expect(marcar).toHaveAttribute('aria-pressed', 'true');

  // Al alejar el mapa por debajo del zoom 16, termina el modo de marcar.
  await page.getByTitle('Alejar', { exact: true }).click();
  await expect(page.locator('.indicador-zoom')).toContainText('Zoom 15');
  await expect(marcar).toBeDisabled();
  await expect(marcar).toHaveAttribute('aria-pressed', 'false');
  await marcarPuntos(page, [[0.5, 0.5]]);
  await expect(herramientas).toHaveAttribute('data-puntos', '0');
});
