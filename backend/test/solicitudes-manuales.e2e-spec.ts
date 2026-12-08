import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { ArregloEntity } from '../src/arreglos/arreglo.entity.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { CategoriaCatalogoEntity } from '../src/catalogo/categoria-catalogo.entity.js';
import { GrupoCatalogoEntity } from '../src/catalogo/grupo-catalogo.entity.js';
import { OpcionCatalogoEntity } from '../src/catalogo/opcion-catalogo.entity.js';
import { ContadorCodigoEntity } from '../src/codigos/contador-codigo.entity.js';
import { CodigoLiberadoEntity } from '../src/codigos/codigo-liberado.entity.js';
import { ManualesModule } from '../src/manuales/manuales.module.js';
import { MailService } from '../src/mail/mail.service.js';
import { ImagenAreaService } from '../src/mapa/imagen-area.service.js';
import { mockTurnstileService, TOKEN_TURNSTILE_PRUEBA } from './mock-turnstile.js';
import { TurnstileService } from '../src/auth/turnstile.service.js';
import { SolicitudEntity } from '../src/solicitudes/solicitud.entity.js';
import { CORREO_ADMINISTRADOR } from '../src/solicitudes/solicitudes.service.js';
import { SolicitudesModule } from '../src/solicitudes/solicitudes.module.js';
import { UsuarioEntity } from '../src/usuarios/usuario.entity.js';
import { UsuariosModule } from '../src/usuarios/usuarios.module.js';
import { registrarCuentaDePrueba } from './registro-prueba.js';

interface CorreoEnviado {
  destinatario: string;
  asunto: string;
  mensaje: string;
  adjuntos: { nombre: string; contenido: Buffer; tipo: string }[];
}

