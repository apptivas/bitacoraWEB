import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { ArregloEntity } from '../src/arreglos/arreglo.entity';
import { AuthModule } from '../src/auth/auth.module';
import { CatalogoModule } from '../src/catalogo/catalogo.module';
import { CategoriaCatalogoEntity } from '../src/catalogo/categoria-catalogo.entity';
import { GrupoCatalogoEntity } from '../src/catalogo/grupo-catalogo.entity';
import { OpcionCatalogoEntity } from '../src/catalogo/opcion-catalogo.entity';
import { CodigoLiberadoEntity } from '../src/codigos/codigo-liberado.entity';
import { ContadorCodigoEntity } from '../src/codigos/contador-codigo.entity';
import { MailService } from '../src/mail/mail.service';
import { ImagenAreaService } from '../src/mapa/imagen-area.service';
import { SolicitudEntity } from '../src/solicitudes/solicitud.entity';
import { SolicitudesModule } from '../src/solicitudes/solicitudes.module';
import { UsuarioEntity } from '../src/usuarios/usuario.entity';
import { UsuariosModule } from '../src/usuarios/usuarios.module';
import { mockMailService } from './mock-correo';
import { mockTurnstileService, TOKEN_TURNSTILE_PRUEBA } from './mock-turnstile';
import { TurnstileService } from '../src/auth/turnstile.service';

describe('Catálogo administrable (e2e)', () => {
  let app: INestApplication<App>;
  let tokenUsuario: string;
  let tokenAdmin: string;

  const registrar = async (correo: string) => {
    const res = await request(app.getHttpServer())
      .post('/auth/registro')
      .send({ correo, clave: 'clave-segura-1', turnstileToken: TOKEN_TURNSTILE_PRUEBA })
      .expect(201);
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
      .send({ correo: 'admin@elecgalapagos.com.ec', clave: 'clave-segura-1' })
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
});
