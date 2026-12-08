import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { ArregloEntity } from '../src/arreglos/arreglo.entity.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { TurnstileService } from '../src/auth/turnstile.service.js';
import { GbdEnlaceEntity } from '../src/gbd/gbd-enlace.entity.js';
import { GbdModule } from '../src/gbd/gbd.module.js';
import { MENSAJE_GBD_ADMINISTRADOR } from '../src/gbd/gbd.controller.js';
import { ENLACE_GBD_POR_DEFECTO } from '../src/gbd/gbd.service.js';
import { MailService } from '../src/mail/mail.service.js';
import { UsuarioEntity } from '../src/usuarios/usuario.entity.js';
import { UsuariosModule } from '../src/usuarios/usuarios.module.js';
import { correosDePrueba, mockMailService } from './mock-correo.js';
import { mockTurnstileService, TOKEN_TURNSTILE_PRUEBA } from './mock-turnstile.js';
import { registrarCuentaDePrueba } from './registro-prueba.js';

// El enlace de descarga de la GBD que se envía por correo a los usuarios: solo un administrador lo ve y lo cambia, y él
// no lo recibe por correo.
describe('Enlace de la GBD editable por el administrador (e2e)', () => {
  let app: INestApplication<App>;
  let tokenUsuario: string;
  let tokenAdmin: string;
  const correoUsuario = 'tecnico@elecgalapagos.com.ec';
  const correoAdmin = 'admin@elecgalapagos.com.ec';
  const valorOriginal = process.env.GBD_ENLACE;
  const NUEVO = 'https://drive.google.com/file/d/ENLACE-NUEVO/view?usp=sharing';

  const ver = (token?: string) => {
    const p = request(app.getHttpServer()).get('/gbd/enlace');
    return token ? p.set('Authorization', `Bearer ${token}`) : p;
  };
  const guardar = (token: string, cuerpo: unknown) =>
    request(app.getHttpServer()).put('/gbd/enlace').set('Authorization', `Bearer ${token}`).send(cuerpo as object);
  const pedirPorCorreo = (token: string) =>
    request(app.getHttpServer()).post('/gbd/enlace').set('Authorization', `Bearer ${token}`);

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
    const datos = moduleRef.get<DataSource>(getDataSourceToken());

    tokenUsuario = (await registrarCuentaDePrueba(app, correoUsuario, 'ClaveSegura1')).body.token as string;
    await registrarCuentaDePrueba(app, correoAdmin, 'ClaveSegura1');
    await datos.getRepository(UsuarioEntity).update({ correo: correoAdmin }, { rol: 'admin' });
    const login = await request(app.getHttpServer()).post('/auth/login').send({ turnstileToken: TOKEN_TURNSTILE_PRUEBA, correo: correoAdmin, clave: 'ClaveSegura1' }).expect(200);
    tokenAdmin = login.body.token as string;
  }, 30000);

  afterAll(async () => {
    if (valorOriginal === undefined) delete process.env.GBD_ENLACE;
    else process.env.GBD_ENLACE = valorOriginal;
    await app.close();
  });

  it('exige sesión para ver y para cambiar el enlace', async () => {
    await ver().expect(401);
    await request(app.getHttpServer()).put('/gbd/enlace').send({ enlace: NUEVO }).expect(401);
  });

  it('un usuario común no ve ni cambia el enlace (403)', async () => {
    const res = await ver(tokenUsuario).expect(403);
    expect(res.body.message).toBe('Solo un administrador puede ver el enlace de la GBD.');
    const cambio = await guardar(tokenUsuario, { enlace: NUEVO }).expect(403);
    expect(cambio.body.message).toBe('Solo un administrador puede cambiar el enlace de la GBD.');
    // Y no quedó guardado.
    const actual = await ver(tokenAdmin).expect(200);
    expect(actual.body.enlace).toBe(ENLACE_GBD_POR_DEFECTO);
  });

  it('un administrador no recibe el enlace por correo: lo descarga desde su apartado (403)', async () => {
    const antes = correosDePrueba.length;
    const res = await pedirPorCorreo(tokenAdmin).expect(403);
    expect(res.body.message).toBe(MENSAJE_GBD_ADMINISTRADOR);
    expect(correosDePrueba.length).toBe(antes);
  });

  it('al principio el administrador ve el enlace por defecto, sin personalizar', async () => {
    const res = await ver(tokenAdmin).expect(200);
    expect(res.body).toMatchObject({ enlace: ENLACE_GBD_POR_DEFECTO, personalizado: false, actualizadoEn: null });
  });

  it('el administrador valida: obligatorio, solo https, sin espacios y con largo máximo', async () => {
    for (const cuerpo of [{}, { enlace: '' }, { enlace: '   ' }, { enlace: 123 }]) {
      await guardar(tokenAdmin, cuerpo).expect(400);
    }
    for (const malo of ['drive.google.com/archivo', 'http://ejemplo.test/gbd', 'javascript:alert(1)', 'ftp://ejemplo.test/gbd', 'https://ejemplo .test/gbd']) {
      await guardar(tokenAdmin, { enlace: malo }).expect(400);
    }
    await guardar(tokenAdmin, { enlace: `https://ejemplo.test/${'a'.repeat(2000)}` }).expect(400);
    // Nada de eso cambió el enlace.
    expect((await ver(tokenAdmin).expect(200)).body.enlace).toBe(ENLACE_GBD_POR_DEFECTO);
  });

  it('el administrador guarda un enlace nuevo y queda registrado quién y cuándo', async () => {
    const res = await guardar(tokenAdmin, { enlace: `  ${NUEVO}  ` }).expect(200);
    expect(res.body).toMatchObject({ enlace: NUEVO, personalizado: true, actualizadoPor: correoAdmin });
    expect(typeof res.body.actualizadoEn).toBe('string');
    expect((await ver(tokenAdmin).expect(200)).body.enlace).toBe(NUEVO);
  });

  it('el correo que recibe cualquier usuario lleva el enlace nuevo, aunque exista GBD_ENLACE', async () => {
    process.env.GBD_ENLACE = 'https://ejemplo.test/del-entorno';
    await pedirPorCorreo(tokenUsuario).expect(200);
    delete process.env.GBD_ENLACE;
    const ultimo = correosDePrueba.filter((c) => c.destinatario === correoUsuario && c.asunto.includes('descargar la GBD')).at(-1)!;
    expect(ultimo.mensaje).toContain(NUEVO);
    expect(ultimo.mensaje).not.toContain('drive.google.com/file/d/1bITCmcDpRCCwZNiUgyAbBSvVNp08zWoH');
    expect(ultimo.mensaje).not.toContain('del-entorno');
  });

  it('se puede cambiar de nuevo y un usuario común sigue sin poder ver el enlace', async () => {
    const otro = 'https://ejemplo.test/otra-gbd';
    await guardar(tokenAdmin, { enlace: otro }).expect(200);
    expect((await ver(tokenAdmin).expect(200)).body.enlace).toBe(otro);
    await ver(tokenUsuario).expect(403);
  });
});
