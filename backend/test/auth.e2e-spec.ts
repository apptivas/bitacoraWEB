import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken, TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { Repository } from 'typeorm';
import { ArregloEntity } from '../src/arreglos/arreglo.entity';
import { AuthModule } from '../src/auth/auth.module';
import { UsuarioEntity } from '../src/usuarios/usuario.entity';
import { UsuariosModule } from '../src/usuarios/usuarios.module';
import { UsuariosService } from '../src/usuarios/usuarios.service';
import { MailService } from '../src/mail/mail.service';
import { correosDePrueba, mockMailService } from './mock-correo';
import { mockTurnstileService } from './mock-turnstile';
import { codigoDeVerificacionEnviadoA, confirmarRegistroDePrueba, solicitarRegistroDePrueba } from './registro-prueba';
import { TurnstileService } from '../src/auth/turnstile.service';

describe('Autenticación (e2e)', () => {
  let app: INestApplication<App>;
  let usuarios: Repository<UsuarioEntity>;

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
    usuarios = app.get(getRepositoryToken(UsuarioEntity));
  });

  afterAll(async () => {
    await app.close();
  });

  const correo = 'tecnico@elecgalapagos.com.ec';
  const clave = 'clave-segura-1';

  // Crear una cuenta tiene dos pasos: el código de verificación llega al correo y solo con él se elige la contraseña.
  it('crea la cuenta en dos pasos: el correo recibe un código y con él se elige la contraseña', async () => {
    const paso1 = await solicitarRegistroDePrueba(app, correo).expect(200);
    expect(paso1.body.mensaje).toContain(`Te enviamos un código de 6 dígitos a ${correo}`);

    // El correo de verificación lleva el código y no incluye ninguna contraseña.
    const enviado = correosDePrueba.find((c) => c.destinatario === correo && c.asunto.includes('Verifica tu correo'));
    expect(enviado?.mensaje).toContain(`Hola, ${correo}`);
    expect(enviado?.mensaje).toMatch(/Tu código de verificación es: \d{6}/);

    // Mientras no se verifica, la cuenta existe pero no puede ingresar ni tiene sesión.
    const pendiente = await request(app.getHttpServer()).post('/auth/login').send({ correo, clave }).expect(403);
    expect(pendiente.body.message).toContain('todavía no está habilitada');

    const paso2 = await confirmarRegistroDePrueba(app, correo, codigoDeVerificacionEnviadoA(correo), clave).expect(201);
    expect(paso2.body.token).toEqual(expect.any(String));
    expect(paso2.body.usuario).toEqual({ correo, rol: 'usuario' });
  });

  it('envía un correo de bienvenida al habilitar la cuenta, sin incluir la contraseña', () => {
    const bienvenidaEnviada = correosDePrueba.find((c) => c.destinatario === correo && c.asunto.includes('Bienvenido'));

    expect(bienvenidaEnviada?.mensaje).toContain(`Hola, ${correo}`);
    expect(bienvenidaEnviada?.mensaje).not.toContain(clave);
  });

  it('el código de verificación no se guarda en claro en la base de datos', async () => {
    const otro = 'oculto@elecgalapagos.com.ec';
    await solicitarRegistroDePrueba(app, otro).expect(200);
    const guardado = await usuarios.findOneByOrFail({ correo: otro });
    expect(guardado.correoVerificado).toBe(false);
    expect(guardado.claveHash).toBe('');
    expect(guardado.recuperacionHash).toMatch(/^scrypt\$/);
    expect(guardado.recuperacionHash).not.toContain(codigoDeVerificacionEnviadoA(otro));
  });

  it('rechaza pedir el código sin token de Turnstile o con un token inválido', async () => {
    await request(app.getHttpServer())
      .post('/auth/registro')
      .send({ correo: 'bot@elecgalapagos.com.ec' })
      .expect(400);

    const res = await request(app.getHttpServer())
      .post('/auth/registro')
      .send({ correo: 'bot@elecgalapagos.com.ec', turnstileToken: 'token-falso' })
      .expect(400);
    expect(res.body.message).toContain('verificación de seguridad');
    // Sin la verificación de seguridad no se creó ninguna cuenta ni se envió nada.
    expect(correosDePrueba.some((c) => c.destinatario === 'bot@elecgalapagos.com.ec')).toBe(false);
    expect(await usuarios.findOneBy({ correo: 'bot@elecgalapagos.com.ec' })).toBeNull();
  });

  it('rechaza un correo de otro dominio y no envía nada', async () => {
    await solicitarRegistroDePrueba(app, 'alguien@gmail.com').expect(400);
    expect(correosDePrueba.some((c) => c.destinatario === 'alguien@gmail.com')).toBe(false);
  });

  it('no permite crear dos veces la misma cuenta, sin importar mayúsculas', async () => {
    await solicitarRegistroDePrueba(app, correo.toUpperCase()).expect(409);
  });

  it('un código equivocado no habilita la cuenta, y el mensaje no dice qué falló', async () => {
    const nuevo = 'equivocado@elecgalapagos.com.ec';
    await solicitarRegistroDePrueba(app, nuevo).expect(200);
    const codigo = codigoDeVerificacionEnviadoA(nuevo);
    const malo = codigo === '000000' ? '000001' : '000000';

    const res = await confirmarRegistroDePrueba(app, nuevo, malo, clave).expect(400);
    expect(res.body.message).toBe('El código no es válido o ya venció. Pide uno nuevo.');
    await request(app.getHttpServer()).post('/auth/login').send({ correo: nuevo, clave }).expect(403);
    // Con una cuenta que no existe responde exactamente lo mismo.
    const inexistente = await confirmarRegistroDePrueba(app, 'no-existe@elecgalapagos.com.ec', malo, clave).expect(400);
    expect(inexistente.body.message).toBe(res.body.message);
  });

  it('tras 5 intentos fallidos el código deja de servir, aunque después se escriba el correcto', async () => {
    const nuevo = 'intentos@elecgalapagos.com.ec';
    await solicitarRegistroDePrueba(app, nuevo).expect(200);
    const codigo = codigoDeVerificacionEnviadoA(nuevo);
    const malo = codigo === '000000' ? '000001' : '000000';
    for (let i = 0; i < 5; i++) await confirmarRegistroDePrueba(app, nuevo, malo, clave).expect(400);
    await confirmarRegistroDePrueba(app, nuevo, codigo, clave).expect(400);
  });

  it('un código vencido no sirve', async () => {
    const nuevo = 'vencido@elecgalapagos.com.ec';
    await solicitarRegistroDePrueba(app, nuevo).expect(200);
    const codigo = codigoDeVerificacionEnviadoA(nuevo);
    await usuarios.update({ correo: nuevo }, { recuperacionExpira: new Date(Date.now() - 1000) });
    await confirmarRegistroDePrueba(app, nuevo, codigo, clave).expect(400);
  });

  it('el código sirve una sola vez', async () => {
    const nuevo = 'unavez@elecgalapagos.com.ec';
    await solicitarRegistroDePrueba(app, nuevo).expect(200);
    const codigo = codigoDeVerificacionEnviadoA(nuevo);
    await confirmarRegistroDePrueba(app, nuevo, codigo, clave).expect(201);
    // La cuenta ya está habilitada: el mismo código no cambia su contraseña.
    await confirmarRegistroDePrueba(app, nuevo, codigo, 'otra-clave-3').expect(400);
    await request(app.getHttpServer()).post('/auth/login').send({ correo: nuevo, clave }).expect(200);
  });

  it('una contraseña demasiado corta se rechaza sin gastar el código', async () => {
    const nuevo = 'corta@elecgalapagos.com.ec';
    await solicitarRegistroDePrueba(app, nuevo).expect(200);
    const codigo = codigoDeVerificacionEnviadoA(nuevo);
    await confirmarRegistroDePrueba(app, nuevo, codigo, '123').expect(400);
    await confirmarRegistroDePrueba(app, nuevo, codigo, clave).expect(201);
  });

  it('valida los datos del paso 2', async () => {
    await confirmarRegistroDePrueba(app, correo, '12ab56', clave).expect(400);
    await confirmarRegistroDePrueba(app, correo, '12345', clave).expect(400);
    await request(app.getHttpServer()).post('/auth/registro/confirmar').send({ correo }).expect(400);
  });

  it('no envía otro código si se pide de nuevo antes de un minuto, y después reemplaza al anterior', async () => {
    const nuevo = 'reenvio@elecgalapagos.com.ec';
    await solicitarRegistroDePrueba(app, nuevo).expect(200);
    await solicitarRegistroDePrueba(app, nuevo).expect(200);
    await solicitarRegistroDePrueba(app, nuevo).expect(200);
    expect(correosDePrueba.filter((c) => c.destinatario === nuevo && c.asunto.includes('Verifica tu correo'))).toHaveLength(1);

    const primero = codigoDeVerificacionEnviadoA(nuevo);
    await usuarios.update({ correo: nuevo }, { recuperacionSolicitadaEn: new Date(Date.now() - 61_000) });
    await solicitarRegistroDePrueba(app, nuevo).expect(200);
    const segundo = codigoDeVerificacionEnviadoA(nuevo);
    if (segundo !== primero) await confirmarRegistroDePrueba(app, nuevo, primero, clave).expect(400);
    await confirmarRegistroDePrueba(app, nuevo, segundo, clave).expect(201);
  });

  it('si el correo no se puede enviar avisa con 503 y permite intentarlo de nuevo enseguida', async () => {
    const nuevo = 'sincorreo@elecgalapagos.com.ec';
    const original = mockMailService.enviarCorreo;
    mockMailService.enviarCorreo = async () => {
      throw new Error('SMTP caído');
    };
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const res = await solicitarRegistroDePrueba(app, nuevo).expect(503);
      expect(res.body.message).toContain('No pudimos enviar el correo de verificación');
    } finally {
      mockMailService.enviarCorreo = original;
      jest.restoreAllMocks();
    }
    // Sin esperar el minuto: el envío falló, así que se puede pedir otra vez.
    await solicitarRegistroDePrueba(app, nuevo).expect(200);
    await confirmarRegistroDePrueba(app, nuevo, codigoDeVerificacionEnviadoA(nuevo), clave).expect(201);
  });

  it('las cuentas pendientes no aparecen en la lista de cuentas del sistema', async () => {
    const pendiente = 'pendiente-lista@elecgalapagos.com.ec';
    await solicitarRegistroDePrueba(app, pendiente).expect(200);
    const cuentas = await app.get(UsuariosService).listar();
    expect(cuentas.some((c) => c.correo === pendiente)).toBe(false);
    expect(cuentas.some((c) => c.correo === correo)).toBe(true);
  });

  it('una cuenta pendiente no recibe código de recuperación de contraseña', async () => {
    const pendiente = 'pendiente-recuperar@elecgalapagos.com.ec';
    await solicitarRegistroDePrueba(app, pendiente).expect(200);
    const antes = correosDePrueba.length;
    await request(app.getHttpServer()).post('/auth/recuperar').send({ correo: pendiente }).expect(200);
    expect(correosDePrueba).toHaveLength(antes);
  });

  it('la cuenta ya habilitada que olvida su contraseña sigue usando la recuperación', async () => {
    await request(app.getHttpServer()).post('/auth/recuperar').send({ correo }).expect(200);
    expect(correosDePrueba.some((c) => c.destinatario === correo && c.asunto.includes('recuperar tu contraseña'))).toBe(true);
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
