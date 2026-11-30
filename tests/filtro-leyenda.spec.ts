import { expect, test } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// En la leyenda, desmarcar un tipo lo oculta: la petición de la imagen del mapa lo indica.
test('desmarcar un tipo en la leyenda lo oculta en la imagen del mapa', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) => ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [{ id: 11, nombre: 'Poste', geometria: 'punto' }] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) =>
    ruta.fulfill({
      json: {
        11: {
          campo: 'SUBTIPO',
          escalaMinima: 0,
          leyenda: [{ valor: '6', etiqueta: 'Poste Madera', simbolo: { tipo: 'punto', color: 'rgba(0,0,0,1)', radio: 4 } }],
          porDefecto: { tipo: 'punto', color: 'rgba(0,0,0,1)', radio: 4 },
          porValor: {},
        },
      },
    }));
  await page.route(/\/mapa\/simbologia-personal$/, (ruta) => ruta.fulfill({ json: [] }));
  const peticiones: string[] = [];
  await page.route(/\/mapa\/imagen\?/, (ruta) => {
    peticiones.push(ruta.request().url());
    return ruta.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgo=', 'base64') });
  });

  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'Leyenda' }).click();
  const tipo = page.getByRole('region', { name: 'Leyenda del mapa' }).getByLabel('Poste Madera');
  await expect(tipo).toBeChecked();
  await tipo.uncheck();
  await expect(tipo).not.toBeChecked();
  // Al acercarse, la imagen se pide sin ese tipo.
  await page.locator('.leaflet-control-zoom-in').click();
  await page.waitForTimeout(800);
  await page.locator('.leaflet-control-zoom-in').click();
  await page.waitForTimeout(1200);
  expect(peticiones.some((u) => u.includes('ocultos='))).toBe(true);
});
