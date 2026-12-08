import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { ArregloEntity } from '../src/arreglos/arreglo.entity.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { TurnstileService } from '../src/auth/turnstile.service.js';
import { MailService } from '../src/mail/mail.service.js';
import { MapaModule } from '../src/mapa/mapa.module.js';
import { SimbologiaPersonalEntity } from '../src/mapa/simbologia-personal.entity.js';
import { UsuarioEntity } from '../src/usuarios/usuario.entity.js';
import { UsuariosModule } from '../src/usuarios/usuarios.module.js';
import { mockMailService } from './mock-correo.js';
import { mockTurnstileService, TOKEN_TURNSTILE_PRUEBA } from './mock-turnstile.js';
import { registrarCuentaDePrueba } from './registro-prueba.js';

const ICONO = 'data:image/png;base64,iVBORw0KGgo=';

describe('Simbología personal del mapa (e2e)', () => {
  let app: INestApplication<App>;
  let tokenUsuario: string;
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
          entities: [ArregloEntity, UsuarioEntity, SimbologiaPersonalEntity],
          synchronize: true,
        }),
        UsuariosModule,
        AuthModule,
        MapaModule,
      ],
    })
      .overrideProvider(MailService)
      .useValue(mockMailService)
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

  it('solo un administrador cambia los iconos', async () => {
    await request(app.getHttpServer())
      .put('/mapa/simbologia-personal')
      .set('Authorization', `Bearer ${tokenUsuario}`)
      .send({ capa: 11, valor: '6', imagen: ICONO, ancho: 16, alto: 16 })
      .expect(403);
    await request(app.getHttpServer())
      .delete('/mapa/simbologia-personal/11/6')
      .set('Authorization', `Bearer ${tokenUsuario}`)
      .expect(403);
  });

  it('el administrador guarda el icono de un tipo y los usuarios lo pueden leer', async () => {
    await request(app.getHttpServer())
      .put('/mapa/simbologia-personal')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ capa: 11, valor: '6', imagen: ICONO, ancho: 16, alto: 16 })
      .expect(200);

    const lista = await request(app.getHttpServer())
      .get('/mapa/simbologia-personal')
      .set('Authorization', `Bearer ${tokenUsuario}`)
      .expect(200);
    expect(lista.body).toEqual([expect.objectContaining({ capa: 11, valor: '6', imagen: ICONO })]);
  });

  it('valida la capa, el tipo, la imagen y el tamaño', async () => {
    const guardar = (cuerpo: object) =>
      request(app.getHttpServer())
        .put('/mapa/simbologia-personal')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send(cuerpo);
    await guardar({ capa: 99, valor: '6', imagen: ICONO }).expect(400);
    await guardar({ capa: 11, valor: '<script>', imagen: ICONO }).expect(400);
    await guardar({ capa: 11, valor: '6', imagen: 'https://ejemplo.com/a.png' }).expect(400);
    await guardar({ capa: 11, valor: '6', imagen: 'data:image/svg+xml;base64,AAAA' }).expect(400);
    await guardar({ capa: 11, valor: '6', imagen: ICONO, ancho: 500 }).expect(400);
  });

  it('el administrador quita el icono de un tipo', async () => {
    await request(app.getHttpServer())
      .delete('/mapa/simbologia-personal/11/6')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    const lista = await request(app.getHttpServer())
      .get('/mapa/simbologia-personal')
      .set('Authorization', `Bearer ${tokenUsuario}`)
      .expect(200);
    expect(lista.body).toEqual([]);
  });
});
