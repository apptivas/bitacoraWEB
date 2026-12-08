import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { ArregloEntity } from '../src/arreglos/arreglo.entity.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { UsuarioEntity } from '../src/usuarios/usuario.entity.js';
import { UsuariosModule } from '../src/usuarios/usuarios.module.js';
import { MailService } from '../src/mail/mail.service.js';
import { mockMailService } from './mock-correo.js';
import { mockTurnstileService, TOKEN_TURNSTILE_PRUEBA } from './mock-turnstile.js';
import { registrarCuentaDePrueba, solicitarRegistroDePrueba } from './registro-prueba.js';
import { TurnstileService } from '../src/auth/turnstile.service.js';

// Prueba del interruptor PERMITIR_CUALQUIER_CORREO (modo de pruebas temporal).
describe('Registro con correo libre (e2e)', () => {
  let app: INestApplication<App>;
  const valorOriginal = process.env.PERMITIR_CUALQUIER_CORREO;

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
    if (valorOriginal === undefined) delete process.env.PERMITIR_CUALQUIER_CORREO;
    else process.env.PERMITIR_CUALQUIER_CORREO = valorOriginal;
    await app.close();
  });


  it('con la restricción activa solo acepta el dominio institucional', async () => {
    delete process.env.PERMITIR_CUALQUIER_CORREO;

    const config = await request(app.getHttpServer()).get('/auth/configuracion').expect(200);
    expect(config.body.dominioRestringido).toBe(true);

    await solicitarRegistroDePrueba(app, 'externo@gmail.com').expect(400);
  });

  it('con PERMITIR_CUALQUIER_CORREO=true acepta cualquier correo con formato válido', async () => {
    process.env.PERMITIR_CUALQUIER_CORREO = 'true';

    const config = await request(app.getHttpServer()).get('/auth/configuracion').expect(200);
    expect(config.body.dominioRestringido).toBe(false);

    const res = await registrarCuentaDePrueba(app, 'Prueba.Externa@gmail.com', 'ClaveSegura1');
    expect(res.body.usuario.correo).toBe('prueba.externa@gmail.com');

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ turnstileToken: TOKEN_TURNSTILE_PRUEBA, correo: 'prueba.externa@gmail.com', clave: 'ClaveSegura1' })
      .expect(200);
  });

  it('en modo libre sigue rechazando correos sin formato válido', async () => {
    process.env.PERMITIR_CUALQUIER_CORREO = 'true';
    await solicitarRegistroDePrueba(app, 'esto-no-es-correo').expect(400);
  });

  it('al restaurar la restricción, bloquea el ingreso y los tokens de cuentas externas', async () => {
    process.env.PERMITIR_CUALQUIER_CORREO = 'true';
    const externa = await registrarCuentaDePrueba(app, 'visitante@gmail.com', 'ClaveSegura1');
    await registrarCuentaDePrueba(app, 'empleado@elecgalapagos.com.ec', 'ClaveSegura1');

    delete process.env.PERMITIR_CUALQUIER_CORREO;

    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ turnstileToken: TOKEN_TURNSTILE_PRUEBA, correo: 'visitante@gmail.com', clave: 'ClaveSegura1' })
      .expect(403);
    expect(login.body.message).toContain('@elecgalapagos.com.ec');

    // El token emitido antes del cambio también deja de servir en la parte privada.
    await request(app.getHttpServer())
      .get('/auth/perfil')
      .set('Authorization', `Bearer ${externa.body.token}`)
      .expect(403);
  });

  it('con la restricción activa, las cuentas institucionales siguen entrando a la parte privada', async () => {
    delete process.env.PERMITIR_CUALQUIER_CORREO;

    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ turnstileToken: TOKEN_TURNSTILE_PRUEBA, correo: 'empleado@elecgalapagos.com.ec', clave: 'ClaveSegura1' })
      .expect(200);

    await request(app.getHttpServer())
      .get('/auth/perfil')
      .set('Authorization', `Bearer ${login.body.token}`)
      .expect(200);
  });
});
