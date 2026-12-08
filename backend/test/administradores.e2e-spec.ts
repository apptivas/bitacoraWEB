import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { ArregloEntity } from '../src/arreglos/arreglo.entity.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { TurnstileService } from '../src/auth/turnstile.service.js';
import { MailService } from '../src/mail/mail.service.js';
import { UsuarioEntity } from '../src/usuarios/usuario.entity.js';
import { UsuariosAdminModule } from '../src/usuarios/usuarios-admin.module.js';
import { UsuariosModule } from '../src/usuarios/usuarios.module.js';
import { mockMailService } from './mock-correo.js';
import { mockTurnstileService, TOKEN_TURNSTILE_PRUEBA } from './mock-turnstile.js';
import { registrarCuentaDePrueba, solicitarRegistroDePrueba } from './registro-prueba.js';

const PRINCIPAL = 'principal.prueba@gmail.com';

describe('Administrador principal y gestión de administradores (e2e)', () => {
  let app: INestApplication<App>;
  let tokenAdmin: string;
  let tokenOtroAdmin: string;
  let tokenUsuario: string;
  const valorPrincipalOriginal = process.env.ADMINISTRADOR_PRINCIPAL;
  const valorPermitirOriginal = process.env.PERMITIR_CUALQUIER_CORREO;


  beforeAll(async () => {
    // Restricción activa (dominio institucional), con una cuenta principal externa configurada.
    delete process.env.PERMITIR_CUALQUIER_CORREO;
    process.env.ADMINISTRADOR_PRINCIPAL = PRINCIPAL;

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
        UsuariosAdminModule,
      ],
    })
      .overrideProvider(MailService)
      .useValue(mockMailService)
      .overrideProvider(TurnstileService)
      .useValue(mockTurnstileService)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();

    const principal = await registrarCuentaDePrueba(app, PRINCIPAL, 'ClaveSegura1');
    expect(principal.body.usuario.rol).toBe('admin');
    tokenAdmin = principal.body.token;

    const empleado = await registrarCuentaDePrueba(app, 'empleado@elecgalapagos.com.ec', 'ClaveSegura1');
    expect(empleado.body.usuario.rol).toBe('usuario');
    tokenUsuario = empleado.body.token;
  }, 30000);

  afterAll(async () => {
    if (valorPrincipalOriginal === undefined) delete process.env.ADMINISTRADOR_PRINCIPAL;
    else process.env.ADMINISTRADOR_PRINCIPAL = valorPrincipalOriginal;
    if (valorPermitirOriginal === undefined) delete process.env.PERMITIR_CUALQUIER_CORREO;
    else process.env.PERMITIR_CUALQUIER_CORREO = valorPermitirOriginal;
    await app.close();
  });

  it('la cuenta principal entra aunque su dominio no sea institucional', async () => {
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ turnstileToken: TOKEN_TURNSTILE_PRUEBA, correo: PRINCIPAL, clave: 'ClaveSegura1' })
      .expect(200);
    expect(login.body.usuario.rol).toBe('admin');
  });

  it('un correo externo sin rol de administrador sigue bloqueado', async () => {
    await solicitarRegistroDePrueba(app, 'externo@gmail.com').expect(400);
  });

  it('solo un administrador lista las cuentas', async () => {
    await request(app.getHttpServer())
      .get('/admin/usuarios')
      .set('Authorization', `Bearer ${tokenUsuario}`)
      .expect(403);

    const res = await request(app.getHttpServer())
      .get('/admin/usuarios')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    const correos = res.body.map((u: { correo: string }) => u.correo);
    expect(correos).toEqual(expect.arrayContaining([PRINCIPAL, 'empleado@elecgalapagos.com.ec']));
    expect(res.body[0]).not.toHaveProperty('claveHash');
  });

  it('un administrador asigna el rol admin a otra cuenta', async () => {
    await request(app.getHttpServer())
      .patch('/admin/usuarios/empleado%40elecgalapagos.com.ec/rol')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ rol: 'admin' })
      .expect(200);

    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ turnstileToken: TOKEN_TURNSTILE_PRUEBA, correo: 'empleado@elecgalapagos.com.ec', clave: 'ClaveSegura1' })
      .expect(200);
    expect(login.body.usuario.rol).toBe('admin');
    tokenOtroAdmin = login.body.token;

    await request(app.getHttpServer())
      .get('/admin/usuarios')
      .set('Authorization', `Bearer ${login.body.token}`)
      .expect(200);
  });

  it('solo la cuenta principal da o quita el rol de administrador', async () => {
    await request(app.getHttpServer())
      .patch('/admin/usuarios/tercero%40elecgalapagos.com.ec/rol')
      .set('Authorization', `Bearer ${tokenOtroAdmin}`)
      .send({ rol: 'admin' })
      .expect(403);
    await request(app.getHttpServer())
      .patch('/admin/usuarios/empleado%40elecgalapagos.com.ec/rol')
      .set('Authorization', `Bearer ${tokenOtroAdmin}`)
      .send({ rol: 'usuario' })
      .expect(403);
  });

  it('la lista indica a la principal qué cuentas puede cambiar', async () => {
    const porPrincipal = await request(app.getHttpServer())
      .get('/admin/usuarios')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    const empleadoP = porPrincipal.body.find((u: { correo: string }) => u.correo === 'empleado@elecgalapagos.com.ec');
    const principalP = porPrincipal.body.find((u: { correo: string }) => u.correo === PRINCIPAL);
    expect(empleadoP.puedeCambiarRol).toBe(true);
    expect(principalP.puedeCambiarRol).toBe(false);

    const porOtro = await request(app.getHttpServer())
      .get('/admin/usuarios')
      .set('Authorization', `Bearer ${tokenOtroAdmin}`)
      .expect(200);
    expect(porOtro.body.every((u: { puedeCambiarRol: boolean }) => u.puedeCambiarRol === false)).toBe(true);
  });

  it('el rol del administrador principal no se puede cambiar', async () => {
    await request(app.getHttpServer())
      .patch(`/admin/usuarios/${encodeURIComponent(PRINCIPAL)}/rol`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ rol: 'usuario' })
      .expect(403);
  });

  it('valida el rol y responde 404 si la cuenta no existe', async () => {
    await request(app.getHttpServer())
      .patch('/admin/usuarios/nadie%40elecgalapagos.com.ec/rol')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ rol: 'admin' })
      .expect(404);

    await request(app.getHttpServer())
      .patch('/admin/usuarios/empleado%40elecgalapagos.com.ec/rol')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ rol: 'superusuario' })
      .expect(400);
  });
});
