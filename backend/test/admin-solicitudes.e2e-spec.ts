import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { ArregloEntity } from '../src/arreglos/arreglo.entity.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { CategoriaCatalogoEntity } from '../src/catalogo/categoria-catalogo.entity.js';
import { GrupoCatalogoEntity } from '../src/catalogo/grupo-catalogo.entity.js';
import { OpcionCatalogoEntity } from '../src/catalogo/opcion-catalogo.entity.js';
import { ContadorCodigoEntity } from '../src/codigos/contador-codigo.entity.js';
import { CodigoLiberadoEntity } from '../src/codigos/codigo-liberado.entity.js';
import { TurnstileService } from '../src/auth/turnstile.service.js';
import { MailService } from '../src/mail/mail.service.js';
import { ImagenAreaService } from '../src/mapa/imagen-area.service.js';
import { SolicitudEntity } from '../src/solicitudes/solicitud.entity.js';
import { SolicitudesModule } from '../src/solicitudes/solicitudes.module.js';
import { UsuarioEntity } from '../src/usuarios/usuario.entity.js';
import { UsuariosModule } from '../src/usuarios/usuarios.module.js';
import { correosDePrueba, mockMailService } from './mock-correo.js';
import { mockTurnstileService, TOKEN_TURNSTILE_PRUEBA } from './mock-turnstile.js';
import { registrarCuentaDePrueba } from './registro-prueba.js';

describe('Panel de administración de solicitudes (e2e)', () => {
  let app: INestApplication<App>;
  let tokenUsuario: string;
  let tokenAdmin: string;

  // Opción completa de cada categoría que tiene grupos obligatorios.
  const SUBCATEGORIA_DE: Record<string, string> = {
    poste: '12m,hormigon',
    transformador: 'trifasico,300_kva,transformador_trifasico_en_poste',
    pozo: 'tapa_metal',
  };

  const crearSolicitud = (categoria: string, detalles: string) => ({
    detalles,
    proyecto: 'Proyecto de prueba', nombreSolicitante: 'Técnico de Prueba',
    categoria,
    subcategoria: SUBCATEGORIA_DE[categoria],
    cantidad: 1,
  });

  const registrar = async (correo: string) => {
    const res = await registrarCuentaDePrueba(app, correo, 'ClaveSegura1');
    return res.body.token as string;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: [ArregloEntity, UsuarioEntity, SolicitudEntity, ContadorCodigoEntity, CodigoLiberadoEntity, CategoriaCatalogoEntity, GrupoCatalogoEntity, OpcionCatalogoEntity],
          synchronize: true,
        }),
        UsuariosModule,
        AuthModule,
        SolicitudesModule,
      ],
    })
      .overrideProvider(MailService)
      .useValue(mockMailService)
      // Nunca consultar Geomática desde las pruebas.
      .overrideProvider(ImagenAreaService)
      .useValue({ generar: async () => null })
      .overrideProvider(TurnstileService)
      .useValue(mockTurnstileService)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();

    tokenUsuario = await registrar('tecnico@elecgalapagos.com.ec');

    await registrar('admin@elecgalapagos.com.ec');
    // El rol de administrador se asigna en la base de datos, no desde el registro.
    await moduleRef
      .get<DataSource>(getDataSourceToken())
      .getRepository(UsuarioEntity)
      .update({ correo: 'admin@elecgalapagos.com.ec' }, { rol: 'admin' });
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ turnstileToken: TOKEN_TURNSTILE_PRUEBA, correo: 'admin@elecgalapagos.com.ec', clave: 'ClaveSegura1' })
      .expect(200);
    tokenAdmin = login.body.token;
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  it('el historial del sistema es solo para administradores', async () => {
    await request(app.getHttpServer())
      .get('/solicitudes/todas')
      .set('Authorization', `Bearer ${tokenUsuario}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/solicitudes/todas')
      .set('Authorization', `Bearer ${tokenAdmin}`)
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
    // Cada envío de cantidad 1 devuelve una lista con una sola solicitud.
    const idPoste1 = poste1.body[0].id;
    const idPoste2 = poste2.body[0].id;

    const res = await request(app.getHttpServer())
      .get('/solicitudes/todas')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);

    expect(res.body).toHaveLength(4);
    const permiso = (id: number) => res.body.find((s: { id: number }) => s.id === id).puedeEliminar;
    expect(permiso(idPoste2)).toBe(true);
    expect(permiso(idPoste1)).toBe(false);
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

  it('al eliminar una solicitud, envía al solicitante el aviso de anulación con sus códigos', async () => {
    const lista = await request(app.getHttpServer())
      .get('/solicitudes/todas')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    const candidata = lista.body.find((s: { puedeEliminar: boolean; codigo: string | null }) => s.puedeEliminar && s.codigo);
    expect(candidata).toBeDefined();

    await request(app.getHttpServer())
      .delete(`/solicitudes/admin/${candidata.id}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);

    const primerCodigo = candidata.codigo.split(',')[0].trim();
    expect(correosDePrueba).toContainEqual(
      expect.objectContaining({
        destinatario: candidata.solicitante,
        asunto: 'Solicitud anulada: códigos de identificación cancelados',
        mensaje: expect.stringContaining(primerCodigo),
      }),
    );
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

  it('al eliminar la última solicitud de un tipo, sus códigos vuelven a asignarse', async () => {
    const enviar = (cantidad: number) =>
      request(app.getHttpServer())
        .post('/solicitudes')
        .set('Authorization', `Bearer ${tokenUsuario}`)
        .send({ ...crearSolicitud('gabinete', 'Gabinete de prueba'), cantidad })
        .expect(201);

    // Cuatro unidades, cada una con su solicitud. La más reciente es la última.
    const primera = await enviar(4);
    expect(primera.body).toHaveLength(4);
    const ultima = primera.body[3];

    await request(app.getHttpServer())
      .delete(`/solicitudes/admin/${ultima.id}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);

    // El código liberado se reutiliza primero.
    const segunda = await enviar(1);
    expect(segunda.body[0].codigo).toBe(ultima.codigo);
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
