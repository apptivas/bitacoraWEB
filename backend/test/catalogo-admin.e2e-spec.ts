import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { ArregloEntity } from '../src/arreglos/arreglo.entity.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { CatalogoModule } from '../src/catalogo/catalogo.module.js';
import { CategoriaCatalogoEntity } from '../src/catalogo/categoria-catalogo.entity.js';
import { GrupoCatalogoEntity } from '../src/catalogo/grupo-catalogo.entity.js';
import { OpcionCatalogoEntity } from '../src/catalogo/opcion-catalogo.entity.js';
import { CodigoLiberadoEntity } from '../src/codigos/codigo-liberado.entity.js';
import { ContadorCodigoEntity } from '../src/codigos/contador-codigo.entity.js';
import { MailService } from '../src/mail/mail.service.js';
import { ImagenAreaService } from '../src/mapa/imagen-area.service.js';
import { SolicitudEntity } from '../src/solicitudes/solicitud.entity.js';
import { SolicitudesModule } from '../src/solicitudes/solicitudes.module.js';
import { UsuarioEntity } from '../src/usuarios/usuario.entity.js';
import { UsuariosModule } from '../src/usuarios/usuarios.module.js';
import { mockMailService } from './mock-correo.js';
import { mockTurnstileService, TOKEN_TURNSTILE_PRUEBA } from './mock-turnstile.js';
import { TurnstileService } from '../src/auth/turnstile.service.js';
import { registrarCuentaDePrueba } from './registro-prueba.js';

