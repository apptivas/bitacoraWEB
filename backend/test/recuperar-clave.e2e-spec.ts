import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken, TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { Repository } from 'typeorm';
import { ArregloEntity } from '../src/arreglos/arreglo.entity.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { TurnstileService } from '../src/auth/turnstile.service.js';
import { MailService } from '../src/mail/mail.service.js';
import { UsuarioEntity } from '../src/usuarios/usuario.entity.js';
import { UsuariosModule } from '../src/usuarios/usuarios.module.js';
import { correosDePrueba, mockMailService } from './mock-correo.js';
import { mockTurnstileService, TOKEN_TURNSTILE_PRUEBA } from './mock-turnstile.js';
import { registrarCuentaDePrueba } from './registro-prueba.js';

// Recuperar la contraseña: se pide un código de 6 dígitos al correo y con él se elige una contraseña nueva.
describe('Recuperar la contraseña (e2e)', () => {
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

  beforeEach(() => {
    correosDePrueba.length = 0;
  });

  const claveInicial = 'ClaveInicial1';
  const claveNueva = 'ClaveNueva2';
  let contador = 0;

  // Crea una cuenta nueva (cada prueba usa la suya) y deja vacía la lista de correos.
  async function crearCuenta(): Promise<string> {
    const correo = `tecnico${++contador}@elecgalapagos.com.ec`;
    await registrarCuentaDePrueba(app, correo, claveInicial);
    correosDePrueba.length = 0;
    return correo;
  }

  const pedirCodigo = (correo: string) => request(app.getHttpServer()).post('/auth/recuperar').send({ correo });
  const restablecer = (correo: string, codigo: string, clave: string) =>
    request(app.getHttpServer()).post('/auth/restablecer').send({ correo, codigo, clave });
  const iniciarSesion = (correo: string, clave: string) =>
    request(app.getHttpServer()).post('/auth/login').send({ turnstileToken: TOKEN_TURNSTILE_PRUEBA, correo, clave });

  // El código llega en el cuerpo del correo: "Tu código es: 123456".
  function codigoEnviadoA(correo: string): string {
    const correoCodigo = correosDePrueba.find((c) => c.destinatario === correo && c.asunto.includes('Código para recuperar'));
    const coincidencia = /Tu código es: (\d{6})/.exec(correoCodigo?.mensaje ?? '');
    if (!coincidencia) throw new Error('No se envió un código a ' + correo);
    return coincidencia[1];
  }

  it('pide un código, lo recibe por correo y cambia la contraseña', async () => {
    const correo = await crearCuenta();
    const respuesta = await pedirCodigo(correo).expect(200);
    expect(respuesta.body.mensaje).toContain('te enviamos un código de 6 dígitos');

    const codigo = codigoEnviadoA(correo);
    expect(codigo).toMatch(/^\d{6}$/);

    const cambio = await restablecer(correo, codigo, claveNueva).expect(200);
    expect(cambio.body.mensaje).toContain('Ya puedes iniciar sesión');

    // La contraseña nueva funciona y la anterior ya no.
    await iniciarSesion(correo, claveNueva).expect(200);
    await iniciarSesion(correo, claveInicial).expect(401);
    // Y llega un aviso del cambio.
    expect(correosDePrueba.some((c) => c.destinatario === correo && c.asunto.includes('contraseña fue actualizada'))).toBe(true);
  });

  it('el código no se guarda en claro en la base de datos', async () => {
    const correo = await crearCuenta();
    await pedirCodigo(correo).expect(200);
    const codigo = codigoEnviadoA(correo);
    const guardado = await usuarios.findOneByOrFail({ correo });
    expect(guardado.recuperacionHash).toMatch(/^scrypt\$/);
    expect(guardado.recuperacionHash).not.toContain(codigo);
  });

  it('con un correo sin cuenta responde lo mismo y no envía nada', async () => {
    const existente = await crearCuenta();
    const conCuenta = await pedirCodigo(existente).expect(200);
    correosDePrueba.length = 0;
    const sinCuenta = await pedirCodigo('nadie@elecgalapagos.com.ec').expect(200);
    expect(sinCuenta.body).toEqual(conCuenta.body);
    expect(correosDePrueba).toHaveLength(0);
  });

  it('el correo se normaliza (mayúsculas y espacios)', async () => {
    const correo = await crearCuenta();
    await pedirCodigo(`  ${correo.toUpperCase()} `).expect(200);
    const codigo = codigoEnviadoA(correo);
    await restablecer(` ${correo.toUpperCase()}`, codigo, claveNueva).expect(200);
    await iniciarSesion(correo, claveNueva).expect(200);
  });

  it('rechaza pedir el código con un correo mal escrito o sin correo', async () => {
    await pedirCodigo('no-es-un-correo').expect(400);
    await request(app.getHttpServer()).post('/auth/recuperar').send({}).expect(400);
  });

  it('el código sirve una sola vez', async () => {
    const correo = await crearCuenta();
    await pedirCodigo(correo).expect(200);
    const codigo = codigoEnviadoA(correo);
    await restablecer(correo, codigo, claveNueva).expect(200);
    await restablecer(correo, codigo, 'OtraClave3').expect(400);
    await iniciarSesion(correo, claveNueva).expect(200);
  });

  it('un código equivocado se rechaza con el mismo mensaje que uno vencido', async () => {
    const correo = await crearCuenta();
    await pedirCodigo(correo).expect(200);
    const codigo = codigoEnviadoA(correo);
    const equivocado = codigo === '000000' ? '000001' : '000000';
    const mal = await restablecer(correo, equivocado, claveNueva).expect(400);
    expect(mal.body.message).toBe('El código no es válido o ya venció. Pide uno nuevo.');
    // La contraseña no cambió.
    await iniciarSesion(correo, claveInicial).expect(200);
  });

  it('tras 5 intentos fallidos el código deja de servir, aunque después se escriba el correcto', async () => {
    const correo = await crearCuenta();
    await pedirCodigo(correo).expect(200);
    const codigo = codigoEnviadoA(correo);
    const equivocado = codigo === '000000' ? '000001' : '000000';
    for (let i = 0; i < 5; i++) {
      await restablecer(correo, equivocado, claveNueva).expect(400);
    }
    await restablecer(correo, codigo, claveNueva).expect(400);
    await iniciarSesion(correo, claveInicial).expect(200);
  });

  it('un código vencido no sirve', async () => {
    const correo = await crearCuenta();
    await pedirCodigo(correo).expect(200);
    const codigo = codigoEnviadoA(correo);
    await usuarios.update({ correo }, { recuperacionExpira: new Date(Date.now() - 1000) });
    await restablecer(correo, codigo, claveNueva).expect(400);
    await iniciarSesion(correo, claveInicial).expect(200);
  });

  it('no envía otro código si se pide de nuevo antes de un minuto', async () => {
    const correo = await crearCuenta();
    await pedirCodigo(correo).expect(200);
    await pedirCodigo(correo).expect(200);
    await pedirCodigo(correo).expect(200);
    expect(correosDePrueba.filter((c) => c.destinatario === correo)).toHaveLength(1);

    // Pasado el minuto se puede pedir otro, y el nuevo reemplaza al anterior.
    const primero = codigoEnviadoA(correo);
    await usuarios.update({ correo }, { recuperacionSolicitadaEn: new Date(Date.now() - 61_000) });
    correosDePrueba.length = 0;
    await pedirCodigo(correo).expect(200);
    const segundo = codigoEnviadoA(correo);
    if (segundo !== primero) {
      await restablecer(correo, primero, claveNueva).expect(400);
    }
    await restablecer(correo, segundo, claveNueva).expect(200);
  });

  it('valida el código y la contraseña nueva', async () => {
    const correo = await crearCuenta();
    await pedirCodigo(correo).expect(200);
    const codigo = codigoEnviadoA(correo);

    await restablecer(correo, '12ab56', claveNueva).expect(400);
    await restablecer(correo, '12345', claveNueva).expect(400);
    // Contraseña que no cumple las reglas (de 8 a 16 letras y números): no gasta el código.
    await restablecer(correo, codigo, 'corta').expect(400);
    await restablecer(correo, codigo, 'Abcdefgh123456789').expect(400);
    const conSimbolos = await restablecer(correo, codigo, 'clave-nueva-2').expect(400);
    expect(conSimbolos.body.message).toBe('La contraseña debe tener de 8 a 16 caracteres, solo letras y números.');
    await request(app.getHttpServer()).post('/auth/restablecer').send({ correo }).expect(400);
    await restablecer(correo, codigo, claveNueva).expect(200);
  });

  it('sin una recuperación pedida, ningún código sirve', async () => {
    const correo = await crearCuenta();
    await restablecer(correo, '123456', claveNueva).expect(400);
    await restablecer('nadie@elecgalapagos.com.ec', '123456', claveNueva).expect(400);
    await iniciarSesion(correo, claveInicial).expect(200);
  });

  it('una cuenta sin acceso al sistema (otro dominio) no recibe código', async () => {
    delete process.env.PERMITIR_CUALQUIER_CORREO;
    await usuarios.save(usuarios.create({ correo: 'externo@gmail.com', claveHash: 'scrypt$00$00', rol: 'usuario' }));
    await pedirCodigo('externo@gmail.com').expect(200);
    expect(correosDePrueba).toHaveLength(0);
  });

  it('las rutas de recuperación son públicas (no piden sesión)', async () => {
    // Sin token: responden 200 o 400, nunca 401.
    const res = await pedirCodigo('alguien@elecgalapagos.com.ec');
    expect(res.status).toBe(200);
  });
});
