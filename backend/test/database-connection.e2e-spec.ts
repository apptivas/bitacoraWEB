import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule, getDataSourceToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ArregloEntity } from '../src/arreglos/arreglo.entity.js';
import { ArreglosService } from '../src/arreglos/arreglos.service.js';

// Prueba de conexión TypeORM <-> SQLite usando una base en memoria,
// para no tocar bitacora.sqlite.
describe('Conexión TypeORM con SQLite (e2e)', () => {
  let moduleRef: TestingModule;
  let dataSource: DataSource;
  let service: ArreglosService;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: [ArregloEntity],
          synchronize: true,
        }),
        TypeOrmModule.forFeature([ArregloEntity]),
      ],
      providers: [ArreglosService],
    }).compile();

    dataSource = moduleRef.get<DataSource>(getDataSourceToken());
    service = moduleRef.get(ArreglosService);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('abre la conexión con el driver better-sqlite3', () => {
    expect(dataSource.isInitialized).toBe(true);
    expect(dataSource.options.type).toBe('better-sqlite3');
  });

  it('ejecuta una consulta SQL directa contra SQLite', async () => {
    const [fila] = await dataSource.query('SELECT 1 AS ok');
    expect(fila).toEqual({ ok: 1 });
  });

  it('crea la tabla arreglos a partir de la entidad', async () => {
    const tablas = await dataSource.query(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'arreglos'",
    );
    expect(tablas).toEqual([{ name: 'arreglos' }]);
  });

  it('guarda y lee un arreglo a través del servicio', async () => {
    const creado = await service.create([1, 2.5, -3]);
    const todos = await service.findAll();

    expect(todos).toContainEqual({ id: creado.id, valores: [1, 2.5, -3] });
  });
});
