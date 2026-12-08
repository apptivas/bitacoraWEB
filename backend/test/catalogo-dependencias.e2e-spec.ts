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
import { CategoriaCatalogoEntity } from '../src/catalogo/categoria-catalogo.entity.js';
import { GrupoCatalogoEntity } from '../src/catalogo/grupo-catalogo.entity.js';
import { OpcionCatalogoEntity } from '../src/catalogo/opcion-catalogo.entity.js';
import { CodigoLiberadoEntity } from '../src/codigos/codigo-liberado.entity.js';
import { ContadorCodigoEntity } from '../src/codigos/contador-codigo.entity.js';
import { MailService } from '../src/mail/mail.service.js';
import { ImagenAreaService } from '../src/mapa/imagen-area.service.js';
import { SolicitudEntity } from '../src/solicitudes/solicitud.entity.js';
import { SolicitudesModule } from '../src/solicitudes/solicitudes.module.js';
import { UsuarioEntity } from '../src/usuarios/usuario.entity.js';
import { UsuariosModule } from '../src/usuarios/usuarios.module.js';
import { mockMailService } from './mock-correo.js';
import { mockTurnstileService, TOKEN_TURNSTILE_PRUEBA } from './mock-turnstile.js';
import { registrarCuentaDePrueba } from './registro-prueba.js';

interface OpcionVista { id: number; valor: string; etiqueta: string; activa: boolean; padres: string[] }
interface GrupoVista { id: number; clave: string; etiqueta: string; activo: boolean; dependeDeGrupoId: number | null; opciones: OpcionVista[] }
interface CategoriaVista { clave: string; grupos: GrupoVista[] }

const MONOFASICAS = ['5 kVA', '10 kVA', '15 kVA', '25 kVA', '37.5 kVA', '50 kVA', '75 kVA', '100 kVA'];
const TRIFASICAS = [
  '15 kVA', '30 kVA', '45 kVA', '75 kVA', '112.5 kVA', '150 kVA', '225 kVA', '300 kVA', '500 kVA', '750 kVA',
  '1000 kVA', '1500 kVA', '2000 kVA', '2500 kVA',
];

// Los transformadores también exigen elegir su tipo (grupo Tipos): estas pruebas piden siempre el mismo.
const TIPO = 'transformador_trifasico_en_poste';

