import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule, getDataSourceToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ArregloEntity } from '../src/arreglos/arreglo.entity.js';
import { ArreglosService } from '../src/arreglos/arreglos.service.js';
import { opcionesBaseDeDatos } from '../src/base-de-datos/opciones-base-de-datos.js';
import { CategoriaCatalogoEntity } from '../src/catalogo/categoria-catalogo.entity.js';
import { GrupoCatalogoEntity } from '../src/catalogo/grupo-catalogo.entity.js';
import { OpcionCatalogoEntity } from '../src/catalogo/opcion-catalogo.entity.js';
import { CodigoLiberadoEntity } from '../src/codigos/codigo-liberado.entity.js';
import { ContadorCodigoEntity } from '../src/codigos/contador-codigo.entity.js';
import { ContactoEntity } from '../src/contacto/contacto.entity.js';
import { GbdEnlaceEntity } from '../src/gbd/gbd-enlace.entity.js';
import { SimbologiaPersonalEntity } from '../src/mapa/simbologia-personal.entity.js';
import { SolicitudEntity } from '../src/solicitudes/solicitud.entity.js';
import { UsuarioEntity } from '../src/usuarios/usuario.entity.js';

// Usa el mismo camino que Turso (TypeORM + cliente `libsql`), pero contra un archivo temporal en lugar de la base remota:
// libsql abre un archivo local cuando la "URL" es una ruta.
describe('Conexión TypeORM con el cliente de Turso (libsql)', () => {
  let carpeta: string;
  let moduleRef: TestingModule;
  let dataSource: DataSource;
  let service: ArreglosService;

  beforeAll(async () => {
    carpeta = mkdtempSync(join(tmpdir(), 'turso-'));
    const opciones = opcionesBaseDeDatos({ TURSO_DATABASE_URL: join(carpeta, 'prueba.db') });
    moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          ...opciones,
          autoLoadEntities: false,
          entities: [
            ArregloEntity,
            CategoriaCatalogoEntity,
            GrupoCatalogoEntity,
            OpcionCatalogoEntity,
            CodigoLiberadoEntity,
            ContadorCodigoEntity,
            ContactoEntity,
            GbdEnlaceEntity,
            SimbologiaPersonalEntity,
            SolicitudEntity,
            UsuarioEntity,
          ],
        }),
        TypeOrmModule.forFeature([ArregloEntity]),
      ],
      providers: [ArreglosService],
    }).compile();
    dataSource = moduleRef.get<DataSource>(getDataSourceToken());
    service = moduleRef.get(ArreglosService);
  });

  afterAll(async () => {
    await moduleRef?.close();
    // En Windows el archivo puede seguir bloqueado un momento después de cerrar la conexión.
    try {
      rmSync(carpeta, { recursive: true, force: true });
    } catch {
      // queda en la carpeta temporal del sistema
    }
  });

  it('crea todas las tablas del sistema', async () => {
    const filas: { name: string }[] = await dataSource.query(
      "SELECT name FROM sqlite_master WHERE type = 'table'",
    );
    const tablas = filas.map((f) => f.name);
    expect(tablas).toEqual(expect.arrayContaining(['arreglos', 'usuarios', 'solicitudes', 'contacto']));
  });

  it('guarda y lee a través de un servicio', async () => {
    const creado = await service.create([1, 2.5, -3]);
    expect(await service.findAll()).toContainEqual({ id: creado.id, valores: [1, 2.5, -3] });
  });

  it('confirma y revierte transacciones', async () => {
    await dataSource.transaction(async (m) => {
      await m.save(ArregloEntity, { valores: '[7]' });
    });
    await expect(
      dataSource.transaction(async (m) => {
        await m.save(ArregloEntity, { valores: '[8]' });
        throw new Error('revertir');
      }),
    ).rejects.toThrow('revertir');
    const valores = (await service.findAll()).map((a) => a.valores);
    expect(valores).toContainEqual([7]);
    expect(valores).not.toContainEqual([8]);
  });

  it('vuelve a sincronizar sin cambios sobre una base existente', async () => {
    await expect(dataSource.synchronize()).resolves.toBeUndefined();
  });
});