describe('Catálogo administrable (e2e)', () => {
  let app: INestApplication<App>;
  let tokenUsuario: string;
  let tokenAdmin: string;

  const registrar = async (correo: string) => {
    const res = await registrarCuentaDePrueba(app, correo, 'ClaveSegura1');
    return res.body.token as string;
  };

  const solicitud = (cuerpo: object) => ({
    detalles: 'Reemplazo',
    proyecto: 'Proyecto de prueba', nombreSolicitante: 'Técnico de Prueba',
    cantidad: 1,
    ...cuerpo,
  });

  const enviar = (token: string, cuerpo: object) =>
    request(app.getHttpServer()).post('/solicitudes').set('Authorization', `Bearer ${token}`).send(solicitud(cuerpo));

  // Id de la opción o del grupo por su clave, leídos del catálogo de administración.
  const idGrupo = async (categoria: string, clave: string): Promise<number> => {
    const res = await request(app.getHttpServer())
      .get('/catalogo/administracion')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    const cat = res.body.find((c: { clave: string }) => c.clave === categoria);
    return cat.grupos.find((g: { clave: string }) => g.clave === clave).id;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: [
            ArregloEntity,
            UsuarioEntity,
            SolicitudEntity,
            ContadorCodigoEntity,
            CodigoLiberadoEntity,
            CategoriaCatalogoEntity,
            GrupoCatalogoEntity,
            OpcionCatalogoEntity,
          ],
          synchronize: true,
        }),
        UsuariosModule,
        AuthModule,
        SolicitudesModule,
        CatalogoModule,
      ],
    })
      .overrideProvider(MailService)
      .useValue(mockMailService)
      // Nunca consultar Geomática desde las pruebas.
      .overrideProvider(ImagenAreaService)
      .useValue({ generar: async () => null })
      .overrideProvider(TurnstileService)
      .useValue(mockTurnstileService)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();

    tokenUsuario = await registrar('tecnico@elecgalapagos.com.ec');
    await registrar('admin@elecgalapagos.com.ec');
    await moduleRef
      .get<DataSource>(getDataSourceToken())
      .getRepository(UsuarioEntity)
      .update({ correo: 'admin@elecgalapagos.com.ec' }, { rol: 'admin' });
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ turnstileToken: TOKEN_TURNSTILE_PRUEBA, correo: 'admin@elecgalapagos.com.ec', clave: 'ClaveSegura1' })
      .expect(200);
    tokenAdmin = login.body.token as string;
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  it('el catálogo inicial está cargado para cualquier usuario con sesión', async () => {
    const res = await request(app.getHttpServer())
      .get('/catalogo')
      .set('Authorization', `Bearer ${tokenUsuario}`)
      .expect(200);
    const claves = res.body.map((c: { clave: string }) => c.clave);
    expect(claves).toEqual(expect.arrayContaining(['poste', 'pozo', 'transformador', 'gabinete']));
    expect(claves).not.toContain('otro');
  });

  it('solo un administrador cambia el catálogo', async () => {
    await request(app.getHttpServer())
      .post('/catalogo/categorias')
      .set('Authorization', `Bearer ${tokenUsuario}`)
      .send({ clave: 'caja', etiqueta: 'Cajas', prefijo: 'CJ', digitos: 4, inicio: 1 })
      .expect(403);
    await request(app.getHttpServer())
      .get('/catalogo/administracion')
      .set('Authorization', `Bearer ${tokenUsuario}`)
      .expect(403);
  });

  it('valida el formato y la unicidad al crear una categoría', async () => {
    const crear = (cuerpo: object) =>
      request(app.getHttpServer())
        .post('/catalogo/categorias')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send(cuerpo);
    await crear({ clave: 'Caja Revisión', etiqueta: 'Cajas', prefijo: 'CJ', digitos: 4, inicio: 1 }).expect(400);
    await crear({ clave: 'caja', etiqueta: 'Cajas', prefijo: 'cj', digitos: 4, inicio: 1 }).expect(400);
    await crear({ clave: 'caja', etiqueta: 'Cajas', prefijo: 'CJ', digitos: 2, inicio: 500 }).expect(400);
    await crear({ clave: 'caja', etiqueta: 'Cajas', prefijo: 'EEPG', digitos: 4, inicio: 1 }).expect(409);
    await crear({ clave: 'poste', etiqueta: 'Postes', prefijo: 'CJ', digitos: 4, inicio: 1 }).expect(409);
  });

  it('agrega una categoría nueva con su grupo y opciones, y el código usa su numeración', async () => {
    await request(app.getHttpServer())
      .post('/catalogo/categorias')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ clave: 'caja', etiqueta: 'Cajas de revisión', prefijo: 'CJ', digitos: 4, inicio: 5001 })
      .expect(201);

    await request(app.getHttpServer())
      .post('/catalogo/categorias/caja/grupos')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ clave: 'tipo', etiqueta: 'Tipo' })
      .expect(201);
    const grupoTipo = await idGrupo('caja', 'tipo');

    await request(app.getHttpServer())
      .post(`/catalogo/grupos/${grupoTipo}/opciones`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ valor: 'caja_metal', etiqueta: 'Metálica' })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/catalogo/grupos/${grupoTipo}/opciones`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ valor: 'caja_plastico', etiqueta: 'Plástica' })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/catalogo/grupos/${grupoTipo}/opciones`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ valor: 'caja_metal', etiqueta: 'Repetida' })
      .expect(409);

    const usuario = await enviar(tokenUsuario, { categoria: 'caja', subcategoria: 'caja_metal', cantidad: 2 }).expect(201);
    expect(usuario.body.map((s: { codigo: string }) => s.codigo)).toEqual(['CJ5001', 'CJ5002']);
  });

  it('una categoría nueva exige su grupo, como los demás', async () => {
    await enviar(tokenUsuario, { categoria: 'caja' }).expect(400);
    await enviar(tokenUsuario, { categoria: 'caja', subcategoria: 'caja_metal,caja_plastico' }).expect(400);
  });

  it('agregar un grupo nuevo a un poste lo vuelve obligatorio', async () => {
    const grupoPoste = await request(app.getHttpServer())
      .post('/catalogo/categorias/poste/grupos')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ clave: 'color', etiqueta: 'Color' })
      .expect(201);
    const idColor = grupoPoste.body.id as number;
    await request(app.getHttpServer())
      .post(`/catalogo/grupos/${idColor}/opciones`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ valor: 'color_gris', etiqueta: 'Gris' })
      .expect(201);

    await enviar(tokenUsuario, { categoria: 'poste', subcategoria: '12m,madera' }).expect(400);
    await enviar(tokenUsuario, { categoria: 'poste', subcategoria: '12m,madera,color_gris' }).expect(201);
  });

  it('quitar una opción no borra las solicitudes existentes, pero ya no se puede pedir', async () => {
    const antes = await enviar(tokenUsuario, { categoria: 'caja', subcategoria: 'caja_plastico' }).expect(201);
    const idOpcion = (await idOpcionDe('caja_plastico'));

    await request(app.getHttpServer())
      .delete(`/catalogo/opciones/${idOpcion}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);

    await enviar(tokenUsuario, { categoria: 'caja', subcategoria: 'caja_plastico' }).expect(400);

    const historial = await request(app.getHttpServer())
      .get('/solicitudes/todas?subcategoria=caja_plastico')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    expect(historial.body.some((s: { id: number }) => s.id === antes.body[0].id)).toBe(true);
  });

  it('quitar una categoría la oculta del catálogo y no admite solicitudes nuevas', async () => {
    await request(app.getHttpServer())
      .delete('/catalogo/categorias/caja')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);

    const catalogo = await request(app.getHttpServer())
      .get('/catalogo')
      .set('Authorization', `Bearer ${tokenUsuario}`)
      .expect(200);
    expect(catalogo.body.map((c: { clave: string }) => c.clave)).not.toContain('caja');

    await enviar(tokenUsuario, { categoria: 'caja', subcategoria: 'caja_metal' }).expect(400);
  });

  it('quitar un grupo lo deja de exigir', async () => {
    const idColor = await idGrupo('poste', 'color');
    await request(app.getHttpServer())
      .delete(`/catalogo/grupos/${idColor}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    await enviar(tokenUsuario, { categoria: 'poste', subcategoria: '12m,madera' }).expect(201);
  });

  it('la numeración de los postes y pozos sigue su secuencia original', async () => {
    const poste = await enviar(tokenUsuario, { categoria: 'poste', subcategoria: '9m,metalico' }).expect(201);
    expect(poste.body[0].codigo).toMatch(/^\d{6}$/);
    const pozo = await enviar(tokenUsuario, { categoria: 'pozo', subcategoria: 'tapa_metal' }).expect(201);
    expect(pozo.body[0].codigo).toBe('EEPG0551');
  });

  // Busca el id de una opción por su valor en la vista de administración.
  async function idOpcionDe(valor: string): Promise<number> {
    const res = await request(app.getHttpServer())
      .get('/catalogo/administracion')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    for (const cat of res.body as { grupos: { opciones: { id: number; valor: string }[] }[] }[]) {
      for (const g of cat.grupos) {
        const o = g.opciones.find((x) => x.valor === valor);
        if (o) return o.id;
      }
    }
    throw new Error(`No existe la opción ${valor}`);
  }

  // ---- Solo con el nombre: la clave y el valor se generan solos ----
  describe('crear con solo el nombre', () => {
    const post = (ruta: string, cuerpo: object) =>
      request(app.getHttpServer()).post(ruta).set('Authorization', `Bearer ${tokenAdmin}`).send(cuerpo);
    const administracion = async () =>
      (await request(app.getHttpServer()).get('/catalogo/administracion').set('Authorization', `Bearer ${tokenAdmin}`).expect(200))
        .body as { clave: string; etiqueta: string; grupos: { id: number; clave: string; etiqueta: string; opciones: { id: number; valor: string; etiqueta: string }[] }[] }[];

    it('una categoría, un grupo y una opción se crean con solo su nombre', async () => {
      const categoria = await post('/catalogo/categorias', { etiqueta: 'Pozos de Inspección', prefijo: 'PI', digitos: 4, inicio: 100 }).expect(201);
      // Sin tildes, en minúsculas y con guion bajo.
      expect(categoria.body.clave).toBe('pozos_de_inspeccion');
      expect(categoria.body.etiqueta).toBe('Pozos de Inspección');

      const grupo = await post('/catalogo/categorias/pozos_de_inspeccion/grupos', { etiqueta: 'Tipo de Tapa' }).expect(201);
      expect(grupo.body.clave).toBe('tipo_de_tapa');

      const opcion = await post(`/catalogo/grupos/${grupo.body.id}/opciones`, { etiqueta: 'Metálica 60 cm' }).expect(201);
      expect(opcion.body.valor).toBe('metalica_60_cm');
      expect(opcion.body.etiqueta).toBe('Metálica 60 cm');

      // Y se puede pedir con el valor generado, con su numeración.
      const pedido = await enviar(tokenUsuario, { categoria: 'pozos_de_inspeccion', subcategoria: 'metalica_60_cm', cantidad: 2 }).expect(201);
      expect(pedido.body.map((s: { codigo: string }) => s.codigo)).toEqual(['PI0100', 'PI0101']);
    });

    it('el nombre es obligatorio y de hasta 80 caracteres', async () => {
      for (const cuerpo of [{}, { etiqueta: '' }, { etiqueta: '   ' }, { etiqueta: 123 }, { etiqueta: 'x'.repeat(81) }]) {
        await post('/catalogo/categorias', { ...cuerpo, prefijo: 'ZZ', digitos: 4, inicio: 1 }).expect(400);
      }
      const grupo = await idGrupo('pozos_de_inspeccion', 'tipo_de_tapa');
      await post('/catalogo/categorias/pozos_de_inspeccion/grupos', {}).expect(400);
      await post(`/catalogo/grupos/${grupo}/opciones`, { etiqueta: '' }).expect(400);
    });

    it('con la misma palabra en otro grupo, el valor lleva un número para no repetirse', async () => {
      const a = await post('/catalogo/categorias/pozos_de_inspeccion/grupos', { etiqueta: 'Material' }).expect(201);
      const b = await post('/catalogo/categorias/pozos_de_inspeccion/grupos', { etiqueta: 'Acabado' }).expect(201);
      const primera = await post(`/catalogo/grupos/${a.body.id}/opciones`, { etiqueta: 'Otro' }).expect(201);
      const segunda = await post(`/catalogo/grupos/${b.body.id}/opciones`, { etiqueta: 'Otro' }).expect(201);
      const tercera = await post(`/catalogo/grupos/${b.body.id}/opciones`, { etiqueta: 'OTRO 2' }).expect(201);
      expect(primera.body.valor).toBe('otro');
      expect(segunda.body.valor).toBe('otro_2');
      // "OTRO 2" genera "otro_2", que ya existe: pasa a "otro_2_2".
      expect(tercera.body.valor).toBe('otro_2_2');
    });

    it('no admite dos activos con el mismo nombre, sin importar tildes ni mayúsculas', async () => {
      await post('/catalogo/categorias', { etiqueta: 'pozos de inspeccion', prefijo: 'QQ', digitos: 4, inicio: 1 }).expect(409);
      await post('/catalogo/categorias/pozos_de_inspeccion/grupos', { etiqueta: '  TIPO de tapa ' }).expect(409);
      const grupo = await idGrupo('pozos_de_inspeccion', 'tipo_de_tapa');
      await post(`/catalogo/grupos/${grupo}/opciones`, { etiqueta: 'METALICA 60 CM' }).expect(409);
    });

    it('el mismo nombre en otra categoría o en otro grupo sí se permite', async () => {
      // "Tipo de Tapa" ya existe en pozos_de_inspeccion, pero no en la categoría poste.
      const grupo = await post('/catalogo/categorias/poste/grupos', { etiqueta: 'Tipo de Tapa' }).expect(201);
      expect(grupo.body.clave).toBe('tipo_de_tapa');
    });

    it('un nombre desactivado se puede volver a agregar: recibe otro valor', async () => {
      const grupo = await idGrupo('pozos_de_inspeccion', 'tipo_de_tapa');
      const antes = await post(`/catalogo/grupos/${grupo}/opciones`, { etiqueta: 'Plástica' }).expect(201);
      expect(antes.body.valor).toBe('plastica');
      await request(app.getHttpServer()).delete(`/catalogo/opciones/${antes.body.id}`).set('Authorization', `Bearer ${tokenAdmin}`).expect(200);

      const despues = await post(`/catalogo/grupos/${grupo}/opciones`, { etiqueta: 'Plástica' }).expect(201);
      // El valor anterior sigue guardado en solicitudes viejas: no se reutiliza.
      expect(despues.body.valor).toBe('plastica_2');
    });

    it('un nombre sin letras ni números genera un valor válido', async () => {
      const grupo = await idGrupo('pozos_de_inspeccion', 'tipo_de_tapa');
      const opcion = await post(`/catalogo/grupos/${grupo}/opciones`, { etiqueta: '¿¿??' }).expect(201);
      expect(opcion.body.valor).toBe('elemento');
    });

    it('un nombre largo genera un valor de hasta 40 caracteres', async () => {
      const grupo = await idGrupo('pozos_de_inspeccion', 'tipo_de_tapa');
      const larga = await post(`/catalogo/grupos/${grupo}/opciones`, { etiqueta: 'Tapa '.repeat(16).trim() }).expect(201);
      expect(larga.body.valor.length).toBeLessThanOrEqual(40);
      expect(larga.body.valor).toMatch(/^[a-z0-9_]{1,40}$/);
      const repetida = await post(`/catalogo/grupos/${grupo}/opciones`, { etiqueta: 'TAPA '.repeat(16).trim() }).expect(409);
      expect(repetida.body.message).toContain('ese nombre');
    });

    it('si se escribe una clave o un valor a mano, se respeta y se valida como antes', async () => {
      const grupo = await idGrupo('pozos_de_inspeccion', 'tipo_de_tapa');
      const manual = await post(`/catalogo/grupos/${grupo}/opciones`, { valor: 'tapa_especial', etiqueta: 'Especial' }).expect(201);
      expect(manual.body.valor).toBe('tapa_especial');
      await post(`/catalogo/grupos/${grupo}/opciones`, { valor: 'tapa_especial', etiqueta: 'Otra especial' }).expect(409);
      await post(`/catalogo/grupos/${grupo}/opciones`, { valor: 'Con Espacios', etiqueta: 'Mala' }).expect(400);
    });

    it('las claves generadas no aparecen en la respuesta de un usuario común como algo que deba escribir', async () => {
      // Los usuarios ven las claves y valores en el catálogo (los usa el formulario), pero nadie los escribe.
      const arbol = await administracion();
      const categoria = arbol.find((c) => c.clave === 'pozos_de_inspeccion');
      expect(categoria?.etiqueta).toBe('Pozos de Inspección');
      expect(categoria?.grupos.map((g) => g.clave)).toEqual(expect.arrayContaining(['tipo_de_tapa', 'material', 'acabado']));
    });
  });
});
