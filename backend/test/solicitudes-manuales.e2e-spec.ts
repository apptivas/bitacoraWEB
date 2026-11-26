import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { ArregloEntity } from '../src/arreglos/arreglo.entity';
import { AuthModule } from '../src/auth/auth.module';
import { ContadorCodigoEntity } from '../src/codigos/contador-codigo.entity';
import { DataSource } from 'typeorm';
import { ElementoEntity } from '../src/elementos/elemento.entity';
import { ElementosModule } from '../src/elementos/elementos.module';
import { ManualesModule } from '../src/manuales/manuales.module';
import { MailService } from '../src/mail/mail.service';
import { mockTurnstileService, TOKEN_TURNSTILE_PRUEBA } from './mock-turnstile';
import { TurnstileService } from '../src/auth/turnstile.service';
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
  const correos: CorreoEnviado[] = [];

  const solicitudValida = {
    detalles: 'Poste de hormigón de 12 metros para tramo de media tensión',
    isla: 'Santa Cruz',
    cantidad: 10,
    destino: 'Barrio Albatros',
    categoria: 'poste',
    subcategoria: 'hormigon',
  };

  // Ingresa unidades en la bodega, como lo hace la pantalla "Ingresar elementos".
  const sembrarBodega = async (
    token: string,
    categoria: string,
    subcategoria: string | null,
    detalles: string,
    cantidad: number,
  ) => {
    for (let i = 0; i < cantidad; i++) {
      await request(app.getHttpServer())
        .post('/elementos/ingresar')
        .set('Authorization', `Bearer ${token}`)
        .send({ categoria, subcategoria, detalles, ubicacion: 'Bodega central' })
        .expect(201);
    }
  };

  const registrar = async (correo: string, clave: string) => {
    const res = await request(app.getHttpServer())
      .post('/auth/registro')
      .send({ correo, clave, turnstileToken: TOKEN_TURNSTILE_PRUEBA })
      .expect(201);
    return res.body.token as string;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: [ArregloEntity, UsuarioEntity, ElementoEntity, SolicitudEntity, ContadorCodigoEntity],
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
      .overrideProvider(TurnstileService)
      .useValue(mockTurnstileService)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();

    tokenA = await registrar('tecnico.a@elecgalapagos.com.ec', 'clave-segura-1');
    tokenB = await registrar('tecnico.b@elecgalapagos.com.ec', 'clave-segura-2');

    // La bodega debe tener los elementos antes de solicitarlos.
    await sembrarBodega(tokenA, 'poste', 'hormigon', solicitudValida.detalles, 60);
    await sembrarBodega(tokenA, 'transformador', 'trifasico', solicitudValida.detalles, 10);
  });

  afterAll(async () => {
    await app.close();
  });

  const crear = (token: string, cuerpo: object = solicitudValida) =>
    request(app.getHttpServer())
      .post('/solicitudes')
      .set('Authorization', `Bearer ${token}`)
      .send(cuerpo);

  it('no acepta una solicitud si la bodega no tiene suficientes unidades, y no consume códigos', async () => {
    // Gabinetes no tiene unidades en bodega en esta prueba.
    const res = await crear(tokenA, {
      ...solicitudValida,
      categoria: 'gabinete',
      subcategoria: null,
      cantidad: 1,
    }).expect(409);
    expect(res.body.message).toContain('No hay suficientes');
    expect(res.body.message).toContain('hay 0 disponibles');

    const exceso = await crear(tokenA, { ...solicitudValida, cantidad: 999 }).expect(409);
    expect(exceso.body.message).toContain('No hay suficientes');
  });

  it('genera un código por unidad, crea los elementos como usados y envía los códigos al solicitante', async () => {
    const res = await crear(tokenA, { ...solicitudValida, cantidad: 10 }).expect(201);

    const codigos = res.body.codigo.split(', ');
    expect(codigos).toHaveLength(10);
    expect(codigos[0]).toBe('143533');
    expect(codigos[9]).toBe('143542');

    const correo = correos.find((c) => c.destinatario === 'tecnico.a@elecgalapagos.com.ec' && c.asunto.includes('aprobada'));
    expect(correo?.mensaje).toContain('registrada y aprobada');
    expect(correo?.mensaje).toContain('143533');
    expect(correo?.mensaje).toContain('7,5 metros');

    const usados = await app
      .get(DataSource)
      .getRepository(ElementoEntity)
      .count({ where: { estado: 'usado', solicitudId: res.body.id } });
    expect(usados).toBe(10);
  });

  it('continúa la secuencia de cada categoría y rechaza las categorías sin código', async () => {
    const trafo = await crear(tokenA, {
      ...solicitudValida,
      categoria: 'transformador',
      subcategoria: 'trifasico',
      cantidad: 2,
    }).expect(201);
    expect(trafo.body.codigo).toBe('EEPG2062, EEPG2063');

    await crear(tokenA, { ...solicitudValida, categoria: 'otro', subcategoria: null }).expect(400);
  });

  it('crea una solicitud y avisa al administrador', async () => {
    const res = await crear(tokenA).expect(201);

    expect(res.body).toMatchObject({
      ...solicitudValida,
      solicitante: 'tecnico.a@elecgalapagos.com.ec',
    });
    expect(correos).toContainEqual(
      expect.objectContaining({
        destinatario: CORREO_ADMINISTRADOR,
        asunto: 'Nueva solicitud de materiales - Bitácora',
      }),
    );
  });

  it('valida tipo, cantidad, destino y campos obligatorios', async () => {
    await crear(tokenA, { ...solicitudValida, detalles: '' }).expect(400);
    await crear(tokenA, { ...solicitudValida, cantidad: 0 }).expect(400);
    await crear(tokenA, { ...solicitudValida, cantidad: 1.5 }).expect(400);
    await crear(tokenA, { ...solicitudValida, cantidad: 1001 }).expect(400);
    await crear(tokenA, { ...solicitudValida, destino: '   ' }).expect(400);
    await crear(tokenA, { ...solicitudValida, isla: 'Marte' }).expect(400);
    await crear(tokenA, { ...solicitudValida, detalles: '  ' }).expect(400);
    await crear(tokenA, { ...solicitudValida, ubicacion: '   ' }).expect(400);
    await crear(tokenA, { ...solicitudValida, ubicacion: undefined }).expect(201);
  });

  it('lista solo las solicitudes del usuario que consulta', async () => {
    const listaA = await request(app.getHttpServer())
      .get('/solicitudes')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(listaA.body.length).toBeGreaterThanOrEqual(1);
    expect(
      listaA.body.every((s: { solicitante: string }) => s.solicitante === 'tecnico.a@elecgalapagos.com.ec'),
    ).toBe(true);

    const listaB = await request(app.getHttpServer())
      .get('/solicitudes')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    expect(listaB.body).toEqual([]);
  });

  it('el historial del sistema muestra las solicitudes de todos, a cualquier usuario con sesión', async () => {
    const res = await request(app.getHttpServer())
      .get('/solicitudes/todas')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);

    expect(res.body.length).toBeGreaterThanOrEqual(1);
    expect(res.body.some((s: { solicitante: string }) => s.solicitante === 'tecnico.a@elecgalapagos.com.ec')).toBe(true);
    await request(app.getHttpServer()).get('/solicitudes/todas').expect(401);
  });

  it('valida la categoría y la subcategoría', async () => {
    await crear(tokenA, { ...solicitudValida, categoria: 'inventada' }).expect(400);
    await crear(tokenA, { ...solicitudValida, categoria: undefined }).expect(400);
    await crear(tokenA, { ...solicitudValida, categoria: 'pozo', subcategoria: 'hormigon' }).expect(400);
    await crear(tokenA, { ...solicitudValida, subcategoria: 'monofasico' }).expect(400);
  });

  it('filtra el historial por categoría y subcategoría, con la misma regla que el inventario', async () => {
    await crear(tokenA, { ...solicitudValida, categoria: 'transformador', subcategoria: 'trifasico', cantidad: 1 }).expect(201);

    const solo = await request(app.getHttpServer())
      .get('/solicitudes/todas?categoria=transformador')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    expect(solo.body.every((s: { categoria: string }) => s.categoria === 'transformador')).toBe(true);
    expect(solo.body.length).toBeGreaterThanOrEqual(1);

    const union = await request(app.getHttpServer())
      .get('/solicitudes/todas?categoria=transformador&subcategoria=hormigon')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    expect(union.body.every((s: { categoria: string; subcategoria: string | null }) =>
      s.categoria === 'transformador' || s.subcategoria === 'hormigon')).toBe(true);

    await request(app.getHttpServer())
      .get('/solicitudes/todas?categoria=inventada')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(400);

    const propias = await request(app.getHttpServer())
      .get('/solicitudes?subcategoria=trifasico')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(propias.body.every((s: { subcategoria: string }) => s.subcategoria === 'trifasico')).toBe(true);
  });

  it('exige sesión para solicitudes', async () => {
    await request(app.getHttpServer()).get('/solicitudes').expect(401);
    await request(app.getHttpServer()).post('/solicitudes').send(solicitudValida).expect(401);
  });

  it('no expone aprobación y el listado administrativo rechaza a usuarios comunes', async () => {
    await request(app.getHttpServer())
      .patch('/solicitudes/1/aprobar')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(404);
    await request(app.getHttpServer())
      .patch('/solicitudes/1/rechazar')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ motivo: 'no aplica' })
      .expect(404);
    const historial = await request(app.getHttpServer())
      .get('/solicitudes/todas')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(historial.body.every((s: { puedeEliminar: boolean }) => s.puedeEliminar === false)).toBe(true);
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
