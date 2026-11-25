import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { ArregloEntity } from '../src/arreglos/arreglo.entity';
import { AuthModule } from '../src/auth/auth.module';
import { UsuarioEntity } from '../src/usuarios/usuario.entity';
import { UsuariosModule } from '../src/usuarios/usuarios.module';
import { MailService } from '../src/mail/mail.service';
import { correosDePrueba, mockMailService } from './mock-correo';
import { mockTurnstileService, TOKEN_TURNSTILE_PRUEBA } from './mock-turnstile';
import { TurnstileService } from '../src/auth/turnstile.service';

describe('Autenticación (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: [ArregloEntity, UsuarioEntity],
          synchronize: true,
        }),
        UsuariosModule,
        AuthModule,
      ],
    })
      .overrideProvider(MailService)
      .useValue(mockMailService)
      .overrideProvider(TurnstileService)
      .useValue(mockTurnstileService)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const correo = 'tecnico@elecgalapagos.com.ec';
  const clave = 'clave-segura-1';

  it('registra una cuenta con dominio permitido y devuelve un token', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/registro')
      .send({ correo, clave, turnstileToken: TOKEN_TURNSTILE_PRUEBA })
      .expect(201);

    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.usuario).toEqual({ correo, rol: 'usuario' });
  });

  it('rechaza el registro sin token de Turnstile o con un token inválido', async () => {
    await request(app.getHttpServer())
      .post('/auth/registro')
      .send({ correo: 'bot@elecgalapagos.com.ec', clave })
      .expect(400);

    const res = await request(app.getHttpServer())
      .post('/auth/registro')
      .send({ correo: 'bot@elecgalapagos.com.ec', clave, turnstileToken: 'token-falso' })
      .expect(400);
    expect(res.body.message).toContain('verificación de seguridad');
  });

  it('envía un correo de bienvenida al crear la cuenta, sin incluir la contraseña', () => {
    const bienvenidaEnviada = correosDePrueba.find((c) => c.destinatario === correo);

    expect(bienvenidaEnviada?.asunto).toContain('Bienvenido');
    expect(bienvenidaEnviada?.mensaje).toContain(`Hola, ${correo}`);
    expect(bienvenidaEnviada?.mensaje).not.toContain(clave);
  });

  it('rechaza un correo de otro dominio', async () => {
    await request(app.getHttpServer())
      .post('/auth/registro')
      .send({ correo: 'alguien@gmail.com', clave, turnstileToken: TOKEN_TURNSTILE_PRUEBA })
      .expect(400);
  });

  it('rechaza una contraseña demasiado corta', async () => {
    await request(app.getHttpServer())
      .post('/auth/registro')
      .send({ correo: 'corto@elecgalapagos.com.ec', clave: '123', turnstileToken: TOKEN_TURNSTILE_PRUEBA })
      .expect(400);
  });

  it('no permite registrar dos veces el mismo correo, sin importar mayúsculas', async () => {
    await request(app.getHttpServer())
      .post('/auth/registro')
      .send({ correo: correo.toUpperCase(), clave, turnstileToken: TOKEN_TURNSTILE_PRUEBA })
      .expect(409);
  });

  it('inicia sesión con credenciales correctas', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ correo, clave })
      .expect(200);

    expect(res.body.token).toEqual(expect.any(String));
  });

  it('rechaza una contraseña incorrecta con 401', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ correo, clave: 'clave-equivocada' })
      .expect(401);
  });

  it('rechaza un correo inexistente con el mismo mensaje de error', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ correo: 'nadie@elecgalapagos.com.ec', clave })
      .expect(401);

    expect(res.body.message).toBe('Correo o contraseña incorrectos.');
  });

  it('responde 400 si faltan campos', async () => {
    await request(app.getHttpServer()).post('/auth/login').send({ correo }).expect(400);
  });

  it('entrega el perfil solo con un token válido', async () => {
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ correo, clave })
      .expect(200);

    const perfil = await request(app.getHttpServer())
      .get('/auth/perfil')
      .set('Authorization', `Bearer ${login.body.token}`)
      .expect(200);

    expect(perfil.body).toEqual({ correo, rol: 'usuario' });

    await request(app.getHttpServer()).get('/auth/perfil').expect(401);
    await request(app.getHttpServer())
      .get('/auth/perfil')
      .set('Authorization', 'Bearer token-falso')
      .expect(401);
  });
});