// Grupos que dependen de otro: la capacidad de un transformador según sus fases.
describe('Catálogo: opciones que dependen de otro grupo (e2e)', () => {
  let app: INestApplication<App>;
  let tokenUsuario: string;
  let tokenAdmin: string;

  const con = (token: string) => ({ Authorization: `Bearer ${token}` });
  const solicitud = (cuerpo: object) => ({
    detalles: 'Reemplazo',
    proyecto: 'Proyecto de prueba',
    nombreSolicitante: 'Técnico de Prueba',
    cantidad: 1,
    ...cuerpo,
  });
  const pedir = (subcategoria: string | undefined, categoria = 'transformador') =>
    request(app.getHttpServer())
      .post('/solicitudes')
      .set(con(tokenUsuario))
      .send(solicitud({ categoria, subcategoria: categoria === 'transformador' ? [subcategoria, TIPO].filter(Boolean).join(',') : subcategoria }));
  const post = (ruta: string, cuerpo: object) =>
    request(app.getHttpServer()).post(ruta).set(con(tokenAdmin)).send(cuerpo);
  const quitar = (ruta: string) => request(app.getHttpServer()).delete(ruta).set(con(tokenAdmin));
  const arbol = async (ruta = '/catalogo/administracion', token = tokenAdmin) =>
    (await request(app.getHttpServer()).get(ruta).set(con(token)).expect(200)).body as CategoriaVista[];
  const grupoDe = async (categoria: string, clave: string) =>
    (await arbol()).find((c) => c.clave === categoria)!.grupos.find((g) => g.clave === clave)!;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: [
            ArregloEntity, UsuarioEntity, SolicitudEntity, ContadorCodigoEntity, CodigoLiberadoEntity,
            CategoriaCatalogoEntity, GrupoCatalogoEntity, OpcionCatalogoEntity,
          ],
          synchronize: true,
        }),
        UsuariosModule,
        AuthModule,
        SolicitudesModule,
        CatalogoModule,
      ],
    })
      .overrideProvider(MailService)
      .useValue(mockMailService)
      .overrideProvider(ImagenAreaService)
      .useValue({ generar: async () => null })
      .overrideProvider(TurnstileService)
      .useValue(mockTurnstileService)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();

    tokenUsuario = (await registrarCuentaDePrueba(app, 'tecnico@elecgalapagos.com.ec', 'ClaveSegura1')).body.token as string;
    await registrarCuentaDePrueba(app, 'admin@elecgalapagos.com.ec', 'ClaveSegura1');
    await moduleRef
      .get<DataSource>(getDataSourceToken())
      .getRepository(UsuarioEntity)
      .update({ correo: 'admin@elecgalapagos.com.ec' }, { rol: 'admin' });
    tokenAdmin = (
      await request(app.getHttpServer()).post('/auth/login').send({ turnstileToken: TOKEN_TURNSTILE_PRUEBA, correo: 'admin@elecgalapagos.com.ec', clave: 'ClaveSegura1' }).expect(200)
    ).body.token as string;
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  describe('capacidad de los transformadores', () => {
    it('el catálogo ofrece las capacidades de cada tipo, con las compartidas en los dos', async () => {
      const capacidad = (await arbol('/catalogo', tokenUsuario)).find((c) => c.clave === 'transformador')!.grupos.find((g) => g.clave === 'capacidad')!;
      const fases = (await arbol('/catalogo', tokenUsuario)).find((c) => c.clave === 'transformador')!.grupos.find((g) => g.clave === 'fases')!;
      expect(capacidad.dependeDeGrupoId).toBe(fases.id);
      expect(capacidad.opciones.filter((o) => o.padres.includes('monofasico')).map((o) => o.etiqueta)).toEqual(MONOFASICAS);
      expect(capacidad.opciones.filter((o) => o.padres.includes('trifasico')).map((o) => o.etiqueta)).toEqual(TRIFASICAS);
      // 15 y 75 kVA son una sola opción que aplica a las dos fases.
      expect(capacidad.opciones.filter((o) => o.padres.length === 2).map((o) => o.etiqueta)).toEqual(['15 kVA', '75 kVA']);
      expect(capacidad.opciones).toHaveLength(20);
    });

    it('acepta cada capacidad con la fase que le corresponde', async () => {
      for (const etiqueta of MONOFASICAS) {
        const valor = etiqueta.replace('.', '_').replace(' ', '_').toLowerCase();
        const res = await pedir(`monofasico,${valor}`).expect(201);
        expect(res.body[0].subcategoria).toBe(`monofasico,${valor},${TIPO}`);
      }
      for (const etiqueta of TRIFASICAS) {
        const valor = etiqueta.replace('.', '_').replace(' ', '_').toLowerCase();
        await pedir(`trifasico,${valor}`).expect(201);
      }
    });

    it('rechaza una capacidad que no existe para la fase elegida', async () => {
      const mono = await pedir('monofasico,300_kva').expect(400);
      expect(mono.body.message).toBe('Capacidad "300 kVA" no está disponible para Fases "Monofásico".');
      const tri = await pedir('trifasico,5_kva').expect(400);
      expect(tri.body.message).toBe('Capacidad "5 kVA" no está disponible para Fases "Trifásico".');
      await pedir('monofasico,2500_kva').expect(400);
      await pedir('trifasico,100_kva').expect(400);
    });

    it('la capacidad es obligatoria y, sin la fase, se pide primero la fase', async () => {
      expect((await pedir('trifasico').expect(400)).body.message).toBe('Debe elegir: Capacidad.');
      expect((await pedir(undefined).expect(400)).body.message).toBe('Debe elegir: Fases.');
      expect((await pedir('15_kva').expect(400)).body.message).toBe('Debe elegir: Fases.');
    });

    it('el historial se filtra por fase, por capacidad o por las dos', async () => {
      const filtrar = async (subcategoria: string) =>
        (await request(app.getHttpServer()).get(`/solicitudes?subcategoria=${subcategoria}`).set(con(tokenUsuario)).expect(200)).body as { subcategoria: string }[];
      const soloTrifasicas = await filtrar('trifasico');
      expect(soloTrifasicas).toHaveLength(TRIFASICAS.length);
      expect(soloTrifasicas.every((s) => s.subcategoria.startsWith('trifasico,'))).toBe(true);
      // 15 kVA se pidió una vez como monofásico y una como trifásico.
      expect((await filtrar('15_kva')).map((s) => s.subcategoria).sort()).toEqual([`monofasico,15_kva,${TIPO}`, `trifasico,15_kva,${TIPO}`]);
      expect((await filtrar('trifasico,15_kva')).map((s) => s.subcategoria)).toEqual([`trifasico,15_kva,${TIPO}`]);
      // O dentro del grupo de capacidad, Y entre fase y capacidad.
      expect((await filtrar('trifasico,5_kva,30_kva')).map((s) => s.subcategoria)).toEqual([`trifasico,30_kva,${TIPO}`]);
    });

    it('quitar una fase deja de aceptar sus capacidades; las solicitudes anteriores se conservan', async () => {
      const fases = await grupoDe('transformador', 'fases');
      const mono = fases.opciones.find((o) => o.valor === 'monofasico')!;
      await quitar(`/catalogo/opciones/${mono.id}`).expect(200);
      await pedir('monofasico,5_kva').expect(400);
      await pedir('trifasico,30_kva').expect(201);
      const historial = (await request(app.getHttpServer()).get('/solicitudes?subcategoria=monofasico').set(con(tokenUsuario)).expect(200)).body;
      expect(historial.length).toBeGreaterThan(0);
    });
  });

  describe('crear grupos y opciones que dependen de otro', () => {
    let categoria: string;
    let idTipo: number;
    let idTamano: number;

    it('un grupo nuevo puede depender de otro grupo activo de su categoría', async () => {
      const nueva = await post('/catalogo/categorias', { etiqueta: 'Luminarias', prefijo: 'LU', digitos: 4, inicio: 1 }).expect(201);
      categoria = nueva.body.clave;
      const tipo = await post(`/catalogo/categorias/${categoria}/grupos`, { etiqueta: 'Tipo' }).expect(201);
      idTipo = tipo.body.id;
      expect(tipo.body.dependeDeGrupoId).toBeNull();
      await post(`/catalogo/grupos/${idTipo}/opciones`, { etiqueta: 'Led' }).expect(201);
      await post(`/catalogo/grupos/${idTipo}/opciones`, { etiqueta: 'Sodio' }).expect(201);
      await post(`/catalogo/grupos/${idTipo}/opciones`, { etiqueta: 'Solar' }).expect(201);

      const tamano = await post(`/catalogo/categorias/${categoria}/grupos`, { etiqueta: 'Potencia', dependeDeGrupoId: idTipo }).expect(201);
      idTamano = tamano.body.id;
      expect(tamano.body.dependeDeGrupoId).toBe(idTipo);
      expect((await grupoDe(categoria, 'potencia')).dependeDeGrupoId).toBe(idTipo);
    });

    it('rechaza una dependencia que no es un grupo activo de la misma categoría', async () => {
      const ruta = `/catalogo/categorias/${categoria}/grupos`;
      const mensaje = 'El grupo del que depende debe ser otro grupo activo de esta categoría.';
      const idDePoste = (await grupoDe('poste', 'altura')).id;
      for (const dependeDeGrupoId of [99999, idDePoste, '1', 1.5, true, {}]) {
        const res = await post(ruta, { etiqueta: `Extra ${JSON.stringify(dependeDeGrupoId)}`, dependeDeGrupoId }).expect(400);
        expect(res.body.message).toBe(mensaje);
      }
      // Sin dependencia (o con null) el grupo es independiente.
      expect((await post(ruta, { etiqueta: 'Libre', dependeDeGrupoId: null }).expect(201)).body.dependeDeGrupoId).toBeNull();
      // Un grupo quitado tampoco sirve.
      const quitado = await post(ruta, { etiqueta: 'Quitado' }).expect(201);
      await quitar(`/catalogo/grupos/${quitado.body.id}`).expect(200);
      await post(ruta, { etiqueta: 'Hijo del quitado', dependeDeGrupoId: quitado.body.id }).expect(400);
    });

    it('en un grupo dependiente, cada opción debe decir a cuáles aplica', async () => {
      const ruta = `/catalogo/grupos/${idTamano}/opciones`;
      const sinPadres = await post(ruta, { etiqueta: '20 W' }).expect(400);
      expect(sinPadres.body.message).toBe('Indica a qué opciones de Tipo aplica.');
      await post(ruta, { etiqueta: '20 W', padres: [] }).expect(400);
      await post(ruta, { etiqueta: '20 W', padres: 'led' }).expect(400);
      await post(ruta, { etiqueta: '20 W', padres: [1] }).expect(400);
      // Una opción que no es del grupo del que depende, o que no existe, no vale.
      const ajena = await post(ruta, { etiqueta: '20 W', padres: ['12m'] }).expect(400);
      expect(ajena.body.message).toBe('"12m" no es una opción activa de Tipo.');
      await post(ruta, { etiqueta: '20 W', padres: ['led', 'inexistente'] }).expect(400);
      expect(await grupoDe(categoria, 'potencia').then((g) => g.opciones)).toHaveLength(0);

      const ok = await post(ruta, { etiqueta: '20 W', padres: ['led', 'led', 'solar'] }).expect(201);
      // Sin repetidos.
      expect(ok.body.padres).toEqual(['led', 'solar']);
    });

    it('en un grupo independiente la opción no lleva "aplica a"', async () => {
      const res = await post(`/catalogo/grupos/${idTipo}/opciones`, { etiqueta: 'Halógeno', padres: ['led'] }).expect(400);
      expect(res.body.message).toBe('Este grupo no depende de otro: la opción no lleva "aplica a".');
      await post(`/catalogo/grupos/${idTipo}/opciones`, { etiqueta: 'Halógeno', padres: [] }).expect(201);
    });

    it('lo pedido sigue las reglas: solo las opciones que aplican, y es obligatorio si hay alguna', async () => {
      await post(`/catalogo/grupos/${idTamano}/opciones`, { etiqueta: '150 W', padres: ['sodio'] }).expect(201);
      await post(`/catalogo/grupos/${idTamano}/opciones`, { etiqueta: '70 W', padres: ['led', 'sodio'] }).expect(201);

      await pedir('led,20_w', categoria).expect(201);
      await pedir('led,70_w', categoria).expect(201);
      await pedir('sodio,150_w', categoria).expect(201);
      expect((await pedir('led,150_w', categoria).expect(400)).body.message).toBe('Potencia "150 W" no está disponible para Tipo "Led".');
      expect((await pedir('sodio,20_w', categoria).expect(400)).body.message).toBe('Potencia "20 W" no está disponible para Tipo "Sodio".');
      expect((await pedir('led', categoria).expect(400)).body.message).toBe('Debe elegir: Potencia.');
    });

    it('si a una opción no le corresponde ninguna del grupo dependiente, ese grupo no se exige', async () => {
      // "Solar" aplica a 20 W; "Halógeno" no tiene ninguna.
      await pedir('halogeno', categoria).expect(201);
      const res = await pedir('halogeno,20_w', categoria).expect(400);
      expect(res.body.message).toBe('Potencia "20 W" no está disponible para Tipo "Halógeno".');
    });

    it('al quitar la opción de la que depende, sus capacidades dejan de aplicar a ella', async () => {
      const tipo = await grupoDe(categoria, 'tipo');
      const sodio = tipo.opciones.find((o) => o.valor === 'sodio')!;
      await quitar(`/catalogo/opciones/${sodio.id}`).expect(200);
      await pedir('sodio,150_w', categoria).expect(400);
      await pedir('led,70_w', categoria).expect(201);
    });

    it('si se quita el grupo del que depende, el grupo funciona como independiente', async () => {
      await quitar(`/catalogo/grupos/${idTipo}`).expect(200);
      // Ya no hay Tipo: queda solo Potencia, con todas sus opciones, y se pide una sola.
      await pedir('20_w', categoria).expect(201);
      await pedir('150_w', categoria).expect(201);
      await pedir('led,20_w', categoria).expect(400);
      // Tampoco se pueden agregar opciones con "aplica a" a un grupo cuyo padre ya no está.
      await post(`/catalogo/grupos/${idTamano}/opciones`, { etiqueta: '10 W', padres: ['led'] }).expect(400);
      await post(`/catalogo/grupos/${idTamano}/opciones`, { etiqueta: '10 W' }).expect(201);
    });

    it('solo un administrador puede crear grupos y opciones con dependencia', async () => {
      await request(app.getHttpServer())
        .post(`/catalogo/categorias/${categoria}/grupos`)
        .set(con(tokenUsuario))
        .send({ etiqueta: 'Otro', dependeDeGrupoId: idTamano })
        .expect(403);
    });
  });
});
