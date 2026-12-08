import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { ArregloEntity } from '../src/arreglos/arreglo.entity.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { TurnstileService } from '../src/auth/turnstile.service.js';
import { ContactoEntity } from '../src/contacto/contacto.entity.js';
import { ContactoModule } from '../src/contacto/contacto.module.js';
import { MailService } from '../src/mail/mail.service.js';
import { UsuarioEntity } from '../src/usuarios/usuario.entity.js';
import { UsuariosModule } from '../src/usuarios/usuarios.module.js';
import { mockMailService } from './mock-correo.js';
import { mockTurnstileService, TOKEN_TURNSTILE_PRUEBA } from './mock-turnstile.js';
import { registrarCuentaDePrueba } from './registro-prueba.js';

// Pantalla Contacto: todos ven los datos del responsable y solo un administrador los edita.
describe('Contacto (e2e)', () => {
  let app: INestApplication<App>;
  let datos: DataSource;
  let tokenUsuario: string;
  let tokenAdmin: string;

  const inicial = {
    nombre: 'Ing. Xavier Flores',
    descripcion: 'Jefe de Geomática',
    correo: 'xavier.flores@elecgalapagos.com.ec',
    telefono: '+593 99 882 1783',
  };
  const nuevo = {
    nombre: 'Ing. María Loor',
    descripcion: 'Soporte de la Plataforma SIG, de lunes a viernes de 8:00 a 17:00',
    correo: 'maria.loor@elecgalapagos.com.ec',
    telefono: '+593 98 765 4321',
  };

  const leer = (token: string) => request(app.getHttpServer()).get('/contacto').set('Authorization', `Bearer ${token}`);
  const guardar = (token: string, cuerpo: unknown) =>
    request(app.getHttpServer()).put('/contacto').set('Authorization', `Bearer ${token}`).send(cuerpo as object);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: [ArregloEntity, UsuarioEntity, ContactoEntity],
          synchronize: true,
        }),
        UsuariosModule,
        AuthModule,
        ContactoModule,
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

    tokenUsuario = (await registrarCuentaDePrueba(app, 'tecnico@elecgalapagos.com.ec', 'ClaveSegura1')).body.token as string;
    await registrarCuentaDePrueba(app, 'admin@elecgalapagos.com.ec', 'ClaveSegura1');
    await datos.getRepository(UsuarioEntity).update({ correo: 'admin@elecgalapagos.com.ec' }, { rol: 'admin' });
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ turnstileToken: TOKEN_TURNSTILE_PRUEBA, correo: 'admin@elecgalapagos.com.ec', clave: 'ClaveSegura1' })
      .expect(200);
    tokenAdmin = login.body.token as string;
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  it('exige sesión para ver y para cambiar el contacto', async () => {
    await request(app.getHttpServer()).get('/contacto').expect(401);
    await request(app.getHttpServer()).put('/contacto').send(nuevo).expect(401);
  });

  it('mientras nadie lo cambie, muestra los datos iniciales a cualquier usuario', async () => {
    for (const token of [tokenUsuario, tokenAdmin]) {
      const res = await leer(token).expect(200);
      expect(res.body).toMatchObject(inicial);
      expect(res.body.actualizadoEn).toEqual(expect.any(String));
    }
    // Se guardó en la base de datos, en una sola fila.
    expect(await datos.getRepository(ContactoEntity).count()).toBe(1);
  });

  it('un usuario común no puede cambiar el contacto, y los datos no cambian', async () => {
    const res = await guardar(tokenUsuario, nuevo).expect(403);
    expect(res.body.message).toBe('Solo un administrador puede cambiar los datos de contacto.');
    expect((await leer(tokenUsuario).expect(200)).body).toMatchObject(inicial);
  });

  it('el administrador cambia el nombre, la descripción, el correo y el teléfono, y todos ven el cambio', async () => {
    const res = await guardar(tokenAdmin, nuevo).expect(200);
    expect(res.body).toMatchObject(nuevo);

    for (const token of [tokenUsuario, tokenAdmin]) {
      expect((await leer(token).expect(200)).body).toMatchObject(nuevo);
    }
    // Sigue habiendo una sola fila, y lo guardado está en la base de datos.
    const repositorio = datos.getRepository(ContactoEntity);
    expect(await repositorio.count()).toBe(1);
    expect(await repositorio.findOneByOrFail({ id: 1 })).toMatchObject(nuevo);
  });

  it('quita los espacios sobrantes de cada dato', async () => {
    const res = await guardar(tokenAdmin, {
      nombre: '  Ing. Ana Ruiz  ',
      descripcion: '  Soporte  ',
      correo: '  ana.ruiz@elecgalapagos.com.ec ',
      telefono: '  0987654321 ',
    }).expect(200);
    expect(res.body).toMatchObject({
      nombre: 'Ing. Ana Ruiz',
      descripcion: 'Soporte',
      correo: 'ana.ruiz@elecgalapagos.com.ec',
      telefono: '0987654321',
    });
  });

  it('la descripción puede quedar vacía o no enviarse', async () => {
    const sinDescripcion = { nombre: 'Ing. Ana Ruiz', correo: 'ana.ruiz@elecgalapagos.com.ec', telefono: '0987654321' };
    expect((await guardar(tokenAdmin, { ...sinDescripcion, descripcion: '' }).expect(200)).body.descripcion).toBe('');
    expect((await guardar(tokenAdmin, { ...sinDescripcion, descripcion: '   ' }).expect(200)).body.descripcion).toBe('');
    expect((await guardar(tokenAdmin, sinDescripcion).expect(200)).body.descripcion).toBe('');
  });

  describe('validación', () => {
    const valido = { nombre: 'Ing. Ana Ruiz', descripcion: 'Soporte', correo: 'ana.ruiz@elecgalapagos.com.ec', telefono: '+593 99 123 4567' };

    it('el nombre, el correo y el teléfono son obligatorios', async () => {
      for (const campo of ['nombre', 'correo', 'telefono'] as const) {
        const sin: Record<string, unknown> = { ...valido };
        delete sin[campo];
        await guardar(tokenAdmin, sin).expect(400);
        await guardar(tokenAdmin, { ...valido, [campo]: '' }).expect(400);
        await guardar(tokenAdmin, { ...valido, [campo]: '   ' }).expect(400);
        await guardar(tokenAdmin, { ...valido, [campo]: 123 }).expect(400);
      }
      await guardar(tokenAdmin, undefined).expect(400);
      await guardar(tokenAdmin, {}).expect(400);
    });

    it('respeta los largos máximos', async () => {
      await guardar(tokenAdmin, { ...valido, nombre: 'x'.repeat(151) }).expect(400);
      await guardar(tokenAdmin, { ...valido, nombre: 'x'.repeat(150) }).expect(200);
      await guardar(tokenAdmin, { ...valido, descripcion: 'x'.repeat(301) }).expect(400);
      await guardar(tokenAdmin, { ...valido, descripcion: 'x'.repeat(300) }).expect(200);
      // 255 caracteres es el máximo; con uno más se rechaza.
      await guardar(tokenAdmin, { ...valido, correo: `${'a'.repeat(250)}@b.co` }).expect(200);
      await guardar(tokenAdmin, { ...valido, correo: `${'a'.repeat(251)}@b.co` }).expect(400);
    });

    it('rechaza un correo con formato inválido', async () => {
      for (const correo of ['sin-arroba', 'a@b', '@elecgalapagos.com.ec', 'dos espacios@x.com', 'a@@b.com']) {
        const res = await guardar(tokenAdmin, { ...valido, correo }).expect(400);
        expect(res.body.message).toBe('Escribe un correo válido.');
      }
    });

    it('acepta teléfonos con +, espacios, guiones y paréntesis, y rechaza letras o cantidades de dígitos imposibles', async () => {
      for (const telefono of ['+593 99 882 1783', '0998821783', '(02) 252-1234', '+593-99-882-1783', '2521234']) {
        await guardar(tokenAdmin, { ...valido, telefono }).expect(200);
      }
      for (const telefono of ['abc', '099 882 17x3', '12345', '+1234567890123456', '99++8821783', '099.882.1783']) {
        const res = await guardar(tokenAdmin, { ...valido, telefono }).expect(400);
        expect(res.body.message).toContain('teléfono válido');
      }
    });

    it('un dato inválido no cambia nada de lo guardado', async () => {
      await guardar(tokenAdmin, valido).expect(200);
      await guardar(tokenAdmin, { ...valido, nombre: 'Otro nombre', correo: 'no-es-un-correo' }).expect(400);
      expect((await leer(tokenUsuario).expect(200)).body).toMatchObject(valido);
    });
  });
});
