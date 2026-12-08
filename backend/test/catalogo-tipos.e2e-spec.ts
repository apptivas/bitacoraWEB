import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { ArregloEntity } from '../src/arreglos/arreglo.entity.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { TurnstileService } from '../src/auth/turnstile.service.js';
import { CatalogoModule } from '../src/catalogo/catalogo.module.js';
import { CatalogoService } from '../src/catalogo/catalogo.service.js';
import { CategoriaCatalogoEntity } from '../src/catalogo/categoria-catalogo.entity.js';
import { GrupoCatalogoEntity } from '../src/catalogo/grupo-catalogo.entity.js';
import { OpcionCatalogoEntity } from '../src/catalogo/opcion-catalogo.entity.js';
import { MailService } from '../src/mail/mail.service.js';
import { UsuarioEntity } from '../src/usuarios/usuario.entity.js';
import { UsuariosModule } from '../src/usuarios/usuarios.module.js';
import { mockMailService } from './mock-correo.js';
import { mockTurnstileService } from './mock-turnstile.js';
import { registrarCuentaDePrueba } from './registro-prueba.js';

const TIPOS = [
  'Banco de 2 Transformadores en Cabina',
  'Banco de 2 Transformadores en Poste',
  'Banco de 3 Transformadores en Cabina',
  'Banco de 3 Transformadores en Poste',
  'Padmounted Monofásico en Cabina',
  'Padmounted Monofásico Exterior',
  'Padmounted Trifásico en Cabina',
  'Padmounted Trifásico Exterior',
  'Transformador Monofásico en Cabina',
  'Transformador Monofásico en Poste',
  'Transformador Trifásico en Cabina',
  'Transformador Trifásico en Poste',
];

interface GrupoVista { id: number; clave: string; etiqueta: string; dependeDeGrupoId: number | null; opciones: { etiqueta: string; valor: string }[] }

// Los transformadores tienen el grupo "Tipos" (banco, padmounted o convencional, en cabina, en poste o exterior).
describe('Catálogo: grupo Tipos de los transformadores (e2e)', () => {
  let app: INestApplication<App>;
  let datos: DataSource;
  let catalogo: CatalogoService;
  let token: string;

  const arbol = async () =>
    ((await request(app.getHttpServer()).get('/catalogo').set('Authorization', `Bearer ${token}`).expect(200)).body as {
      clave: string;
      grupos: GrupoVista[];
    }[]);
  const tiposDelCatalogo = async () => (await arbol()).find((c) => c.clave === 'transformador')!.grupos.find((g) => g.clave === 'tipos');

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: [ArregloEntity, UsuarioEntity, CategoriaCatalogoEntity, GrupoCatalogoEntity, OpcionCatalogoEntity],
          synchronize: true,
        }),
        UsuariosModule,
        AuthModule,
        CatalogoModule,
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
    catalogo = moduleRef.get(CatalogoService);
    token = (await registrarCuentaDePrueba(app, 'tecnico@elecgalapagos.com.ec', 'ClaveSegura1')).body.token as string;
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  it('el catálogo nuevo trae el grupo Tipos, después de Fases y Capacidad, con los 12 tipos en su orden', async () => {
    const grupos = (await arbol()).find((c) => c.clave === 'transformador')!.grupos;
    expect(grupos.map((g) => g.etiqueta)).toEqual(['Fases', 'Capacidad', 'Tipos']);
    const tipos = grupos.find((g) => g.clave === 'tipos')!;
    expect(tipos.etiqueta).toBe('Tipos');
    expect(tipos.dependeDeGrupoId).toBeNull();
    expect(tipos.opciones.map((o) => o.etiqueta)).toEqual(TIPOS);
    expect(new Set(tipos.opciones.map((o) => o.valor)).size).toBe(12);
  });

  it('una base ya creada sin ese grupo lo recibe al arrancar, sin tocar lo demás y sin duplicarlo', async () => {
    const grupo = await datos.getRepository(GrupoCatalogoEntity).findOneByOrFail({ categoria: 'transformador', clave: 'tipos' });
    await datos.getRepository(OpcionCatalogoEntity).delete({ grupoId: grupo.id });
    await datos.getRepository(GrupoCatalogoEntity).delete({ id: grupo.id });
    expect(await tiposDelCatalogo()).toBeUndefined();
    const antes = (await arbol()).find((c) => c.clave === 'transformador')!.grupos.map((g) => g.etiqueta);
    expect(antes).toEqual(['Fases', 'Capacidad']);

    await catalogo.onModuleInit();
    const despues = (await arbol()).find((c) => c.clave === 'transformador')!.grupos;
    expect(despues.map((g) => g.etiqueta)).toEqual(['Fases', 'Capacidad', 'Tipos']);
    expect(despues.find((g) => g.clave === 'tipos')!.opciones.map((o) => o.etiqueta)).toEqual(TIPOS);

    // Arrancar otra vez no lo repite.
    await catalogo.onModuleInit();
    expect((await arbol()).find((c) => c.clave === 'transformador')!.grupos.filter((g) => g.etiqueta === 'Tipos')).toHaveLength(1);
  });

  it('si el administrador ya había creado un grupo con ese nombre, no se agrega otro', async () => {
    const grupo = await datos.getRepository(GrupoCatalogoEntity).findOneByOrFail({ categoria: 'transformador', clave: 'tipos' });
    await datos.getRepository(GrupoCatalogoEntity).update({ id: grupo.id }, { clave: 'tipos_admin', activo: false });
    await catalogo.onModuleInit();
    const todos = await datos.getRepository(GrupoCatalogoEntity).findBy({ categoria: 'transformador' });
    expect(todos.filter((g) => g.etiqueta === 'Tipos')).toHaveLength(1);
  });
});
