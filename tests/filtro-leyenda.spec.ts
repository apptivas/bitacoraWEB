import { expect, test } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// En la leyenda, al abrir el mapa todos los tipos están marcados. Al desmarcar todos, la capa se filtra en el servicio.
test('en la leyenda, desmarcar los tipos filtra la capa en el servicio de Geomática', async ({ page }) => {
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
  const consultas: string[] = [];
  page.on('request', (peticion) => {
    if (peticion.url().includes('FeatureServer/11/query')) consultas.push(decodeURIComponent(peticion.url()));
  });

  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'Leyenda' }).click();
  const leyenda = page.getByRole('region', { name: 'Leyenda del mapa' });
  await expect(leyenda.getByLabel('Poste', { exact: true })).toBeChecked();
  const tipo = leyenda.getByLabel('Poste Madera');
  await expect(tipo).toBeChecked();
  await tipo.uncheck();

  // Con ningún tipo marcado, la consulta a Geomática no trae elementos.
  const mapa = page.getByRole('application', { name: 'Mapa de Galápagos' });
  const caja = (await mapa.boundingBox())!;
  for (let i = 0; i < 16; i++) {
    await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
    await page.mouse.wheel(0, -400);
    await page.waitForTimeout(700);
  }
  await expect.poll(() => consultas.some((u) => u.includes('1=0'))).toBe(true);
});

// Las redes tienen una entrada "Sin alimentador" para los tramos que el servicio no colorea. Marcarla sola pide al
// servicio los tramos con el alimentador vacío o con uno que no está en la leyenda.
test('la leyenda de las redes tiene "Sin alimentador" y su filtro pide los tramos sin alimentador', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) => ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [{ id: 6, nombre: 'Tramo BT Aereo', geometria: 'linea' }] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) =>
    ruta.fulfill({
      json: {
        6: {
          campo: 'ALIMENTADORID',
          escalaMinima: 1500,
          leyenda: [
            { valor: '19SCB10T01', etiqueta: 'Alimentador 19SCB10T01', simbolo: { tipo: 'linea', color: 'rgba(0,128,0,1)', grosor: 1 } },
            { valor: '__sin_alimentador__', etiqueta: 'Sin alimentador', simbolo: { tipo: 'linea', color: 'rgba(123,135,148,1)', grosor: 2 } },
          ],
          porDefecto: { tipo: 'linea', color: 'rgba(0,0,0,1)', grosor: 1 },
          porValor: {},
        },
      },
    }));
  await page.route(/\/mapa\/simbologia-personal$/, (ruta) => ruta.fulfill({ json: [] }));
  const consultas: string[] = [];
  page.on('request', (peticion) => {
    if (peticion.url().includes('FeatureServer/6/query')) consultas.push(decodeURIComponent(peticion.url().replace(/\+/g, ' ')));
  });

  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'Leyenda' }).click();
  const leyenda = page.getByRole('region', { name: 'Leyenda del mapa' });
  const sinAlimentador = leyenda.getByLabel('Sin alimentador');
  await expect(sinAlimentador).toBeVisible();
  await expect(sinAlimentador).toBeChecked();

  // Solo "Sin alimentador" marcado.
  await leyenda.getByLabel('Alimentador 19SCB10T01').uncheck();
  const mapa = page.getByRole('application', { name: 'Mapa de Galápagos' });
  const caja = (await mapa.boundingBox())!;
  for (let i = 0; i < 16; i++) {
    await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
    await page.mouse.wheel(0, -400);
    await page.waitForTimeout(700);
  }
  await expect
    .poll(() => consultas.some((u) => u.includes("ALIMENTADORID IS NULL OR ALIMENTADORID NOT IN ('19SCB10T01')")))
    .toBe(true);
});

// La leyenda no muestra las capas que se quitaron del sistema (punto de carga, luminarias, seccionadores, puestos de
// protección, puntos misceláneos y estructuras a nivel), aunque el servidor las enviara. Sí muestra los pozos.
test('la leyenda solo lista postes, transformadores, pozos y redes, sin las capas quitadas', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) => ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/capas$/, (ruta) =>
    ruta.fulfill({
      json: [
        { id: 0, nombre: 'Punto de Carga', geometria: 'punto' },
        { id: 1, nombre: 'Luminaria', geometria: 'punto' },
        { id: 2, nombre: 'Seccionador Cuchilla', geometria: 'punto' },
        { id: 3, nombre: 'Seccionador Fusible', geometria: 'punto' },
        { id: 4, nombre: 'Puesto Protección Dinámico', geometria: 'punto' },
        { id: 5, nombre: 'Puesto Transformación Distribución', geometria: 'punto' },
        { id: 6, nombre: 'Tramo BT Aéreo', geometria: 'linea' },
        { id: 11, nombre: 'Poste', geometria: 'punto' },
        { id: 12, nombre: 'Puntos Misceláneos', geometria: 'punto' },
        { id: 14, nombre: 'Estructura a Nivel', geometria: 'punto' },
        { id: 15, nombre: 'Estructura Subterránea', geometria: 'punto' },
      ],
    }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: {} }));
  await page.route(/\/mapa\/simbologia-personal$/, (ruta) => ruta.fulfill({ json: [] }));

  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'Leyenda' }).click();
  const leyenda = page.getByRole('region', { name: 'Leyenda del mapa' });
  for (const nombre of ['Poste', 'Puesto Transformación Distribución', 'Tramo BT Aéreo', 'Estructura Subterránea']) {
    await expect(leyenda.getByLabel(nombre, { exact: true })).toBeVisible();
  }
  for (const quitada of ['Punto de Carga', 'Luminaria', 'Seccionador Cuchilla', 'Seccionador Fusible', 'Puesto Protección Dinámico', 'Puntos Misceláneos', 'Estructura a Nivel']) {
    await expect(leyenda.getByText(quitada)).toHaveCount(0);
  }
});