describe('Solicitudes de códigos y manual (e2e)', () => {
  let app: INestApplication<App>;
  let tokenA: string;
  let tokenB: string;
  let tokenAdmin: string;
  const correos: CorreoEnviado[] = [];

  const solicitudValida = {
    detalles: 'Poste de hormigón de 12 metros para tramo de media tensión',
    proyecto: 'Proyecto de prueba', nombreSolicitante: 'Técnico de Prueba',
    cantidad: 10,
    categoria: 'poste',
    subcategoria: '12m,hormigon',
  };

  const registrar = async (correo: string, clave: string) => {
    const res = await registrarCuentaDePrueba(app, correo, clave, correos);
    return res.body.token as string;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: [ArregloEntity, UsuarioEntity, SolicitudEntity, ContadorCodigoEntity, CodigoLiberadoEntity, CategoriaCatalogoEntity, GrupoCatalogoEntity, OpcionCatalogoEntity],
          synchronize: true,
        }),
        UsuariosModule,
        AuthModule,
        SolicitudesModule,
        ManualesModule,
      ],
    })
      // Nunca enviar correos reales desde las pruebas.
      .overrideProvider(MailService)
      .useValue({
        enviarCorreo: async (destinatario: string, asunto: string, mensaje: string, adjuntos: CorreoEnviado['adjuntos'] = []) => {
          correos.push({ destinatario, asunto, mensaje, adjuntos });
          return { messageId: 'prueba' };
        },
      })
      // Nunca consultar Geomática desde las pruebas.
      .overrideProvider(ImagenAreaService)
      .useValue({ generar: async () => null })
      .overrideProvider(TurnstileService)
      .useValue(mockTurnstileService)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();

    tokenA = await registrar('tecnico.a@elecgalapagos.com.ec', 'ClaveSegura1');
    tokenB = await registrar('tecnico.b@elecgalapagos.com.ec', 'ClaveSegura2');

    // Un administrador se crea en la base de datos, como en la pantalla real.
    await registrar('admin@elecgalapagos.com.ec', 'ClaveSegura3');
    await moduleRef
      .get<DataSource>(getDataSourceToken())
      .getRepository(UsuarioEntity)
      .update({ correo: 'admin@elecgalapagos.com.ec' }, { rol: 'admin' });
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ turnstileToken: TOKEN_TURNSTILE_PRUEBA, correo: 'admin@elecgalapagos.com.ec', clave: 'ClaveSegura3' })
      .expect(200);
    tokenAdmin = login.body.token as string;
  });

  afterAll(async () => {
    await app.close();
  });

  const crear = (token: string, cuerpo: object = solicitudValida) =>
    request(app.getHttpServer())
      .post('/solicitudes')
      .set('Authorization', `Bearer ${token}`)
      .send(cuerpo);

  it('acepta la solicitud aunque la bodega no tenga unidades, sin revisar existencias', async () => {
    // Gabinetes no tiene unidades en bodega en esta prueba; la solicitud igual se registra.
    const res = await crear(tokenA, {
      ...solicitudValida,
      categoria: 'gabinete',
      subcategoria: null,
      cantidad: 1,
    }).expect(201);
    expect(res.body[0].codigo).toBe('EEPG0001');

    const exceso = await crear(tokenA, {
      ...solicitudValida,
      categoria: 'gabinete',
      subcategoria: null,
      cantidad: 999,
    }).expect(201);
    expect(exceso.body).toHaveLength(999);
    // Pedir 999 unidades guarda 999 filas y genera un PDF con todos sus códigos: se le da más tiempo que al resto.
  }, 30000);

  it('todas las unidades comparten un mismo número de solicitud, con un código propio cada una', async () => {
    const res = await crear(tokenA, { ...solicitudValida, cantidad: 10 }).expect(201);

    expect(res.body).toHaveLength(10);
    expect(res.body.every((s: { numero: string; cantidad: number }) => /^SOL-\d{4}$/.test(s.numero) && s.cantidad === 1)).toBe(true);
    const numeros = new Set(res.body.map((s: { numero: string }) => s.numero));
    expect(numeros.size).toBe(1);
    const codigos = res.body.map((s: { codigo: string }) => s.codigo);
    expect(codigos).toHaveLength(10);
    expect(codigos[0]).toBe('143533');
    expect(codigos[9]).toBe('143542');

    const correo = correos.find((c) => c.destinatario === 'tecnico.a@elecgalapagos.com.ec' && c.asunto.includes('registrada') && c.mensaje.includes('143533'));
    expect(correo?.mensaje).toContain('Tu solicitud ha sido registrada.');
    expect(correo?.mensaje).toContain('143533');
    expect(correo?.mensaje).toContain('7,5 metros');
  });

  it('los números de solicitud son consecutivos, aunque una tenga varias unidades', async () => {
    const primera = await crear(tokenA, { ...solicitudValida, cantidad: 3 }).expect(201);
    const segunda = await crear(tokenA, { ...solicitudValida, cantidad: 1 }).expect(201);
    const n1 = Number(primera.body[0].numero.slice(4));
    const n2 = Number(segunda.body[0].numero.slice(4));
    expect(n2).toBe(n1 + 1);
  });

  it('continúa la secuencia de cada categoría y rechaza las categorías sin código', async () => {
    const trafo = await crear(tokenA, {
      ...solicitudValida,
      categoria: 'transformador',
      subcategoria: 'trifasico,300_kva,transformador_trifasico_en_poste',
      cantidad: 2,
    }).expect(201);
    expect(trafo.body.map((s: { codigo: string }) => s.codigo)).toEqual(['EEPG2062', 'EEPG2063']);

    await crear(tokenA, { ...solicitudValida, categoria: 'otro', subcategoria: null }).expect(400);
  });

  it('crea una solicitud y avisa al administrador', async () => {
    const res = await crear(tokenA, { ...solicitudValida, cantidad: 1 }).expect(201);

    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({
      ...solicitudValida,
      cantidad: 1,
      solicitante: 'tecnico.a@elecgalapagos.com.ec',
    });
    expect(correos).toContainEqual(
      expect.objectContaining({
        destinatario: CORREO_ADMINISTRADOR,
        asunto: 'Nueva solicitud de materiales - Bitácora',
      }),
    );
  });

  it('una solicitud puede pedir varios tipos de elemento y todos comparten el número', async () => {
    const res = await crear(tokenA, {
      detalles: 'Obra nueva',
      proyecto: 'Proyecto de prueba', nombreSolicitante: 'Técnico de Prueba',
      elementos: [
        { categoria: 'poste', subcategoria: '12m,hormigon', cantidad: 2 },
        { categoria: 'transformador', subcategoria: 'trifasico,300_kva,transformador_trifasico_en_poste', cantidad: 1 },
      ],
    }).expect(201);

    expect(res.body).toHaveLength(3);
    expect(new Set(res.body.map((s: { numero: string }) => s.numero)).size).toBe(1);
    expect(res.body.map((s: { categoria: string }) => s.categoria)).toEqual(['poste', 'poste', 'transformador']);
    expect(res.body.every((s: { codigo: string | null }) => !!s.codigo)).toBe(true);

    // Un solo correo al solicitante con los códigos de los dos tipos.
    const numero = res.body[0].numero as string;
    const aviso = correos.filter((c) => c.destinatario === 'tecnico.a@elecgalapagos.com.ec' && c.mensaje.includes(numero));
    expect(aviso).toHaveLength(1);
    expect(aviso[0].mensaje.match(/Elemento: /g)).toHaveLength(2);

    // El correo lleva el reporte PDF de la solicitud adjunto, y el aviso al administrador no.
    expect(aviso[0].mensaje).toContain('Adjuntamos el reporte de tu solicitud');
    expect(aviso[0].adjuntos).toHaveLength(1);
    expect(aviso[0].adjuntos[0].nombre).toBe(`reporte-${numero}.pdf`);
    expect(aviso[0].adjuntos[0].tipo).toBe('application/pdf');
    expect(aviso[0].adjuntos[0].contenido.subarray(0, 5).toString()).toBe('%PDF-');
    const paraAdmin = correos.find((c) => c.destinatario === CORREO_ADMINISTRADOR && c.mensaje.includes(numero));
    expect(paraAdmin?.adjuntos).toHaveLength(0);
  });

  it('rechaza una solicitud sin elementos, con tipos repetidos o con un tipo inválido', async () => {
    await crear(tokenA, { detalles: 'Obra', proyecto: 'Proyecto de prueba', nombreSolicitante: 'Técnico de Prueba', elementos: [] }).expect(400);
    await crear(tokenA, {
      detalles: 'Obra',
      proyecto: 'Proyecto de prueba', nombreSolicitante: 'Técnico de Prueba',
      elementos: [
        { categoria: 'poste', subcategoria: '12m,hormigon', cantidad: 1 },
        { categoria: 'poste', subcategoria: '12m,hormigon', cantidad: 2 },
      ],
    }).expect(400);
    await crear(tokenA, {
      detalles: 'Obra',
      proyecto: 'Proyecto de prueba', nombreSolicitante: 'Técnico de Prueba',
      elementos: [
        { categoria: 'poste', subcategoria: '12m,hormigon', cantidad: 1 },
        { categoria: 'otro', subcategoria: null, cantidad: 1 },
      ],
    }).expect(400);
    await crear(tokenA, {
      detalles: 'Obra',
      proyecto: 'Proyecto de prueba', nombreSolicitante: 'Técnico de Prueba',
      elementos: [
        { categoria: 'poste', subcategoria: '12m,hormigon', cantidad: 600 },
        { categoria: 'transformador', subcategoria: 'trifasico,300_kva,transformador_trifasico_en_poste', cantidad: 600 },
      ],
    }).expect(400);
  });

  it('el nombre del proyecto y el del solicitante se guardan y salen en los correos y en el reporte', async () => {
    const res = await crear(tokenA, {
      ...solicitudValida,
      cantidad: 1,
      proyecto: '  Alimentador Sur etapa 2 ',
      nombreSolicitante: ' María Fernanda Loor ',
    }).expect(201);

    // Se guardan sin los espacios sobrantes.
    expect(res.body[0]).toMatchObject({ proyecto: 'Alimentador Sur etapa 2', nombreSolicitante: 'María Fernanda Loor' });

    const numero = res.body[0].numero as string;
    const alSolicitante = correos.find((c) => c.destinatario === 'tecnico.a@elecgalapagos.com.ec' && c.mensaje.includes(numero));
    expect(alSolicitante?.mensaje).toContain('Proyecto: Alimentador Sur etapa 2');
    expect(alSolicitante?.mensaje).toContain('Solicitante: María Fernanda Loor');
    const alAdministrador = correos.find((c) => c.destinatario === CORREO_ADMINISTRADOR && c.mensaje.includes(numero));
    expect(alAdministrador?.mensaje).toContain('Proyecto: Alimentador Sur etapa 2');
    expect(alAdministrador?.mensaje).toContain('Solicitante: María Fernanda Loor (tecnico.a@elecgalapagos.com.ec)');

    // También aparecen en el historial propio.
    const historial = await request(app.getHttpServer()).get('/solicitudes').set('Authorization', `Bearer ${tokenA}`).expect(200);
    expect(historial.body.find((s: { numero: string }) => s.numero === numero)).toMatchObject({
      proyecto: 'Alimentador Sur etapa 2',
      nombreSolicitante: 'María Fernanda Loor',
    });
  });

  it('el nombre del proyecto y el del solicitante son obligatorios y de hasta 150 caracteres', async () => {
    await crear(tokenA, { ...solicitudValida, proyecto: '' }).expect(400);
    await crear(tokenA, { ...solicitudValida, proyecto: '   ' }).expect(400);
    await crear(tokenA, { ...solicitudValida, nombreSolicitante: '' }).expect(400);
    await crear(tokenA, { ...solicitudValida, nombreSolicitante: 123 }).expect(400);
    const sinCampos: Record<string, unknown> = { ...solicitudValida };
    delete sinCampos.proyecto;
    delete sinCampos.nombreSolicitante;
    await crear(tokenA, sinCampos).expect(400);
    await crear(tokenA, { ...solicitudValida, proyecto: 'x'.repeat(151) }).expect(400);
    await crear(tokenA, { ...solicitudValida, cantidad: 1, proyecto: 'x'.repeat(150) }).expect(201);
  });

  it('valida tipo, cantidad y campos obligatorios', async () => {
    await crear(tokenA, { ...solicitudValida, detalles: '' }).expect(400);
    await crear(tokenA, { ...solicitudValida, cantidad: 0 }).expect(400);
    await crear(tokenA, { ...solicitudValida, cantidad: 1.5 }).expect(400);
    await crear(tokenA, { ...solicitudValida, cantidad: 1001 }).expect(400);
    await crear(tokenA, { ...solicitudValida, detalles: '  ' }).expect(400);
    await crear(tokenA, { ...solicitudValida, poligono: [[-0.74, -90.31], [-0.75, -90.31]] }).expect(400);
    await crear(tokenA, { ...solicitudValida, poligono: [[-0.74, -90.31], [-0.75, -90.31], [-5, -90.31]] }).expect(400);
    await crear(tokenA, { ...solicitudValida, poligono: undefined }).expect(201);
    const marcada = await crear(tokenA, {
      ...solicitudValida,
      cantidad: 1,
      poligono: [[-0.74, -90.31], [-0.741, -90.31], [-0.741, -90.312]],
    }).expect(201);
    expect(marcada.body[0].poligono).toEqual([[-0.74, -90.31], [-0.741, -90.31], [-0.741, -90.312]]);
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

  it('el historial del sistema es solo para administradores', async () => {
    await request(app.getHttpServer())
      .get('/solicitudes/todas')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(403);

    const res = await request(app.getHttpServer())
      .get('/solicitudes/todas')
      .set('Authorization', `Bearer ${tokenAdmin}`)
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

  it('exige altura y material para postes, y fases para transformadores y tapa para pozos', async () => {
    const sinAltura = await crear(tokenA, { ...solicitudValida, subcategoria: 'hormigon' }).expect(400);
    expect(sinAltura.body.message).toContain('Altura');
    await crear(tokenA, { ...solicitudValida, subcategoria: '12m' }).expect(400);
    await crear(tokenA, { ...solicitudValida, subcategoria: undefined }).expect(400);
    await crear(tokenA, { ...solicitudValida, subcategoria: '12m,9m,hormigon' }).expect(400);
    await crear(tokenA, { ...solicitudValida, subcategoria: '12m,madera,hormigon' }).expect(400);
    await crear(tokenA, { ...solicitudValida, categoria: 'transformador', subcategoria: undefined }).expect(400);
    await crear(tokenA, { ...solicitudValida, categoria: 'pozo', subcategoria: undefined }).expect(400);
    await crear(tokenA, { ...solicitudValida, categoria: 'pozo', subcategoria: 'tapa_metal', cantidad: 1 }).expect(201);
  });

  it('acepta el poste con altura y material en el orden que llegue', async () => {
    const res = await crear(tokenA, { ...solicitudValida, subcategoria: 'madera,12m', cantidad: 1 }).expect(201);
    expect(res.body[0].subcategoria).toBe('12m,madera');
  });

  it('filtra el historial por categoría y subcategoría, con la misma regla que el inventario', async () => {
    await crear(tokenA, { ...solicitudValida, categoria: 'transformador', subcategoria: 'trifasico,300_kva,transformador_trifasico_en_poste', cantidad: 1 }).expect(201);

    const solo = await request(app.getHttpServer())
      .get('/solicitudes/todas?categoria=transformador')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    expect(solo.body.every((s: { categoria: string }) => s.categoria === 'transformador')).toBe(true);
    expect(solo.body.length).toBeGreaterThanOrEqual(1);

    const union = await request(app.getHttpServer())
      .get('/solicitudes/todas?categoria=transformador&subcategoria=hormigon')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    expect(union.body.every((s: { categoria: string; subcategoria: string | null }) =>
      s.categoria === 'transformador' || s.subcategoria === 'hormigon')).toBe(true);

    await request(app.getHttpServer())
      .get('/solicitudes/todas?categoria=inventada')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(400);

    // Filtrar por la fase o por la capacidad encuentra el mismo transformador.
    for (const filtro of ['trifasico', '300_kva', 'transformador_trifasico_en_poste', 'trifasico,300_kva,transformador_trifasico_en_poste']) {
      const propias = await request(app.getHttpServer())
        .get(`/solicitudes?subcategoria=${filtro}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);
      expect(propias.body.length).toBeGreaterThanOrEqual(1);
      expect(propias.body.every((s: { subcategoria: string }) => s.subcategoria === 'trifasico,300_kva,transformador_trifasico_en_poste')).toBe(true);
    }
    // Una capacidad que ese transformador no tiene no lo encuentra.
    const otra = await request(app.getHttpServer())
      .get('/solicitudes?subcategoria=trifasico,30_kva')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(otra.body).toEqual([]);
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
    await request(app.getHttpServer())
      .get('/solicitudes/todas')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(403);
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
