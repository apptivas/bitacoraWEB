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
import { UsuarioEntity } from '../src/usuarios/usuario.entity.js';
import { UsuariosAdminModule } from '../src/usuarios/usuarios-admin.module.js';
import { UsuariosModule } from '../src/usuarios/usuarios.module.js';
import { correosDePrueba, mockMailService } from './mock-correo.js';
import { mockTurnstileService, TOKEN_TURNSTILE_PRUEBA } from './mock-turnstile.js';
import {
  codigoDeVerificacionEnviadoA,
  confirmarRegistroDePrueba,
  registrarCuentaDePrueba,
  solicitarRegistroDePrueba,
} from './registro-prueba.js';

const PRINCIPAL = 'principal.cuentas@gmail.com';
const CLAVE = 'ClaveSegura1';
const MENSAJE_DESHABILITADA = 'Tu cuenta está deshabilitada. Comunícate con el administrador (opción "Contacto").';

// Administración de cuentas: restablecer la contraseña de un usuario y deshabilitar o habilitar cuentas.
describe('Restablecer contraseñas y deshabilitar cuentas (e2e)', () => {
  let app: INestApplication<App>;
  let datos: DataSource;
  let tokenPrincipal: string;
  let tokenOtroAdmin: string;
  let tokenAna: string;
  const valorPrincipalOriginal = process.env.ADMINISTRADOR_PRINCIPAL;
  const valorPermitirOriginal = process.env.PERMITIR_CUALQUIER_CORREO;

  const ANA = 'ana@elecgalapagos.com.ec';
  const BETO = 'beto@elecgalapagos.com.ec';
  const OTRO_ADMIN = 'otro.admin@elecgalapagos.com.ec';

  const con = (token: string) => ({ Authorization: `Bearer ${token}` });
  const habilitada = (token: string, correo: string, valor: unknown) =>
    request(app.getHttpServer())
      .patch(`/admin/usuarios/${encodeURIComponent(correo)}/habilitada`)
      .set(con(token))
      .send({ habilitada: valor });
  const listar = async (token: string) =>
    (await request(app.getHttpServer()).get('/admin/usuarios').set(con(token)).expect(200)).body as {
      correo: string;
      rol: string;
      estado: string;
      habilitada: boolean;
      puedeDeshabilitar: boolean;
    }[];
  const iniciarSesion = (correo: string, clave = CLAVE) =>
    request(app.getHttpServer()).post('/auth/login').send({ turnstileToken: TOKEN_TURNSTILE_PRUEBA, correo, clave });
  const perfil = (token: string) => request(app.getHttpServer()).get('/auth/perfil').set(con(token));

  beforeAll(async () => {
    // Restricción de dominio activa, con una cuenta principal externa.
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
    datos = moduleRef.get<DataSource>(getDataSourceToken());

    tokenPrincipal = (await registrarCuentaDePrueba(app, PRINCIPAL, CLAVE)).body.token as string;
    tokenAna = (await registrarCuentaDePrueba(app, ANA, CLAVE)).body.token as string;
    await registrarCuentaDePrueba(app, BETO, CLAVE);
    tokenOtroAdmin = (await registrarCuentaDePrueba(app, OTRO_ADMIN, CLAVE)).body.token as string;
    // La principal da el rol de administrador a otra cuenta.
    await request(app.getHttpServer())
      .patch(`/admin/usuarios/${OTRO_ADMIN}/rol`)
      .set(con(tokenPrincipal))
      .send({ rol: 'admin' })
      .expect(200);
  }, 30000);

  afterAll(async () => {
    if (valorPrincipalOriginal === undefined) delete process.env.ADMINISTRADOR_PRINCIPAL;
    else process.env.ADMINISTRADOR_PRINCIPAL = valorPrincipalOriginal;
    if (valorPermitirOriginal === undefined) delete process.env.PERMITIR_CUALQUIER_CORREO;
    else process.env.PERMITIR_CUALQUIER_CORREO = valorPermitirOriginal;
    await app.close();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('restablecer la contraseña de una cuenta', () => {
    const OLVIDADIZA = 'olvidadiza@elecgalapagos.com.ec';
    const restablecer = (token: string, correo: string) =>
      request(app.getHttpServer()).post(`/admin/usuarios/${encodeURIComponent(correo)}/restablecer-clave`).set(con(token));
    const correosDeClaveA = (correo: string) =>
      correosDePrueba.filter((c) => c.destinatario === correo && c.asunto.includes('Tu contraseña temporal'));

    beforeAll(async () => {
      await registrarCuentaDePrueba(app, OLVIDADIZA, CLAVE);
    });

    it('exige sesión y ser administrador', async () => {
      await request(app.getHttpServer()).post(`/admin/usuarios/${OLVIDADIZA}/restablecer-clave`).expect(401);
      await restablecer(tokenAna, OLVIDADIZA).expect(403);
      await iniciarSesion(OLVIDADIZA).expect(200);
    });

    it('genera una contraseña temporal válida, se la envía por correo y la entrega al administrador', async () => {
      const res = await restablecer(tokenOtroAdmin, OLVIDADIZA).expect(201);
      expect(res.body).toMatchObject({ correo: OLVIDADIZA, correoEnviado: true });
      const temporal = res.body.claveTemporal as string;
      expect(temporal).toMatch(/^[A-Za-z0-9]{10}$/);

      const correos = correosDeClaveA(OLVIDADIZA);
      expect(correos).toHaveLength(1);
      expect(correos[0].mensaje).toContain(temporal);
      expect(correos[0].mensaje).toContain('"¿Olvidaste tu contraseña?"');

      // La anterior deja de servir y la temporal entra.
      const vieja = await iniciarSesion(OLVIDADIZA).expect(401);
      expect(vieja.body.message).toBe('Correo o contraseña incorrectos.');
      await iniciarSesion(OLVIDADIZA, temporal).expect(200);
    });

    it('cada vez genera una contraseña distinta', async () => {
      const a = (await restablecer(tokenPrincipal, OLVIDADIZA).expect(201)).body.claveTemporal as string;
      const b = (await restablecer(tokenPrincipal, OLVIDADIZA).expect(201)).body.claveTemporal as string;
      expect(a).not.toBe(b);
      await iniciarSesion(OLVIDADIZA, a).expect(401);
      await iniciarSesion(OLVIDADIZA, b).expect(200);
    });

    it('el correo de la ruta no distingue mayúsculas ni espacios', async () => {
      const res = await restablecer(tokenPrincipal, ` ${OLVIDADIZA.toUpperCase()} `).expect(201);
      expect(res.body.correo).toBe(OLVIDADIZA);
    });

    it('anula un código de recuperación que estuviera pendiente', async () => {
      await request(app.getHttpServer()).post('/auth/recuperar').send({ correo: OLVIDADIZA }).expect(200);
      const codigo = correosDePrueba.filter((c) => c.destinatario === OLVIDADIZA && c.asunto.includes('Código para recuperar')).pop()!
        .mensaje.match(/\b\d{6}\b/)![0];
      await restablecer(tokenPrincipal, OLVIDADIZA).expect(201);
      const res = await request(app.getHttpServer())
        .post('/auth/restablecer')
        .send({ correo: OLVIDADIZA, codigo, clave: 'OtraClave123' })
        .expect(400);
      expect(res.body.message).toContain('código');
    });

    it('si el correo no se puede enviar, la contraseña igual cambia y se indica', async () => {
      const original = mockMailService.enviarCorreo;
      mockMailService.enviarCorreo = async () => {
        throw new Error('SMTP caído');
      };
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      try {
        const res = await restablecer(tokenPrincipal, OLVIDADIZA).expect(201);
        expect(res.body.correoEnviado).toBe(false);
        await iniciarSesion(OLVIDADIZA, res.body.claveTemporal as string).expect(200);
      } finally {
        mockMailService.enviarCorreo = original;
      }
    });

    it('no existe la cuenta: 404', async () => {
      await restablecer(tokenPrincipal, 'nadie@elecgalapagos.com.ec').expect(404);
    });

    it('no se puede restablecer la propia contraseña: se usa "¿Olvidaste tu contraseña?"', async () => {
      const res = await restablecer(tokenOtroAdmin, OTRO_ADMIN).expect(403);
      expect(res.body.message).toContain('¿Olvidaste tu contraseña?');
      await restablecer(tokenPrincipal, PRINCIPAL).expect(403);
    });

    it('la contraseña de la cuenta principal no se restablece, ni siquiera por otro administrador', async () => {
      const res = await restablecer(tokenOtroAdmin, PRINCIPAL).expect(403);
      expect(res.body.message).toContain('administrador principal');
      await iniciarSesion(PRINCIPAL).expect(200);
    });

    it('un administrador común no restablece la de otro administrador; la principal sí', async () => {
      await registrarCuentaDePrueba(app, 'jefe.olvidadizo@elecgalapagos.com.ec', CLAVE);
      await request(app.getHttpServer())
        .patch('/admin/usuarios/jefe.olvidadizo@elecgalapagos.com.ec/rol')
        .set(con(tokenPrincipal))
        .send({ rol: 'admin' })
        .expect(200);
      const res = await restablecer(tokenOtroAdmin, 'jefe.olvidadizo@elecgalapagos.com.ec').expect(403);
      expect(res.body.message).toBe('Solo el administrador principal puede restablecer la contraseña de otro administrador.');
      await restablecer(tokenPrincipal, 'jefe.olvidadizo@elecgalapagos.com.ec').expect(201);
    });

    it('no restablece una cuenta pendiente ni una deshabilitada', async () => {
      const pendiente = 'pendiente.clave@elecgalapagos.com.ec';
      await solicitarRegistroDePrueba(app, pendiente).expect(200);
      const a = await restablecer(tokenPrincipal, pendiente).expect(409);
      expect(a.body.message).toContain('todavía no fue activada');

      await registrarCuentaDePrueba(app, 'bloqueada.clave@elecgalapagos.com.ec', CLAVE);
      await habilitada(tokenPrincipal, 'bloqueada.clave@elecgalapagos.com.ec', false).expect(200);
      const b = await restablecer(tokenPrincipal, 'bloqueada.clave@elecgalapagos.com.ec').expect(409);
      expect(b.body.message).toContain('deshabilitada');
    });

    it('el servidor indica en qué cuentas se puede restablecer la contraseña', async () => {
      const comoAdmin = (await listar(tokenOtroAdmin)) as { correo: string; puedeRestablecerClave: boolean }[];
      expect(comoAdmin.find((c) => c.correo === OLVIDADIZA)?.puedeRestablecerClave).toBe(true);
      expect(comoAdmin.find((c) => c.correo === PRINCIPAL)?.puedeRestablecerClave).toBe(false);
      expect(comoAdmin.find((c) => c.correo === OTRO_ADMIN)?.puedeRestablecerClave).toBe(false);
      expect(comoAdmin.find((c) => c.correo === 'pendiente.clave@elecgalapagos.com.ec')?.puedeRestablecerClave).toBe(false);
      expect(comoAdmin.find((c) => c.correo === 'bloqueada.clave@elecgalapagos.com.ec')?.puedeRestablecerClave).toBe(false);
    });
  });

  describe('deshabilitar y habilitar una cuenta', () => {
    it('exige sesión y ser administrador', async () => {
      await request(app.getHttpServer()).patch(`/admin/usuarios/${BETO}/habilitada`).send({ habilitada: false }).expect(401);
      await habilitada(tokenAna, BETO, false).expect(403);
      expect((await listar(tokenPrincipal)).find((c) => c.correo === BETO)?.estado).toBe('activa');
    });

    it('valida lo que se envía y que la cuenta exista', async () => {
      for (const valor of [undefined, 'false', 0, null]) {
        await habilitada(tokenPrincipal, BETO, valor).expect(400);
      }
      await habilitada(tokenPrincipal, 'nadie@elecgalapagos.com.ec', false).expect(404);
    });

    it('al deshabilitar una cuenta, deja de entrar y su sesión abierta deja de servir al instante', async () => {
      // Beto tiene sesión abierta.
      const sesion = await iniciarSesion(BETO).expect(200);
      const tokenBeto = sesion.body.token as string;
      await perfil(tokenBeto).expect(200);

      const res = await habilitada(tokenPrincipal, BETO, false).expect(200);
      expect(res.body).toEqual({ correo: BETO, habilitada: false });
      expect((await listar(tokenPrincipal)).find((c) => c.correo === BETO)).toMatchObject({ estado: 'deshabilitada', habilitada: false });

      // La sesión que ya tenía abierta se corta, con el aviso claro.
      const cortada = await perfil(tokenBeto).expect(403);
      expect(cortada.body.message).toBe(MENSAJE_DESHABILITADA);
      // No entra con su contraseña correcta, y se le explica por qué. Con una incorrecta, el error de siempre.
      const login = await iniciarSesion(BETO).expect(403);
      expect(login.body.message).toBe(MENSAJE_DESHABILITADA);
      const mal = await iniciarSesion(BETO, 'ClaveIncorrecta1').expect(401);
      expect(mal.body.message).toBe('Correo o contraseña incorrectos.');
    });

    it('una cuenta deshabilitada no recibe códigos de recuperación ni puede volver a registrarse', async () => {
      const antes = correosDePrueba.length;
      const recuperar = await request(app.getHttpServer()).post('/auth/recuperar').send({ correo: BETO }).expect(200);
      // Responde igual que con cualquier cuenta, sin revelar nada, y no envía nada.
      expect(recuperar.body.mensaje).toContain('te enviamos un código de 6 dígitos');
      expect(correosDePrueba).toHaveLength(antes);

      // Se le dice que está deshabilitada (la cuenta ya existe: el registro no revela nada nuevo).
      const registro = await solicitarRegistroDePrueba(app, BETO).expect(409);
      expect(registro.body.message).toBe(MENSAJE_DESHABILITADA);
    });

    it('al volver a habilitarla, entra otra vez y su sesión anterior vuelve a servir', async () => {
      const antiguo = (await iniciarSesion(ANA).expect(200)).body.token as string;
      await habilitada(tokenPrincipal, ANA, false).expect(200);
      await perfil(antiguo).expect(403);
      await iniciarSesion(ANA).expect(403);

      const res = await habilitada(tokenPrincipal, ANA, true).expect(200);
      expect(res.body).toEqual({ correo: ANA, habilitada: true });
      await iniciarSesion(ANA).expect(200);
      await perfil(antiguo).expect(200);
      expect((await listar(tokenPrincipal)).find((c) => c.correo === ANA)?.estado).toBe('activa');
    });

    it('el correo de la ruta no distingue mayúsculas ni espacios', async () => {
      await habilitada(tokenPrincipal, ` ${BETO.toUpperCase()} `, true).expect(200);
      await iniciarSesion(BETO).expect(200);
    });

    it('no se puede deshabilitar la propia cuenta', async () => {
      const res = await habilitada(tokenOtroAdmin, OTRO_ADMIN, false).expect(403);
      expect(res.body.message).toBe('No puedes deshabilitar tu propia cuenta.');
      await habilitada(tokenPrincipal, PRINCIPAL, false).expect(403);
    });

    it('la cuenta del administrador principal no se puede deshabilitar, ni siquiera por otro administrador', async () => {
      const res = await habilitada(tokenOtroAdmin, PRINCIPAL, false).expect(403);
      expect(res.body.message).toBe('La cuenta del administrador principal no se puede deshabilitar.');
      await perfil(tokenPrincipal).expect(200);
    });

    it('un administrador común deshabilita a los usuarios, pero no a otro administrador', async () => {
      await habilitada(tokenOtroAdmin, BETO, false).expect(200);
      await habilitada(tokenOtroAdmin, BETO, true).expect(200);

      // Otro administrador (creado por la principal).
      await registrarCuentaDePrueba(app, 'tercer.admin@elecgalapagos.com.ec', CLAVE);
      await request(app.getHttpServer())
        .patch('/admin/usuarios/tercer.admin@elecgalapagos.com.ec/rol')
        .set(con(tokenPrincipal))
        .send({ rol: 'admin' })
        .expect(200);
      const res = await habilitada(tokenOtroAdmin, 'tercer.admin@elecgalapagos.com.ec', false).expect(403);
      expect(res.body.message).toBe('Solo el administrador principal puede deshabilitar a otro administrador.');
    });

    it('la principal sí deshabilita a otro administrador, que pierde su sesión; solo ella lo vuelve a habilitar', async () => {
      await habilitada(tokenPrincipal, OTRO_ADMIN, false).expect(200);
      await request(app.getHttpServer()).get('/admin/usuarios').set(con(tokenOtroAdmin)).expect(403);
      await iniciarSesion(OTRO_ADMIN).expect(403);

      // Otro administrador no puede devolverle el acceso.
      const otro = (await iniciarSesion('tercer.admin@elecgalapagos.com.ec').expect(200)).body.token as string;
      const res = await habilitada(otro, OTRO_ADMIN, true).expect(403);
      expect(res.body.message).toBe('Solo el administrador principal puede habilitar a otro administrador.');

      await habilitada(tokenPrincipal, OTRO_ADMIN, true).expect(200);
      await request(app.getHttpServer()).get('/admin/usuarios').set(con(tokenOtroAdmin)).expect(200);
    });

    it('el servidor indica a quién se puede deshabilitar desde cada cuenta', async () => {
      const comoPrincipal = await listar(tokenPrincipal);
      expect(comoPrincipal.find((c) => c.correo === PRINCIPAL)?.puedeDeshabilitar).toBe(false);
      expect(comoPrincipal.find((c) => c.correo === ANA)?.puedeDeshabilitar).toBe(true);
      expect(comoPrincipal.find((c) => c.correo === OTRO_ADMIN)?.puedeDeshabilitar).toBe(true);

      const comoAdmin = await listar(tokenOtroAdmin);
      expect(comoAdmin.find((c) => c.correo === PRINCIPAL)?.puedeDeshabilitar).toBe(false);
      expect(comoAdmin.find((c) => c.correo === OTRO_ADMIN)?.puedeDeshabilitar).toBe(false);
      expect(comoAdmin.find((c) => c.correo === 'tercer.admin@elecgalapagos.com.ec')?.puedeDeshabilitar).toBe(false);
      expect(comoAdmin.find((c) => c.correo === ANA)?.puedeDeshabilitar).toBe(true);
    });

    it('se puede deshabilitar una cuenta pendiente: no se puede activar', async () => {
      const correo = 'hector@elecgalapagos.com.ec';
      await solicitarRegistroDePrueba(app, correo).expect(200);
      await habilitada(tokenPrincipal, correo, false).expect(200);
      expect((await listar(tokenPrincipal)).find((c) => c.correo === correo)?.estado).toBe('deshabilitada');

      // Ya no puede pedir el código para activarla.
      const res = await solicitarRegistroDePrueba(app, correo).expect(409);
      expect(res.body.message).toBe(MENSAJE_DESHABILITADA);
      // Y si ya tenía un código, tampoco sirve.
      await habilitada(tokenPrincipal, correo, true).expect(200);
      await solicitarRegistroDePrueba(app, correo).expect(200);
      const codigo = codigoDeVerificacionEnviadoA(correo);
      await habilitada(tokenPrincipal, correo, false).expect(200);
      await confirmarRegistroDePrueba(app, correo, codigo, CLAVE).expect(400);
    });
  });

  describe('la sesión depende de la cuenta, no solo del token', () => {
    it('si la cuenta se borra, su token deja de servir', async () => {
      await registrarCuentaDePrueba(app, 'borrada@elecgalapagos.com.ec', CLAVE);
      const token = (await iniciarSesion('borrada@elecgalapagos.com.ec').expect(200)).body.token as string;
      await perfil(token).expect(200);
      await datos.getRepository(UsuarioEntity).delete({ correo: 'borrada@elecgalapagos.com.ec' });
      const res = await perfil(token).expect(401);
      expect(res.body.message).toBe('Sesión no válida o expirada.');
    });

    it('el rol es siempre el vigente: si deja de ser administrador, sus rutas se cierran al instante', async () => {
      await registrarCuentaDePrueba(app, 'temporal.admin@elecgalapagos.com.ec', CLAVE);
      await request(app.getHttpServer())
        .patch('/admin/usuarios/temporal.admin@elecgalapagos.com.ec/rol')
        .set(con(tokenPrincipal))
        .send({ rol: 'admin' })
        .expect(200);
      const token = (await iniciarSesion('temporal.admin@elecgalapagos.com.ec').expect(200)).body.token as string;
      await request(app.getHttpServer()).get('/admin/usuarios').set(con(token)).expect(200);

      await request(app.getHttpServer())
        .patch('/admin/usuarios/temporal.admin@elecgalapagos.com.ec/rol')
        .set(con(tokenPrincipal))
        .send({ rol: 'usuario' })
        .expect(200);
      // Con el mismo token, que decía "admin".
      await request(app.getHttpServer()).get('/admin/usuarios').set(con(token)).expect(403);
    });

    it('las cuentas anteriores a esta función quedan habilitadas', async () => {
      // La columna tiene como valor por defecto "habilitada": una fila creada sin indicarla lo está.
      await datos.getRepository(UsuarioEntity).insert({ correo: 'vieja@elecgalapagos.com.ec', claveHash: 'scrypt$00$00', rol: 'usuario' });
      const cuenta = await datos.getRepository(UsuarioEntity).findOneByOrFail({ correo: 'vieja@elecgalapagos.com.ec' });
      expect(cuenta.habilitada).toBe(true);
      expect((await listar(tokenPrincipal)).find((c) => c.correo === 'vieja@elecgalapagos.com.ec')?.estado).toBe('activa');
    });
  });
});
