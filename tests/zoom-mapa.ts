import { expect, type Page } from '@playwright/test';

// El área de trabajo solo se marca desde el zoom 16: acerca el mapa con el botón + hasta llegar a ese zoom.
export async function acercarAlZoom(page: Page, zoom = 16) {
  for (let intento = 0; intento < 12; intento++) {
    const texto = (await page.locator('.indicador-zoom').innerText()).match(/Zoom (\d+)/);
    if (texto && Number(texto[1]) >= zoom) break;
    await page.getByTitle('Acercar', { exact: true }).click();
    await page.waitForTimeout(450);
  }
  await expect(page.locator('.indicador-zoom')).toContainText(`Zoom ${zoom}`);
}
