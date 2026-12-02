import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { ArregloEntity } from '../src/arreglos/arreglo.entity';
import { AuthModule } from '../src/auth/auth.module';
import { TurnstileService } from '../src/auth/turnstile.service';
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

describe('Áreas de trabajo (e2e)', () => {
  let app: INestApplication<App>;
  let tokenA: string;
  let tokenB: string;
  let tokenAdmin: string;

  const registrar = async (correo: string) => {
    const res = await request(app.getHttpServer())
      .post('/auth/registro')
      .send({ correo, clave: 'clave-segura-1', turnstileToken: TOKEN_TURNSTILE_PRUEBA })
      .expect(201);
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
      .send({ correo: 'admin@elecgalapagos.com.ec', clave: 'clave-segura-1' })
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

  it('cada usuario ve solo sus áreas: otro usuario no ve las del solicitante', async () => {
    const otro = await request(app.getHttpServer())
      .get('/solicitudes/areas')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    expect(otro.body).toHaveLength(0);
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

  it('no muestra el solicitante a quien no es administrador, pero sí al administrador', async () => {
    const usuario = await request(app.getHttpServer())
      .get('/solicitudes/areas')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(usuario.body[0]).not.toHaveProperty('solicitante');

    const admin = await request(app.getHttpServer())
      .get('/solicitudes/areas')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    expect(admin.body[0].solicitante).toBe('tecnico.a@elecgalapagos.com.ec');
  });

  it('exige sesión', async () => {
    await request(app.getHttpServer()).get('/solicitudes/areas').expect(401);
  });
});
