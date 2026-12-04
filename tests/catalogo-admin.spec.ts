import { expect, test } from '@playwright/test';
import { simularCatalogo } from './catalogo-simulado';

// El administrador ve la pantalla de catálogo dentro de ADMINISTRACIÓN, con sus formularios de alta.
test('el administrador gestiona el catálogo desde ADMINISTRACIÓN', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'bitacorasistema572@gmail.com', rol: 'admin' } }));
  await page.route(/\/catalogo\/administracion$/, (ruta) =>
    ruta.fulfill({ json: [{ clave: 'poste', etiqueta: 'Postes', prefijo: '', digitos: 6, inicio: 143533, activa: true, grupos: [] }] }));

  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'ADMINISTRACIÓN' }).click();
  await page.getByText('Catálogo de materiales', { exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Catálogo de materiales' })).toBeVisible();
  await expect(page.getByText('Postes', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Agregar categoría' })).toBeVisible();
});

// Un usuario común no ve la opción de catálogo en su menú.
test('un usuario común no ve la administración del catálogo', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'tecnico@elecgalapagos.com.ec', rol: 'usuario' } }));
  await page.route(/\/solicitudes(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));

  await page.goto('http://localhost:5173/');
  await expect(page.getByRole('button', { name: 'ADMINISTRACIÓN' })).toHaveCount(0);
});

// Al agregar categorías, grupos y opciones solo se escribe el nombre: el sistema genera la clave y el valor.
test('el administrador agrega una categoría, un grupo y una opción escribiendo solo el nombre', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'bitacorasistema572@gmail.com', rol: 'admin' } }));
  const catalogo = [
    {
      clave: 'poste', etiqueta: 'Postes', prefijo: '', digitos: 6, inicio: 143533, activa: true,
      grupos: [{ id: 7, clave: 'altura', etiqueta: 'Altura', activo: true, opciones: [{ id: 70, valor: '12m', etiqueta: '12 m', activa: true }] }],
    },
  ];
  await page.route(/\/catalogo\/administracion$/, (ruta) => ruta.fulfill({ json: catalogo }));
  const enviados: { ruta: string; cuerpo: Record<string, unknown> }[] = [];
  await page.route(/\/catalogo\/(categorias|grupos)(\/[^/]+)*$/, (ruta) => {
    if (ruta.request().method() !== 'POST') return ruta.fallback();
    enviados.push({ ruta: new URL(ruta.request().url()).pathname, cuerpo: ruta.request().postDataJSON() });
    return ruta.fulfill({ status: 201, json: { id: 99 } });
  });

  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'ADMINISTRACIÓN' }).click();
  await page.getByText('Catálogo de materiales', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Catálogo de materiales' })).toBeVisible();

  // La lista muestra solo nombres: ni la clave de la categoría ni la del grupo ni el valor de la opción.
  await expect(page.locator('.catalogo-grupo span', { hasText: 'Altura' })).toBeVisible();
  await expect(page.getByText('12 m')).toBeVisible();
  await expect(page.getByText('clave poste')).toHaveCount(0);
  await expect(page.getByText('(altura)')).toHaveCount(0);
  await expect(page.getByText('(12m)')).toHaveCount(0);

  // Los formularios no piden clave ni valor.
  await expect(page.getByLabel('Clave', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Clave del grupo')).toHaveCount(0);
  await expect(page.getByLabel('Valor', { exact: true })).toHaveCount(0);

  // Categoría: nombre y numeración.
  const formularioCategoria = page.locator('form', { hasText: 'Agregar categoría' });
  await formularioCategoria.getByLabel('Nombre', { exact: true }).fill('Cajas de revisión');
  await formularioCategoria.getByLabel('Prefijo').fill('CJ');
  await page.getByRole('button', { name: 'Agregar categoría' }).click();
  await expect.poll(() => enviados.length).toBe(1);
  expect(enviados[0]).toEqual({ ruta: '/catalogo/categorias', cuerpo: { etiqueta: 'Cajas de revisión', prefijo: 'CJ', digitos: 4, inicio: 1 } });

  // Grupo: solo el nombre.
  await page.getByLabel('Nombre del grupo').fill('Tipo de tapa');
  await page.getByRole('button', { name: 'Agregar grupo' }).click();
  await expect.poll(() => enviados.length).toBe(2);
  expect(enviados[1]).toEqual({ ruta: '/catalogo/categorias/poste/grupos', cuerpo: { etiqueta: 'Tipo de tapa' } });

  // Opción: solo el nombre.
  await page.locator('form.catalogo-opcion-form').getByLabel('Nombre', { exact: true }).fill('Metálica 60 cm');
  await page.getByRole('button', { name: 'Agregar opción' }).click();
  await expect.poll(() => enviados.length).toBe(3);
  expect(enviados[2]).toEqual({ ruta: '/catalogo/grupos/7/opciones', cuerpo: { etiqueta: 'Metálica 60 cm' } });
});

test('los campos de nombre limitan su largo a 80 caracteres', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bitacora.token', 'token-simulado'));
  await simularCatalogo(page);
  await page.route(/\/auth\/perfil$/, (ruta) =>
    ruta.fulfill({ json: { correo: 'bitacorasistema572@gmail.com', rol: 'admin' } }));
  await page.route(/\/catalogo\/administracion$/, (ruta) =>
    ruta.fulfill({
      json: [{
        clave: 'poste', etiqueta: 'Postes', prefijo: '', digitos: 6, inicio: 143533, activa: true,
        grupos: [{ id: 7, clave: 'altura', etiqueta: 'Altura', activo: true, opciones: [] }],
      }],
    }));
  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: 'ADMINISTRACIÓN' }).click();
  await page.getByText('Catálogo de materiales', { exact: true }).click();
  await expect(page.getByLabel('Nombre del grupo')).toHaveAttribute('maxlength', '80');
  await expect(page.locator('form', { hasText: 'Agregar categoría' }).getByLabel('Nombre', { exact: true })).toHaveAttribute('maxlength', '80');
});
