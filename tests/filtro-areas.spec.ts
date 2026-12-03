import { expect, test, type Page } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// Consultas → Visualizar áreas de trabajo: todos ven las áreas de todo el sistema, y un filtro en la parte superior
// central filtra por fechas, por usuario, o por ambos.
const AREAS = [
  {
    numero: 'SOL-0004', categoria: 'Pozos', subcategoria: 'Tapa metálica', unidades: 1, detalles: 'Obra del tercero', proyecto: 'Proyecto D',
    creadoEn: '2026-12-02T15:00:00Z', solicitante: 'tecnico.c@elecgalapagos.com.ec', nombreSolicitante: '',
    poligono: [[-0.76, -90.33], [-0.761, -90.33], [-0.761, -90.332]],
  },
  {
    numero: 'SOL-0003', categoria: 'Postes', subcategoria: '12 m · Madera', unidades: 3, detalles: 'Segunda obra de Ana', proyecto: 'Proyecto C',
    creadoEn: '2026-12-01T15:00:00Z', solicitante: 'tecnico.a@elecgalapagos.com.ec', nombreSolicitante: 'Ana Pérez',
    poligono: [[-0.74, -90.31], [-0.741, -90.31], [-0.741, -90.312]],
  },
  {
    numero: 'SOL-0002', categoria: 'Postes', subcategoria: '12 m · Madera', unidades: 1, detalles: 'Obra de Beto', proyecto: 'Proyecto B',
    creadoEn: '2026-11-20T15:00:00Z', solicitante: 'tecnico.b@elecgalapagos.com.ec', nombreSolicitante: 'Beto Ruiz',
    poligono: [[-0.75, -90.32], [-0.751, -90.32], [-0.751, -90.322]],
  },
  {
    numero: 'SOL-0001', categoria: 'Postes', subcategoria: '12 m · Madera', unidades: 2, detalles: 'Primera obra de Ana', proyecto: 'Proyecto A',
    creadoEn: '2026-11-10T15:00:00Z', solicitante: 'tecnico.a@elecgalapagos.com.ec', nombreSolicitante: 'Ana Pérez',
    poligono: [[-0.74, -90.31], [-0.741, -90.31], [-0.741, -90.312]],
  },
];

