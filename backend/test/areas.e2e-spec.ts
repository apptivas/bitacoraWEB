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

describe('Áreas de trabajo (e2e)', () => {
  let app: INestApplication<App>;
  let tokenA: string;
  let tokenB: string;
  let tokenAdmin: string;

  const registrar = async (correo: string) => {
    const res = await registrarCuentaDePrueba(app, correo, 'ClaveSegura1');
    return res.body.token as string;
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

    // Dos unidades con área y una solicitud sin área.
    await request(app.getHttpServer())
      .post('/solicitudes')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        categoria: 'poste', subcategoria: '12m,madera', cantidad: 2, detalles: 'Reemplazo', proyecto: 'Proyecto de prueba', nombreSolicitante: 'Técnico de Prueba',
        poligono: [[-0.74, -90.31], [-0.741, -90.31], [-0.741, -90.312]],
      })
      .expect(201);
    await request(app.getHttpServer())
      .post('/solicitudes')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ categoria: 'pozo', subcategoria: 'tapa_metal', cantidad: 1, detalles: 'Nuevo', proyecto: 'Proyecto de prueba', nombreSolicitante: 'Técnico de Prueba' })
      .expect(201);
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  it('todos los usuarios ven las áreas de todo el sistema: otro usuario ve las del solicitante', async () => {
    const otro = await request(app.getHttpServer())
      .get('/solicitudes/areas')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    expect(otro.body).toHaveLength(1);
    expect(otro.body[0]).toMatchObject({ numero: 'SOL-0001', unidades: 2, categoria: 'Postes' });

    // El administrador ve lo mismo.
    const admin = await request(app.getHttpServer())
      .get('/solicitudes/areas')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    expect(admin.body).toHaveLength(1);
  });

  it('agrupa las unidades de una solicitud en una sola área', async () => {
    const res = await request(app.getHttpServer())
      .get('/solicitudes/areas')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ numero: 'SOL-0001', unidades: 2, categoria: 'Postes' });
    expect(res.body[0].poligono).toHaveLength(3);
  });

  it('cada área trae quién la solicitó (correo y nombre), para cualquier usuario', async () => {
    for (const token of [tokenA, tokenB, tokenAdmin]) {
      const res = await request(app.getHttpServer())
        .get('/solicitudes/areas')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(res.body[0].solicitante).toBe('tecnico.a@elecgalapagos.com.ec');
      expect(res.body[0].nombreSolicitante).toBe('Técnico de Prueba');
    }
  });

  it('con áreas de varios usuarios, todos las ven, de la más reciente a la más antigua', async () => {
    await request(app.getHttpServer())
      .post('/solicitudes')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        categoria: 'poste', subcategoria: '12m,madera', cantidad: 1, detalles: 'Obra del otro usuario', proyecto: 'Otro proyecto', nombreSolicitante: 'Otra Persona',
        poligono: [[-0.75, -90.32], [-0.751, -90.32], [-0.751, -90.322]],
      })
      .expect(201);

    for (const token of [tokenA, tokenB, tokenAdmin]) {
      const res = await request(app.getHttpServer())
        .get('/solicitudes/areas')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(res.body.map((a: { numero: string }) => a.numero)).toEqual(['SOL-0003', 'SOL-0001']);
      expect(res.body[0]).toMatchObject({ solicitante: 'tecnico.b@elecgalapagos.com.ec', nombreSolicitante: 'Otra Persona' });
      expect(res.body[1]).toMatchObject({ solicitante: 'tecnico.a@elecgalapagos.com.ec', nombreSolicitante: 'Técnico de Prueba' });
    }
  });

  it('exige sesión', async () => {
    await request(app.getHttpServer()).get('/solicitudes/areas').expect(401);
  });
});
