import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { ArregloEntity } from '../src/arreglos/arreglo.entity';
import { AuthModule } from '../src/auth/auth.module';
import { ElementoEntity } from '../src/elementos/elemento.entity';
import { ElementosModule } from '../src/elementos/elementos.module';
import { ManualesModule } from '../src/manuales/manuales.module';
import { MailService } from '../src/mail/mail.service';
import { SolicitudEntity } from '../src/solicitudes/solicitud.entity';
import { CORREO_ADMINISTRADOR } from '../src/solicitudes/solicitudes.service';
import { SolicitudesModule } from '../src/solicitudes/solicitudes.module';
import { UsuarioEntity } from '../src/usuarios/usuario.entity';
import { UsuariosModule } from '../src/usuarios/usuarios.module';

interface CorreoEnviado {
  destinatario: string;
  asunto: string;
  mensaje: string;
}

describe('Solicitudes de códigos y manual (e2e)', () => {
  let app: INestApplication<App>;
  let tokenA: string;
  let tokenB: string;
  let tokenAdmin: string;
  const correos: CorreoEnviado[] = [];

  const solicitudValida = {
    tipoElemento: 'poste',
    cantidad: 10,
    destino: 'proyecto',
    proyecto: 'Repotenciación sector Norte',
    ubicacion: 'Av. Charles Darwin',
    observaciones: 'Entrega antes del 15 de diciembre',
  };

  const registrar = async (correo: string, clave: string) => {
    const res = await request(app.getHttpServer())
      .post('/auth/registro')
      .send({ correo, clave })
      .expect(201);
    return res.body.token as string;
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
    })
      // Nunca enviar correos reales desde las pruebas.
      .overrideProvider(MailService)
      .useValue({
        enviarCorreo: async (destinatario: string, asunto: string, mensaje: string) => {
          correos.push({ destinatario, asunto, mensaje });
          return { messageId: 'prueba' };
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();

    tokenA = await registrar('tecnico.a@elecgalapagos.com.ec', 'clave-segura-1');
    tokenB = await registrar('tecnico.b@elecgalapagos.com.ec', 'clave-segura-2');

    // El registro siempre crea usuarios comunes; el rol de administrador se asigna en la base de datos.
    await registrar('admin@elecgalapagos.com.ec', 'clave-admin-1');
    await moduleRef
      .get<DataSource>(getDataSourceToken())
      .getRepository(UsuarioEntity)
      .update({ correo: 'admin@elecgalapagos.com.ec' }, { rol: 'admin' });
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ correo: 'admin@elecgalapagos.com.ec', clave: 'clave-admin-1' })
      .expect(200);
    tokenAdmin = login.body.token;
  });

  afterAll(async () => {
    await app.close();
  });

  const crear = (token: string, cuerpo: object = solicitudValida) =>
    request(app.getHttpServer())
      .post('/solicitudes')
      .set('Authorization', `Bearer ${token}`)
      .send(cuerpo);

  it('crea una solicitud pendiente y avisa al administrador', async () => {
    const res = await crear(tokenA).expect(201);

    expect(res.body).toMatchObject({
      ...solicitudValida,
      solicitante: 'tecnico.a@elecgalapagos.com.ec',
      estado: 'pendiente',
    });
    expect(correos).toContainEqual(
      expect.objectContaining({
        destinatario: CORREO_ADMINISTRADOR,
        asunto: 'Nueva solicitud de materiales - Bitácora',
      }),
    );
  });

  it('valida tipo, cantidad, destino y campos obligatorios', async () => {
    await crear(tokenA, { ...solicitudValida, tipoElemento: 'cable' }).expect(400);
    await crear(tokenA, { ...solicitudValida, cantidad: 0 }).expect(400);
    await crear(tokenA, { ...solicitudValida, cantidad: 1.5 }).expect(400);
    await crear(tokenA, { ...solicitudValida, cantidad: 1001 }).expect(400);
    await crear(tokenA, { ...solicitudValida, destino: 'vecino' }).expect(400);
    await crear(tokenA, { ...solicitudValida, proyecto: '   ' }).expect(400);
    await crear(tokenA, { ...solicitudValida, ubicacion: undefined }).expect(400);
  });

  it('lista solo las solicitudes del usuario que consulta', async () => {
    const listaA = await request(app.getHttpServer())
      .get('/solicitudes')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(listaA.body.length).toBeGreaterThanOrEqual(1);
    expect(listaA.body.every((s: { solicitante: string }) => s.solicitante === 'tecnico.a@elecgalapagos.com.ec')).toBe(true);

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

  it('solo el administrador lista todas las solicitudes', async () => {
    await request(app.getHttpServer())
      .get('/solicitudes/admin/todas')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(403);

    const res = await request(app.getHttpServer())
      .get('/solicitudes/admin/todas')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    expect(res.body.length).toBeGreaterThanOrEqual(1);
  });

  it('aprueba una solicitud, avisa al solicitante y no permite volver a procesarla', async () => {
    const creada = await crear(tokenA, { ...solicitudValida, proyecto: 'Para aprobar' }).expect(201);
    const id = creada.body.id;

    const aprobada = await request(app.getHttpServer())
      .patch(`/solicitudes/${id}/aprobar`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    expect(aprobada.body.estado).toBe('aprobada');

    expect(correos).toContainEqual(
      expect.objectContaining({
        destinatario: 'tecnico.a@elecgalapagos.com.ec',
        asunto: 'Solicitud aprobada',
      }),
    );

    await request(app.getHttpServer())
      .patch(`/solicitudes/${id}/aprobar`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(409);
  });

  it('rechaza una solicitud con motivo y avisa al solicitante', async () => {
    const creada = await crear(tokenA, { ...solicitudValida, proyecto: 'Para rechazar' }).expect(201);
    const id = creada.body.id;

    await request(app.getHttpServer())
      .patch(`/solicitudes/${id}/rechazar`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({})
      .expect(400);

    const rechazada = await request(app.getHttpServer())
      .patch(`/solicitudes/${id}/rechazar`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ motivo: 'Falta el plano del proyecto' })
      .expect(200);
    expect(rechazada.body.estado).toBe('rechazada');

    expect(correos).toContainEqual(
      expect.objectContaining({
        destinatario: 'tecnico.a@elecgalapagos.com.ec',
        asunto: 'Solicitud rechazada',
        mensaje: expect.stringContaining('Falta el plano del proyecto'),
      }),
    );
  });

  it('rechaza o aprueba con permisos y datos correctos', async () => {
    await request(app.getHttpServer())
      .patch('/solicitudes/1/aprobar')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch('/solicitudes/abc/aprobar')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(400);

    await request(app.getHttpServer())
      .patch('/solicitudes/9999/aprobar')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(404);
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