async function abrirAreas(page: Page, rol: 'usuario' | 'admin' = 'usuario') {
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico.b@elecgalapagos.com.ec', rol } }));
  await page.route(/\/solicitudes\/areas$/, (ruta) => ruta.fulfill({ json: AREAS }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/capas$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route(/\/mapa\/simbologia$/, (ruta) => ruta.fulfill({ json: {} }));
  await page.route(/\/mapa\/simbologia-personal$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'CONSULTAS' }).click();
  await page.getByText('Visualizar áreas de trabajo', { exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Mostrando' })).toBeVisible();
}

const mapa = (page: Page) => page.getByRole('application', { name: 'Mapa de Galápagos' });
const conteo = (page: Page) => page.getByRole('status').filter({ hasText: 'Mostrando' });

// El mapa dibuja solo las áreas que cumplen el filtro.
async function esperarDibujadas(page: Page, cantidad: number) {
  await expect(mapa(page)).toHaveAttribute('data-areas-dibujadas', String(cantidad));
}

for (const rol of ['usuario', 'admin'] as const) {
  test(`el ${rol} ve todas las áreas del sistema, con el filtro en la parte superior central`, async ({ page }) => {
    await abrirAreas(page, rol);
    await expect(conteo(page)).toHaveText('Mostrando 4 de 4 áreas');
    await esperarDibujadas(page, 4);

    // El filtro está arriba y centrado respecto al mapa.
    const filtro = page.getByRole('form', { name: 'Filtrar áreas de trabajo' });
    await expect(filtro).toBeVisible();
    const cajaFiltro = (await filtro.boundingBox())!;
    const cajaMapa = (await mapa(page).boundingBox())!;
    expect(cajaFiltro.y - cajaMapa.y).toBeLessThan(40);
    expect(Math.abs(cajaFiltro.x + cajaFiltro.width / 2 - (cajaMapa.x + cajaMapa.width / 2))).toBeLessThan(10);
  });
}

test('filtra por usuario: la lista trae a cada usuario con áreas, con su nombre y correo', async ({ page }) => {
  await abrirAreas(page);
  const usuario = page.getByLabel('Usuario');
  await expect(usuario.locator('option')).toHaveText([
    'Todos los usuarios',
    'Ana Pérez (tecnico.a@elecgalapagos.com.ec)',
    'Beto Ruiz (tecnico.b@elecgalapagos.com.ec)',
    'tecnico.c@elecgalapagos.com.ec',
  ]);

  await usuario.selectOption({ label: 'Ana Pérez (tecnico.a@elecgalapagos.com.ec)' });
  await expect(conteo(page)).toHaveText('Mostrando 2 de 4 áreas');
  await esperarDibujadas(page, 2);

  await usuario.selectOption({ label: 'tecnico.c@elecgalapagos.com.ec' });
  await expect(conteo(page)).toHaveText('Mostrando 1 de 4 áreas');
  await esperarDibujadas(page, 1);

  await usuario.selectOption({ label: 'Todos los usuarios' });
  await expect(conteo(page)).toHaveText('Mostrando 4 de 4 áreas');
});

test('filtra solo por fechas: desde, hasta, o ambas, incluyendo los días indicados', async ({ page }) => {
  await abrirAreas(page);
  const desde = page.getByLabel('Desde');
  const hasta = page.getByLabel('Hasta');

  // Solo "Desde".
  await desde.fill('2026-11-15');
  await expect(conteo(page)).toHaveText('Mostrando 3 de 4 áreas');
  await esperarDibujadas(page, 3);
  // El día indicado cuenta: el 1 de diciembre trae las del 1 y el 2.
  await desde.fill('2026-12-01');
  await expect(conteo(page)).toHaveText('Mostrando 2 de 4 áreas');

  // Solo "Hasta".
  await desde.fill('');
  await hasta.fill('2026-11-30');
  await expect(conteo(page)).toHaveText('Mostrando 2 de 4 áreas');
  await hasta.fill('2026-11-10');
  await expect(conteo(page)).toHaveText('Mostrando 1 de 4 áreas');

  // Las dos fechas.
  await desde.fill('2026-11-15');
  await hasta.fill('2026-11-30');
  await expect(conteo(page)).toHaveText('Mostrando 1 de 4 áreas');
  await esperarDibujadas(page, 1);

  // Sin ningún área en el rango.
  await desde.fill('2026-01-01');
  await hasta.fill('2026-01-31');
  await expect(conteo(page)).toHaveText('Mostrando 0 de 4 áreas');
  await esperarDibujadas(page, 0);
});

test('las fechas y el usuario se pueden aplicar a la vez', async ({ page }) => {
  await abrirAreas(page);
  await page.getByLabel('Usuario').selectOption({ label: 'Ana Pérez (tecnico.a@elecgalapagos.com.ec)' });
  await page.getByLabel('Desde').fill('2026-11-15');
  // De las dos áreas de Ana, solo la de diciembre es posterior al 15 de noviembre.
  await expect(conteo(page)).toHaveText('Mostrando 1 de 4 áreas');
  await esperarDibujadas(page, 1);

  await page.getByLabel('Hasta').fill('2026-11-30');
  await expect(conteo(page)).toHaveText('Mostrando 0 de 4 áreas');

  // Cada parámetro se puede quitar por separado.
  await page.getByLabel('Hasta').fill('');
  await page.getByLabel('Desde').fill('');
  await expect(conteo(page)).toHaveText('Mostrando 2 de 4 áreas');
});

test('Limpiar filtros deja todo como estaba, y al volver a abrir la vista empieza sin filtro', async ({ page }) => {
  await abrirAreas(page);
  const limpiar = page.getByRole('button', { name: 'Limpiar filtros' });
  await expect(limpiar).toBeDisabled();

  await page.getByLabel('Desde').fill('2026-11-15');
  await page.getByLabel('Usuario').selectOption({ label: 'Beto Ruiz (tecnico.b@elecgalapagos.com.ec)' });
  await expect(conteo(page)).toHaveText('Mostrando 1 de 4 áreas');
  await expect(limpiar).toBeEnabled();
  await limpiar.click();
  await expect(conteo(page)).toHaveText('Mostrando 4 de 4 áreas');
  await expect(page.getByLabel('Desde')).toHaveValue('');
  await expect(page.getByLabel('Usuario')).toHaveValue('');
  await expect(limpiar).toBeDisabled();

  // Con un filtro puesto, salir y volver a la vista lo reinicia.
  await page.getByLabel('Hasta').fill('2026-11-15');
  await expect(conteo(page)).toHaveText('Mostrando 1 de 4 áreas');
  await page.getByRole('button', { name: 'Mapa Principal' }).click();
  await page.getByRole('button', { name: 'CONSULTAS' }).click();
  await page.getByText('Visualizar áreas de trabajo', { exact: true }).click();
  await expect(conteo(page)).toHaveText('Mostrando 4 de 4 áreas');
});

test('si "Desde" es posterior a "Hasta" se avisa y no se muestra ningún área', async ({ page }) => {
  await abrirAreas(page);
  await page.getByLabel('Desde').fill('2026-12-02');
  await page.getByLabel('Hasta').fill('2026-11-01');
  await expect(page.getByRole('alert')).toHaveText('La fecha «Desde» no puede ser posterior a «Hasta».');
  await expect(conteo(page)).toHaveText('Mostrando 0 de 4 áreas');

  await page.getByLabel('Hasta').fill('2026-12-31');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(conteo(page)).toHaveText('Mostrando 1 de 4 áreas');
});
