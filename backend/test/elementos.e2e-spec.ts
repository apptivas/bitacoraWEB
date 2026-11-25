import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { ArregloEntity } from '../src/arreglos/arreglo.entity';
import { AuthModule } from '../src/auth/auth.module';
import { ElementoEntity } from '../src/elementos/elemento.entity';
import { ElementosModule } from '../src/elementos/elementos.module';
import { UsuarioEntity } from '../src/usuarios/usuario.entity';
import { UsuariosModule } from '../src/usuarios/usuarios.module';
import { MailService } from '../src/mail/mail.service';
import { mockMailService } from './mock-correo';
import { mockTurnstileService, TOKEN_TURNSTILE_PRUEBA } from './mock-turnstile';
import { TurnstileService } from '../src/auth/turnstile.service';

describe('Consulta de elementos (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: [ArregloEntity, UsuarioEntity, ElementoEntity],
          synchronize: true,
        }),
        UsuariosModule,
        AuthModule,
        ElementosModule,
      ],
    })
      .overrideProvider(MailService)
      .useValue(mockMailService)
      .overrideProvider(TurnstileService)
      .useValue(mockTurnstileService)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();

    const registro = await request(app.getHttpServer())
      .post('/auth/registro')
      .send({ correo: 'consultas@elecgalapagos.com.ec', clave: 'clave-segura-1', turnstileToken: TOKEN_TURNSTILE_PRUEBA })
      .expect(201);
    token = registro.body.token;

    const elementos = [
      { codigo: 'POS-001', nombre: 'Poste de hormigón 9m', categoria: 'poste', cantidad: 4, estado: 'disponible', ubicacion: 'Bodega central' },
      { codigo: 'TRF-010', nombre: 'Transformador 25 kVA', categoria: 'transformador', cantidad: 1, estado: 'en uso', ubicacion: 'Sector Norte' },
      { codigo: 'POZ-003', nombre: 'Pozo de revisión', categoria: 'pozo', descripcion: 'Tapa de hierro fundido', ubicacion: 'Calle Bolívar' },
    ];
    for (const elemento of elementos) {
      await request(app.getHttpServer())
        .post('/elementos')
        .set('Authorization', `Bearer ${token}`)
        .send(elemento)
        .expect(201);
    }
  });

  afterAll(async () => {
    await app.close();
  });

  const autenticado = (ruta: string) =>
    request(app.getHttpServer()).get(ruta).set('Authorization', `Bearer ${token}`);

  it('rechaza consultas sin sesión', async () => {
    await request(app.getHttpServer()).get('/elementos').expect(401);
  });

  it('lista todos los elementos ordenados por código', async () => {
    const res = await autenticado('/elementos').expect(200);

    expect(res.body.map((e: { codigo: string }) => e.codigo)).toEqual(['POS-001', 'POZ-003', 'TRF-010']);
  });

  it('busca por texto sin distinguir mayúsculas en nombre, código, descripción o ubicación', async () => {
    const porNombre = await autenticado('/elementos?texto=TRANSFORMADOR').expect(200);
    expect(porNombre.body).toHaveLength(1);
    expect(porNombre.body[0].codigo).toBe('TRF-010');

    const porUbicacion = await autenticado('/elementos?texto=bolívar').expect(200);
    expect(porUbicacion.body.map((e: { codigo: string }) => e.codigo)).toEqual(['POZ-003']);

    const porDescripcion = await autenticado('/elementos?texto=hierro').expect(200);
    expect(porDescripcion.body).toHaveLength(1);
  });

  it('filtra por categoría y por estado', async () => {
    const porCategoria = await autenticado('/elementos?categoria=poste').expect(200);
    expect(porCategoria.body.map((e: { codigo: string }) => e.codigo)).toEqual(['POS-001']);

    const porEstado = await autenticado('/elementos?estado=en%20uso').expect(200);
    expect(porEstado.body.map((e: { codigo: string }) => e.codigo)).toEqual(['TRF-010']);
  });

  it('responde 400 con filtros no válidos', async () => {
    await autenticado('/elementos?categoria=inventado').expect(400);
    await autenticado('/elementos?estado=perdido').expect(400);
  });

  it('devuelve el detalle de un elemento y 404 si no existe', async () => {
    const lista = await autenticado('/elementos?texto=POS-001').expect(200);
    const id = lista.body[0].id;

    const detalle = await autenticado(`/elementos/${id}`).expect(200);
    expect(detalle.body).toMatchObject({ codigo: 'POS-001', cantidad: 4, estado: 'disponible' });

    await autenticado('/elementos/9999').expect(404);
    await autenticado('/elementos/abc').expect(400);
  });

  it('no permite crear dos elementos con el mismo código', async () => {
    await request(app.getHttpServer())
      .post('/elementos')
      .set('Authorization', `Bearer ${token}`)
      .send({ codigo: 'POS-001', nombre: 'Duplicado', categoria: 'poste' })
      .expect(409);
  });

  it('valida los datos al crear un elemento', async () => {
    await request(app.getHttpServer())
      .post('/elementos')
      .set('Authorization', `Bearer ${token}`)
      .send({ codigo: 'X-1', nombre: 'Sin categoría' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/elementos')
      .set('Authorization', `Bearer ${token}`)
      .send({ codigo: 'X-2', nombre: 'Cantidad negativa', categoria: 'otro', cantidad: -1 })
      .expect(400);
  });
});
