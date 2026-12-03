import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { ArregloEntity } from '../src/arreglos/arreglo.entity';
import { AuthModule } from '../src/auth/auth.module';
import { TurnstileService } from '../src/auth/turnstile.service';
import { MailService } from '../src/mail/mail.service';
import { UsuarioEntity } from '../src/usuarios/usuario.entity';
import { UsuariosAdminModule } from '../src/usuarios/usuarios-admin.module';
import { UsuariosModule } from '../src/usuarios/usuarios.module';
import { correosDePrueba, mockMailService } from './mock-correo';
import { mockTurnstileService } from './mock-turnstile';
import {
  codigoDeVerificacionEnviadoA,
  confirmarRegistroDePrueba,
  registrarCuentaDePrueba,
  solicitarRegistroDePrueba,
} from './registro-prueba';

const PRINCIPAL = 'principal.cuentas@gmail.com';
const CLAVE = 'ClaveSegura1';
const MENSAJE_DESHABILITADA = 'Tu cuenta está deshabilitada. Comunícate con el administrador (opción "Contacto").';

// Administración de cuentas: crear una cuenta de usuario y deshabilitarla o habilitarla.
describe('Crear y deshabilitar cuentas (e2e)', () => {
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
  const crear = (token: string, cuerpo: unknown) =>
    request(app.getHttpServer()).post('/admin/usuarios').set(con(token)).send(cuerpo as object);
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
    request(app.getHttpServer()).post('/auth/login').send({ correo, clave });
  const perfil = (token: string) => request(app.getHttpServer()).get('/auth/perfil').set(con(token));
  const invitacionesA = (correo: string) =>
    correosDePrueba.filter((c) => c.destinatario === correo && c.asunto.includes('Te crearon una cuenta'));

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

  describe('crear una cuenta', () => {
    it('exige sesión y ser administrador', async () => {
      await request(app.getHttpServer()).post('/admin/usuarios').send({ correo: 'nuevo@elecgalapagos.com.ec' }).expect(401);
      await crear(tokenAna, { correo: 'nuevo@elecgalapagos.com.ec' }).expect(403);
      expect(await datos.getRepository(UsuarioEntity).findOneBy({ correo: 'nuevo@elecgalapagos.com.ec' })).toBeNull();
    });

    it('crea una cuenta pendiente con solo el correo y le avisa con los pasos para activarla', async () => {
      const correo = 'carla@elecgalapagos.com.ec';
      const res = await crear(tokenPrincipal, { correo }).expect(201);
      expect(res.body).toEqual({ correo, rol: 'usuario', estado: 'pendiente', invitacionEnviada: true });

      const aviso = invitacionesA(correo);
      expect(aviso).toHaveLength(1);
      expect(aviso[0].mensaje).toContain(`El administrador ${PRINCIPAL} te creó una cuenta`);
      expect(aviso[0].mensaje).toContain('"Crear cuenta"');
      // No lleva contraseñas ni códigos: el dueño los obtiene al activar la cuenta.
      expect(aviso[0].mensaje).not.toMatch(/\d{6}/);

      const guardada = await datos.getRepository(UsuarioEntity).findOneByOrFail({ correo });
      expect(guardada).toMatchObject({ correoVerificado: false, habilitada: true, rol: 'usuario', claveHash: '' });
    });

    it('la cuenta nueva aparece en la lista como pendiente', async () => {
      const cuenta = (await listar(tokenPrincipal)).find((c) => c.correo === 'carla@elecgalapagos.com.ec');
      expect(cuenta).toMatchObject({ rol: 'usuario', estado: 'pendiente', habilitada: true });
    });

    it('mientras no se active, no puede ingresar', async () => {
      const res = await iniciarSesion('carla@elecgalapagos.com.ec').expect(403);
      expect(res.body.message).toContain('todavía no está habilitada');
    });

    it('el dueño la activa desde "Crear cuenta": recibe su código, elige su contraseña y entra como usuario común', async () => {
      const correo = 'carla@elecgalapagos.com.ec';
      await solicitarRegistroDePrueba(app, correo).expect(200);
      const res = await confirmarRegistroDePrueba(app, correo, codigoDeVerificacionEnviadoA(correo), CLAVE).expect(201);
      expect(res.body.usuario).toEqual({ correo, rol: 'usuario' });
      await iniciarSesion(correo).expect(200);
      expect((await listar(tokenPrincipal)).find((c) => c.correo === correo)?.estado).toBe('activa');
    });

    it('un administrador no puede crear otro administrador: la cuenta siempre es de usuario', async () => {
      const res = await crear(tokenPrincipal, { correo: 'daniel@elecgalapagos.com.ec', rol: 'admin' }).expect(201);
      expect(res.body.rol).toBe('usuario');
    });

    it('cualquier administrador puede crear cuentas, no solo la principal', async () => {
      await crear(tokenOtroAdmin, { correo: 'elena@elecgalapagos.com.ec' }).expect(201);
      expect(invitacionesA('elena@elecgalapagos.com.ec')[0].mensaje).toContain(`El administrador ${OTRO_ADMIN}`);
    });

    it('quita los espacios y las mayúsculas del correo', async () => {
      const res = await crear(tokenPrincipal, { correo: '  FABIAN@ElecGalapagos.com.ec ' }).expect(201);
      expect(res.body.correo).toBe('fabian@elecgalapagos.com.ec');
    });

    it('rechaza un correo que ya existe, activo o pendiente, sin enviar nada', async () => {
      const antes = correosDePrueba.length;
      const activa = await crear(tokenPrincipal, { correo: ANA }).expect(409);
      expect(activa.body.message).toBe('Ya existe una cuenta con ese correo.');
      await crear(tokenPrincipal, { correo: ANA.toUpperCase() }).expect(409);
      const pendiente = await crear(tokenPrincipal, { correo: 'daniel@elecgalapagos.com.ec' }).expect(409);
      expect(pendiente.body.message).toBe('Esa cuenta ya fue creada y espera que su dueño la active.');
      expect(correosDePrueba).toHaveLength(antes);
    });

    it('con la restricción activa solo acepta correos del dominio institucional, y valida el formato', async () => {
      const antes = correosDePrueba.length;
      const dominio = await crear(tokenPrincipal, { correo: 'persona@gmail.com' }).expect(400);
      expect(dominio.body.message).toContain('@elecgalapagos.com.ec');
      await crear(tokenPrincipal, { correo: '@elecgalapagos.com.ec' }).expect(400);
      await crear(tokenPrincipal, { correo: 'sin-arroba' }).expect(400);
      await crear(tokenPrincipal, {}).expect(400);
      await crear(tokenPrincipal, { correo: 123 }).expect(400);
      await crear(tokenPrincipal, undefined).expect(400);
      expect(correosDePrueba).toHaveLength(antes);
    });

    it('con el modo de pruebas (cualquier dominio) acepta otros correos con formato válido', async () => {
      process.env.PERMITIR_CUALQUIER_CORREO = 'true';
      try {
        await crear(tokenPrincipal, { correo: 'invitada@gmail.com' }).expect(201);
        await crear(tokenPrincipal, { correo: 'sin-arroba' }).expect(400);
      } finally {
        delete process.env.PERMITIR_CUALQUIER_CORREO;
      }
    });

    it('si el aviso no se puede enviar, la cuenta se crea igual y se indica', async () => {
      const original = mockMailService.enviarCorreo;
      mockMailService.enviarCorreo = async () => {
        throw new Error('SMTP caído');
      };
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      try {
        const res = await crear(tokenPrincipal, { correo: 'gabriela@elecgalapagos.com.ec' }).expect(201);
        expect(res.body).toMatchObject({ correo: 'gabriela@elecgalapagos.com.ec', estado: 'pendiente', invitacionEnviada: false });
      } finally {
        mockMailService.enviarCorreo = original;
      }
      expect(await datos.getRepository(UsuarioEntity).findOneBy({ correo: 'gabriela@elecgalapagos.com.ec' })).not.toBeNull();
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

    it('se puede deshabilitar una cuenta pendiente: cancela la invitación y no se puede activar', async () => {
      const correo = 'hector@elecgalapagos.com.ec';
      await crear(tokenPrincipal, { correo }).expect(201);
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
