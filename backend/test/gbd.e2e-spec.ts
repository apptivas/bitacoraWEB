import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { ArregloEntity } from '../src/arreglos/arreglo.entity.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { TurnstileService } from '../src/auth/turnstile.service.js';
import { ENLACE_GBD_POR_DEFECTO } from '../src/gbd/gbd.service.js';
import { GbdEnlaceEntity } from '../src/gbd/gbd-enlace.entity.js';
import { GbdModule } from '../src/gbd/gbd.module.js';
import { MailService } from '../src/mail/mail.service.js';
import { UsuarioEntity } from '../src/usuarios/usuario.entity.js';
import { UsuariosModule } from '../src/usuarios/usuarios.module.js';
import { correosDePrueba, mockMailService } from './mock-correo.js';
import { mockTurnstileService } from './mock-turnstile.js';
import { registrarCuentaDePrueba } from './registro-prueba.js';

// Botón "Descargar GBD" de la barra lateral: envía por correo el enlace de descarga a quien lo pide.
describe('Descargar la GBD (e2e)', () => {
  let app: INestApplication<App>;
  let tokenA: string;
  let tokenB: string;
  const correoA = 'tecnico.a@elecgalapagos.com.ec';
  const correoB = 'tecnico.b@elecgalapagos.com.ec';
  const valorOriginal = process.env.GBD_ENLACE;

  const pedir = (token: string) => request(app.getHttpServer()).post('/gbd/enlace').set('Authorization', `Bearer ${token}`);
  const enviadosA = (correo: string) =>
    correosDePrueba.filter((c) => c.destinatario === correo && c.asunto.includes('descargar la GBD'));

  beforeAll(async () => {
    delete process.env.GBD_ENLACE;
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: [ArregloEntity, UsuarioEntity, GbdEnlaceEntity],
          synchronize: true,
        }),
        UsuariosModule,
        AuthModule,
        GbdModule,
      ],
    })
      .overrideProvider(MailService)
      .useValue(mockMailService)
      .overrideProvider(TurnstileService)
      .useValue(mockTurnstileService)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
    tokenA = (await registrarCuentaDePrueba(app, correoA, 'ClaveSegura1')).body.token as string;
    tokenB = (await registrarCuentaDePrueba(app, correoB, 'ClaveSegura1')).body.token as string;
  }, 30000);

  afterAll(async () => {
    if (valorOriginal === undefined) delete process.env.GBD_ENLACE;
    else process.env.GBD_ENLACE = valorOriginal;
    await app.close();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('exige sesión', async () => {
    await request(app.getHttpServer()).post('/gbd/enlace').expect(401);
    await request(app.getHttpServer()).post('/gbd/enlace').set('Authorization', 'Bearer token-falso').expect(401);
  });

  it('envía al correo de quien lo pide un mensaje con el enlace de la GBD', async () => {
    const res = await pedir(tokenA).expect(200);
    expect(res.body.mensaje).toBe(`Te enviamos el enlace de la GBD a ${correoA}.`);

    const correos = enviadosA(correoA);
    expect(correos).toHaveLength(1);
    expect(correos[0].asunto).toBe('Enlace para descargar la GBD - Bitácora de elementos');
    expect(correos[0].mensaje).toContain(`Hola, ${correoA}`);
    // El enlace exacto que se pidió.
    expect(ENLACE_GBD_POR_DEFECTO).toBe(
      'https://drive.google.com/file/d/1bITCmcDpRCCwZNiUgyAbBSvVNp08zWoH/view?usp=sharing',
    );
    expect(correos[0].mensaje).toContain(ENLACE_GBD_POR_DEFECTO);
  });

  it('el enlace va solo al correo de quien lo pide: no se puede pedir para otra cuenta', async () => {
    // La ruta no recibe un destinatario: aunque se envíe uno, se usa la cuenta de la sesión.
    await request(app.getHttpServer())
      .post('/gbd/enlace')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ correo: correoA, destinatario: correoA })
      .expect(200);
    expect(enviadosA(correoB)).toHaveLength(1);
    expect(enviadosA(correoA)).toHaveLength(1); // el de la prueba anterior, ninguno nuevo
  });

  it('no envía otro correo si se pide de nuevo antes de un minuto', async () => {
    const antes = enviadosA(correoA).length;
    const res = await pedir(tokenA).expect(429);
    expect(res.body.message).toContain('Ya te enviamos el enlace hace un momento');
    expect(enviadosA(correoA)).toHaveLength(antes);
  });

  it('cada cuenta tiene su propio límite, y pasado el minuto se puede pedir otra vez', async () => {
    const ahora = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(ahora + 61_000);
    const antes = enviadosA(correoA).length;
    await pedir(tokenA).expect(200);
    expect(enviadosA(correoA)).toHaveLength(antes + 1);
  });

  it('con GBD_ENLACE en el entorno se envía ese enlace en vez del de siempre', async () => {
    process.env.GBD_ENLACE = 'https://ejemplo.test/gbd-nueva';
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 200_000);
    await pedir(tokenB).expect(200);
    const ultimo = enviadosA(correoB).at(-1)!;
    expect(ultimo.mensaje).toContain('https://ejemplo.test/gbd-nueva');
    expect(ultimo.mensaje).not.toContain('drive.google.com');
    delete process.env.GBD_ENLACE;
  });

  it('si el correo no se puede enviar avisa con 503 y permite intentarlo de nuevo enseguida', async () => {
    const original = mockMailService.enviarCorreo;
    mockMailService.enviarCorreo = async () => {
      throw new Error('SMTP caído');
    };
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 400_000);
    try {
      const res = await pedir(tokenA).expect(503);
      expect(res.body.message).toBe('No pudimos enviar el correo. Inténtalo de nuevo en unos minutos.');
    } finally {
      mockMailService.enviarCorreo = original;
    }
    // El envío falló: no cuenta para el límite.
    await pedir(tokenA).expect(200);
  });
});
