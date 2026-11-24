import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { ArregloEntity } from '../src/arreglos/arreglo.entity';
import { AuthModule } from '../src/auth/auth.module';
import { ElementoEntity } from '../src/elementos/elemento.entity';
import { ElementosModule } from '../src/elementos/elementos.module';
import { ManualesModule } from '../src/manuales/manuales.module';
import { SolicitudEntity } from '../src/solicitudes/solicitud.entity';
import { SolicitudesModule } from '../src/solicitudes/solicitudes.module';
import { UsuarioEntity } from '../src/usuarios/usuario.entity';
import { UsuariosModule } from '../src/usuarios/usuarios.module';

describe('Solicitudes de códigos y manual (e2e)', () => {
  let app: INestApplication<App>;
  let tokenA: string;
  let tokenB: string;

  const solicitudValida = {
    tipoElemento: 'poste',
    cantidad: 10,
    destino: 'proyecto',
    proyecto: 'Repotenciación sector Norte',
    ubicacion: 'Av. Charles Darwin',
    observaciones: 'Entrega antes del 15 de diciembre',
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: [ArregloEntity, UsuarioEntity, ElementoEntity, SolicitudEntity],
          synchronize: true,
        }),
        UsuariosModule,
        AuthModule,
        ElementosModule,
        SolicitudesModule,
        ManualesModule,
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    const a = await request(app.getHttpServer())
      .post('/auth/registro')
      .send({ correo: 'tecnico.a@elecgalapagos.com.ec', clave: 'clave-segura-1' })
      .expect(201);
    tokenA = a.body.token;

    const b = await request(app.getHttpServer())
      .post('/auth/registro')
      .send({ correo: 'tecnico.b@elecgalapagos.com.ec', clave: 'clave-segura-2' })
      .expect(201);
    tokenB = b.body.token;
  });

  afterAll(async () => {
    await app.close();
  });

  it('crea una solicitud en estado pendiente', async () => {
    const res = await request(app.getHttpServer())
      .post('/solicitudes')
      .set('Authorization', `Bearer ${tokenA}`)
      .send(solicitudValida)
      .expect(201);

    expect(res.body).toMatchObject({
      ...solicitudValida,
      solicitante: 'tecnico.a@elecgalapagos.com.ec',
      estado: 'pendiente',
    });
  });

  it('valida tipo, cantidad, destino y campos obligatorios', async () => {
    const enviar = (cuerpo: object) =>
      request(app.getHttpServer())
        .post('/solicitudes')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ ...solicitudValida, ...cuerpo });

    await enviar({ tipoElemento: 'cable' }).expect(400);
    await enviar({ cantidad: 0 }).expect(400);
    await enviar({ cantidad: 1.5 }).expect(400);
    await enviar({ cantidad: 1001 }).expect(400);
    await enviar({ destino: 'vecino' }).expect(400);
    await enviar({ proyecto: '   ' }).expect(400);
    await enviar({ ubicacion: undefined }).expect(400);
  });

  it('lista solo las solicitudes del usuario que consulta', async () => {
    const listaA = await request(app.getHttpServer())
      .get('/solicitudes')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(listaA.body).toHaveLength(1);

    const listaB = await request(app.getHttpServer())
      .get('/solicitudes')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    expect(listaB.body).toEqual([]);
  });

  it('exige sesión para solicitudes', async () => {
    await request(app.getHttpServer()).get('/solicitudes').expect(401);
    await request(app.getHttpServer()).post('/solicitudes').send(solicitudValida).expect(401);
  });

  it('descarga el manual de etiquetado en PDF solo con sesión', async () => {
    const res = await request(app.getHttpServer())
      .get('/manuales/etiquetado')
      .set('Authorization', `Bearer ${tokenA}`)
      .buffer(true)
      .parse((respuesta, callback) => {
        const fragmentos: Buffer[] = [];
        respuesta.on('data', (f: Buffer) => fragmentos.push(f));
        respuesta.on('end', () => callback(null, Buffer.concat(fragmentos)));
      })
      .expect(200);

    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toContain('attachment');
    expect((res.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');

    await request(app.getHttpServer()).get('/manuales/etiquetado').expect(401);
  });
});
