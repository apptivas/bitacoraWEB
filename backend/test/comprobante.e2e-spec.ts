import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { ArregloEntity } from '../src/arreglos/arreglo.entity.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { TurnstileService } from '../src/auth/turnstile.service.js';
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
import { registrarCuentaDePrueba } from './registro-prueba.js';

describe('Reporte PDF de solicitudes (e2e)', () => {
  let app: INestApplication<App>;
  let tokenA: string;
  let tokenB: string;
  let tokenAdmin: string;
  let numero: string;

  const registrar = async (correo: string) => {
    const res = await registrarCuentaDePrueba(app, correo, 'ClaveSegura1');
    return res.body.token as string;
  };

  // Descarga el cuerpo binario de la respuesta.
  const descargar = (url: string, token: string) =>
    request(app.getHttpServer())
      .get(url)
      .set('Authorization', `Bearer ${token}`)
      .buffer(true)
      .parse((respuesta, cb) => {
        const fragmentos: Buffer[] = [];
        respuesta.on('data', (f: Buffer) => fragmentos.push(f));
        respuesta.on('end', () => cb(null, Buffer.concat(fragmentos)));
      });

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
      // Sin llamar a Geomática: una imagen de un píxel basta para comprobar que el reporte se arma con el mapa.
      .overrideProvider(ImagenAreaService)
      .useValue({ generar: async () => ({ imagen: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'), ancho: 1600, alto: 1000, limites: { minLon: -90.4, maxLon: -90.2, minLat: -0.8, maxLat: -0.6 } }) })
      .overrideProvider(TurnstileService)
      .useValue(mockTurnstileService)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();

    tokenA = await registrar('tecnico.a@elecgalapagos.com.ec');
    tokenB = await registrar('tecnico.b@elecgalapagos.com.ec');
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

    // Una solicitud con tres unidades: todas comparten el número.
    const res = await request(app.getHttpServer())
      .post('/solicitudes')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        categoria: 'transformador',
        subcategoria: 'trifasico,300_kva,transformador_trifasico_en_poste',
        cantidad: 3,
        detalles: 'Reemplazo en tramo de media tensión',
        proyecto: 'Proyecto de prueba', nombreSolicitante: 'Técnico de Prueba',
      })
      .expect(201);
    numero = res.body[0].numero as string;
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  it('el solicitante descarga el reporte de su solicitud en PDF', async () => {
    const res = await descargar(`/solicitudes/numero/${numero}/comprobante`, tokenA).expect(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toContain(`reporte-${numero}.pdf`);
    expect((res.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('el administrador también puede descargarlo', async () => {
    await descargar(`/solicitudes/numero/${numero}/comprobante`, tokenAdmin).expect(200);
  });

  it('otro usuario no puede descargar una solicitud que no es suya', async () => {
    await descargar(`/solicitudes/numero/${numero}/comprobante`, tokenB).expect(403);
  });

  it('responde 404 si el número no existe y 400 si el formato no es válido', async () => {
    await descargar('/solicitudes/numero/SOL-9999/comprobante', tokenA).expect(404);
    await descargar('/solicitudes/numero/abc/comprobante', tokenA).expect(400);
  });

  it('exige sesión', async () => {
    await request(app.getHttpServer()).get(`/solicitudes/numero/${numero}/comprobante`).expect(401);
  });
});
