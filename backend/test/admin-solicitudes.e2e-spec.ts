import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { ArregloEntity } from '../src/arreglos/arreglo.entity';
import { AuthModule } from '../src/auth/auth.module';
import { ContadorCodigoEntity } from '../src/codigos/contador-codigo.entity';
import { ElementoEntity } from '../src/elementos/elemento.entity';
import { TurnstileService } from '../src/auth/turnstile.service';
import { MailService } from '../src/mail/mail.service';
import { SolicitudEntity } from '../src/solicitudes/solicitud.entity';
import { SolicitudesModule } from '../src/solicitudes/solicitudes.module';
import { ElementosModule } from '../src/elementos/elementos.module';
import { UsuarioEntity } from '../src/usuarios/usuario.entity';
import { UsuariosModule } from '../src/usuarios/usuarios.module';
import { mockMailService } from './mock-correo';
import { mockTurnstileService, TOKEN_TURNSTILE_PRUEBA } from './mock-turnstile';

describe('Panel de administración de solicitudes (e2e)', () => {
  let app: INestApplication<App>;
  let tokenUsuario: string;
  let tokenAdmin: string;

  const crearSolicitud = (categoria: string, detalles: string) => ({
    detalles,
    categoria,
    isla: 'Isabela',
    cantidad: 2,
    destino: 'Bodega central',
  });

  const registrar = async (correo: string) => {
    const res = await request(app.getHttpServer())
      .post('/auth/registro')
      .send({ correo, clave: 'clave-segura-1', turnstileToken: TOKEN_TURNSTILE_PRUEBA })
      .expect(201);
    return res.body.token as string;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: [ArregloEntity, UsuarioEntity, ElementoEntity, SolicitudEntity, ContadorCodigoEntity],
          synchronize: true,
        }),
        UsuariosModule,
        AuthModule,
        ElementosModule,
        SolicitudesModule,
      ],
    })
      .overrideProvider(MailService)
      .useValue(mockMailService)
      .overrideProvider(TurnstileService)
      .useValue(mockTurnstileService)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();

    tokenUsuario = await registrar('tecnico@elecgalapagos.com.ec');

    // La bodega debe tener los elementos antes de solicitarlos.
    const sembrar = async (categoria: string, detalles: string, cantidad: number) => {
      for (let i = 0; i < cantidad; i++) {
        await request(app.getHttpServer())
          .post('/elementos/ingresar')
          .set('Authorization', `Bearer ${tokenUsuario}`)
          .send({ categoria, detalles, ubicacion: 'Bodega central' })
          .expect(201);
      }
    };
    await sembrar('poste', 'Poste antiguo', 10);
    await sembrar('poste', 'Poste reciente', 10);
    await sembrar('transformador', 'Transformador único', 2);
    await sembrar('pozo', 'Pozo único', 2);

    await registrar('admin@elecgalapagos.com.ec');
    // El rol de administrador se asigna en la base de datos, no desde el registro.
    await moduleRef
      .get<DataSource>(getDataSourceToken())
      .getRepository(UsuarioEntity)
      .update({ correo: 'admin@elecgalapagos.com.ec' }, { rol: 'admin' });
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ correo: 'admin@elecgalapagos.com.ec', clave: 'clave-segura-1' })
      .expect(200);
    tokenAdmin = login.body.token;
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  it('cualquier usuario ve el historial, pero solo el administrador puede eliminar', async () => {
    await request(app.getHttpServer())
      .get('/solicitudes/todas')
      .set('Authorization', `Bearer ${tokenUsuario}`)
      .expect(200);
    await request(app.getHttpServer())
      .delete('/solicitudes/admin/1')
      .set('Authorization', `Bearer ${tokenUsuario}`)
      .expect(403);
    await request(app.getHttpServer()).get('/solicitudes/todas').expect(401);
  });

  it('el panel muestra todas las solicitudes y marca solo la más reciente de cada tipo', async () => {
    const enviar = (cuerpo: object) =>
      request(app.getHttpServer())
        .post('/solicitudes')
        .set('Authorization', `Bearer ${tokenUsuario}`)
        .send(cuerpo)
        .expect(201);

    const poste1 = await enviar(crearSolicitud('poste', 'Poste antiguo'));
    await enviar(crearSolicitud('transformador', 'Transformador único'));
    const poste2 = await enviar(crearSolicitud('poste', 'Poste reciente'));
    await enviar(crearSolicitud('pozo', 'Pozo único'));

    const res = await request(app.getHttpServer())
      .get('/solicitudes/todas')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);

    expect(res.body).toHaveLength(4);
    const permiso = (id: number) => res.body.find((s: { id: number }) => s.id === id).puedeEliminar;
    expect(permiso(poste2.body.id)).toBe(true);
    expect(permiso(poste1.body.id)).toBe(false);
    expect(res.body.filter((s: { puedeEliminar: boolean }) => s.puedeEliminar)).toHaveLength(3);
  });

  it('no permite eliminar una solicitud que no es la más reciente de su tipo', async () => {
    const lista = await request(app.getHttpServer())
      .get('/solicitudes/todas')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    const antigua = lista.body.find((s: { detalles: string }) => s.detalles === 'Poste antiguo');

    await request(app.getHttpServer())
      .delete(`/solicitudes/admin/${antigua.id}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(409);
  });

  it('elimina la más reciente de un tipo y deja la anterior de ese tipo disponible para eliminar', async () => {
    const lista = await request(app.getHttpServer())
      .get('/solicitudes/todas')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    const reciente = lista.body.find((s: { detalles: string }) => s.detalles === 'Poste reciente');
    const antigua = lista.body.find((s: { detalles: string }) => s.detalles === 'Poste antiguo');

    await request(app.getHttpServer())
      .delete(`/solicitudes/admin/${reciente.id}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);

    const despues = await request(app.getHttpServer())
      .get('/solicitudes/todas')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    expect(despues.body.find((s: { id: number }) => s.id === reciente.id)).toBeUndefined();
    expect(despues.body.find((s: { id: number }) => s.id === antigua.id).puedeEliminar).toBe(true);
  });

  it('valida el identificador y responde 404 si la solicitud no existe', async () => {
    await request(app.getHttpServer())
      .delete('/solicitudes/admin/abc')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(400);
    await request(app.getHttpServer())
      .delete('/solicitudes/admin/9999')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(404);
  });
});
