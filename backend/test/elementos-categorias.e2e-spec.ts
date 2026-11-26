import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { ArregloEntity } from '../src/arreglos/arreglo.entity';
import { AuthModule } from '../src/auth/auth.module';
import { TurnstileService } from '../src/auth/turnstile.service';
import { ElementoEntity } from '../src/elementos/elemento.entity';
import { ElementosModule } from '../src/elementos/elementos.module';
import { MailService } from '../src/mail/mail.service';
import { UsuarioEntity } from '../src/usuarios/usuario.entity';
import { UsuariosModule } from '../src/usuarios/usuarios.module';
import { mockMailService } from './mock-correo';
import { mockTurnstileService, TOKEN_TURNSTILE_PRUEBA } from './mock-turnstile';

describe('Filtro por categorías y subcategorías (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;

  const codigosDe = (cuerpo: { codigo: string }[]) => cuerpo.map((e) => e.codigo).sort();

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
      .send({
        correo: 'filtros@elecgalapagos.com.ec',
        clave: 'clave-segura-1',
        turnstileToken: TOKEN_TURNSTILE_PRUEBA,
      })
      .expect(201);
    token = registro.body.token;

    const elementos = [
      { codigo: 'POS-HOR', nombre: 'Poste de hormigón', categoria: 'poste', subcategoria: 'hormigon' },
      { codigo: 'POS-PLA', nombre: 'Poste plástico', categoria: 'poste', subcategoria: 'plastico' },
      { codigo: 'POS-GEN', nombre: 'Poste sin subcategoría', categoria: 'poste' },
      { codigo: 'TRF-MON', nombre: 'Transformador monofásico', categoria: 'transformador', subcategoria: 'monofasico' },
      { codigo: 'TRF-TRI', nombre: 'Transformador trifásico', categoria: 'transformador', subcategoria: 'trifasico' },
      { codigo: 'POZ-001', nombre: 'Pozo de revisión', categoria: 'pozo' },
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

  const consultar = (query: string) =>
    request(app.getHttpServer())
      .get(`/elementos${query}`)
      .set('Authorization', `Bearer ${token}`);

  it('filtra por una categoría', async () => {
    const res = await consultar('?categoria=poste').expect(200);
    expect(codigosDe(res.body)).toEqual(['POS-GEN', 'POS-HOR', 'POS-PLA']);
  });

  it('acepta varias categorías, separadas por coma o en parámetros repetidos', async () => {
    const porComa = await consultar('?categoria=poste,pozo').expect(200);
    expect(codigosDe(porComa.body)).toEqual(['POS-GEN', 'POS-HOR', 'POS-PLA', 'POZ-001']);

    const repetido = await consultar('?categoria=poste&categoria=pozo').expect(200);
    expect(codigosDe(repetido.body)).toEqual(['POS-GEN', 'POS-HOR', 'POS-PLA', 'POZ-001']);
  });

  it('filtra por subcategoría', async () => {
    const res = await consultar('?subcategoria=hormigon').expect(200);
    expect(codigosDe(res.body)).toEqual(['POS-HOR']);
  });

  it('une categorías y subcategorías: todos los transformadores más los postes de hormigón', async () => {
    const res = await consultar('?categoria=transformador&subcategoria=hormigon').expect(200);
    expect(codigosDe(res.body)).toEqual(['POS-HOR', 'TRF-MON', 'TRF-TRI']);
  });

  it('rechaza categorías o subcategorías que no existen', async () => {
    await consultar('?categoria=inventada').expect(400);
    await consultar('?subcategoria=inventada').expect(400);
    await consultar('?categoria=poste,inventada').expect(400);
  });

  it('ya no acepta las categorías retiradas cable y caja de revisión', async () => {
    await consultar('?categoria=cable').expect(400);
    await consultar('?categoria=caja de revision').expect(400);

    await request(app.getHttpServer())
      .post('/elementos')
      .set('Authorization', `Bearer ${token}`)
      .send({ codigo: 'X-9', nombre: 'Cable', categoria: 'cable' })
      .expect(400);
  });

  it('ingresa un elemento sin código, disponible y con su ubicación, y aparece en la consulta', async () => {
    const res = await request(app.getHttpServer())
      .post('/elementos/ingresar')
      .set('Authorization', `Bearer ${token}`)
      .send({ categoria: 'poste', subcategoria: 'hormigon', detalles: 'Poste de 12 m', ubicacion: 'Bodega central' })
      .expect(201);

    expect(res.body).toMatchObject({
      codigo: null,
      estado: 'disponible',
      categoria: 'poste',
      subcategoria: 'hormigon',
      nombre: 'Poste de 12 m',
      ubicacion: 'Bodega central',
    });

    const lista = await consultar(`?texto=${encodeURIComponent('Poste de 12')}`).expect(200);
    expect(lista.body.some((e: { id: number }) => e.id === res.body.id)).toBe(true);
  });

  it('valida el ingreso: categoría, subcategoría, detalles y ubicación', async () => {
    const ingresar = (cuerpo: object) =>
      request(app.getHttpServer())
        .post('/elementos/ingresar')
        .set('Authorization', `Bearer ${token}`)
        .send({ categoria: 'poste', detalles: 'Poste', ubicacion: 'Bodega', ...cuerpo });

    await ingresar({ categoria: 'inventada' }).expect(400);
    await ingresar({ categoria: 'pozo', subcategoria: 'hormigon' }).expect(400);
    await ingresar({ detalles: '   ' }).expect(400);
    await ingresar({ detalles: 'x'.repeat(121) }).expect(400);
    await ingresar({ ubicacion: '' }).expect(400);
  });

  it('guarda la subcategoría solo si corresponde a la categoría', async () => {
    const enviar = (cuerpo: object) =>
      request(app.getHttpServer())
        .post('/elementos')
        .set('Authorization', `Bearer ${token}`)
        .send(cuerpo);

    await enviar({ codigo: 'X-1', nombre: 'Pozo con subcategoría', categoria: 'pozo', subcategoria: 'hormigon' }).expect(400);
    await enviar({ codigo: 'X-2', nombre: 'Poste monofásico', categoria: 'poste', subcategoria: 'monofasico' }).expect(400);
    await enviar({ codigo: 'X-3', nombre: 'Gabinete', categoria: 'gabinete', subcategoria: 'plastico' }).expect(400);
  });
});
