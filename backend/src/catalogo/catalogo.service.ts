import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CATALOGO_INICIAL, type CategoriaInicial } from './catalogo-inicial.js';
import {
  GrupoVigente,
  Numeracion,
  PATRON_CLAVE,
  PATRON_PREFIJO,
  claveDesdeNombre,
  claveLibre,
  limiteCodigo,
  normalizarNombre,
  validarSubcategoriaEn,
  listarValores,
} from './catalogo-reglas.js';
import { CategoriaCatalogoEntity } from './categoria-catalogo.entity.js';
import { GrupoCatalogoEntity } from './grupo-catalogo.entity.js';
import { OpcionCatalogoEntity } from './opcion-catalogo.entity.js';

export interface OpcionVista {
  id: number;
  valor: string;
  etiqueta: string;
  activa: boolean;
  // Valores de las opciones del grupo del que depende su grupo a las que aplica. Vacío: aplica a todas.
  padres: string[];
}

export interface GrupoVista {
  id: number;
  clave: string;
  etiqueta: string;
  activo: boolean;
  // Id del grupo de la misma categoría del que depende (Capacidad depende de Fases), o null.
  dependeDeGrupoId: number | null;
  opciones: OpcionVista[];
}

export interface CategoriaVista {
  clave: string;
  etiqueta: string;
  prefijo: string;
  digitos: number;
  inicio: number;
  activa: boolean;
  grupos: GrupoVista[];
}

// La clave (y el valor de las opciones) es opcional: si no viene, se genera a partir del nombre.
export interface NuevaCategoria {
  clave?: string;
  etiqueta: string;
  prefijo: string;
  digitos: number;
  inicio: number;
}

export interface NuevoGrupo {
  clave?: string;
  etiqueta: string;
  // Id de otro grupo activo de la categoría: las opciones de este se ofrecen según lo elegido en aquel.
  dependeDeGrupoId?: unknown;
}

export interface NuevaOpcion {
  valor?: string;
  etiqueta: string;
  // Obligatorio si el grupo depende de otro: valores de las opciones de aquel a las que aplica.
  padres?: unknown;
}

function textoEtiqueta(valor: unknown, nombre: string): string {
  if (typeof valor !== 'string' || valor.trim() === '' || valor.trim().length > 80) {
    throw new BadRequestException(`${nombre} es obligatorio (máximo 80 caracteres).`);
  }
  return valor.trim();
}

@Injectable()
export class CatalogoService implements OnModuleInit {
  constructor(
    @InjectRepository(CategoriaCatalogoEntity)
    private readonly categorias: Repository<CategoriaCatalogoEntity>,
    @InjectRepository(GrupoCatalogoEntity)
    private readonly grupos: Repository<GrupoCatalogoEntity>,
    @InjectRepository(OpcionCatalogoEntity)
    private readonly opciones: Repository<OpcionCatalogoEntity>,
  ) {}

  // Primera vez: carga la clasificación inicial. Después, la base manda: solo se agregan los grupos nuevos del catálogo
  // inicial que esta base todavía no tiene (por ejemplo, los Tipos de transformador).
  async onModuleInit(): Promise<void> {
    if ((await this.categorias.count()) > 0) {
      await this.completarGruposFaltantes();
      return;
    }
    for (const [i, cat] of CATALOGO_INICIAL.entries()) {
      await this.categorias.save(
        this.categorias.create({
          clave: cat.clave,
          etiqueta: cat.etiqueta,
          prefijo: cat.prefijo,
          digitos: cat.digitos,
          inicio: cat.inicio,
          activa: true,
          orden: i + 1,
        }),
      );
      const idsDeGrupos = new Map<string, number>();
      for (const [j, grupo] of cat.grupos.entries()) {
        idsDeGrupos.set(grupo.clave, await this.sembrarGrupo(cat.clave, grupo, j + 1, idsDeGrupos));
      }
    }
  }

  // Guarda un grupo del catálogo inicial con sus opciones y devuelve su id. Las opciones cuyo valor ya existe en otro
  // grupo se omiten (el valor es único en todo el catálogo).
  private async sembrarGrupo(
    categoria: string,
    grupo: CategoriaInicial['grupos'][number],
    orden: number,
    idsDeGrupos: Map<string, number>,
  ): Promise<number> {
    const guardado = await this.grupos.save(
      this.grupos.create({
        categoria,
        clave: grupo.clave,
        etiqueta: grupo.etiqueta,
        activo: true,
        orden,
        dependeDeGrupoId: grupo.dependeDe ? (idsDeGrupos.get(grupo.dependeDe) ?? null) : null,
      }),
    );
    const existentes = new Set((await this.opciones.find()).map((o) => o.valor));
    let k = 0;
    for (const opcion of grupo.opciones) {
      if (existentes.has(opcion.valor)) continue;
      await this.opciones.save(
        this.opciones.create({
          grupoId: guardado.id,
          valor: opcion.valor,
          etiqueta: opcion.etiqueta,
          activa: true,
          orden: ++k,
          padres: opcion.padres?.length ? opcion.padres : null,
        }),
      );
    }
    return guardado.id;
  }

  // Base ya creada: agrega los grupos del catálogo inicial que le faltan, al final de su categoría. Se reconoce un grupo
  // por su clave o por su nombre, para no duplicar uno que el administrador ya creó (aunque lo haya desactivado).
  private async completarGruposFaltantes(): Promise<void> {
    for (const cat of CATALOGO_INICIAL) {
      if (!(await this.categorias.findOneBy({ clave: cat.clave }))) continue;
      const delaCategoria = await this.grupos.find({ where: { categoria: cat.clave } });
      const idsDeGrupos = new Map(delaCategoria.map((g) => [g.clave, g.id]));
      let orden = delaCategoria.reduce((mayor, g) => Math.max(mayor, g.orden), 0);
      for (const grupo of cat.grupos) {
        const yaExiste = delaCategoria.some(
          (g) => g.clave === grupo.clave || normalizarNombre(g.etiqueta) === normalizarNombre(grupo.etiqueta),
        );
        if (yaExiste) continue;
        idsDeGrupos.set(grupo.clave, await this.sembrarGrupo(cat.clave, grupo, ++orden, idsDeGrupos));
      }
    }
  }

  // Árbol del catálogo. Con `soloActivos`, lo que ven los usuarios; sin él, también lo desactivado (administración).
  private async arbol(soloActivos: boolean): Promise<CategoriaVista[]> {
    const [cats, grupos, opciones] = await Promise.all([
      this.categorias.find({ order: { orden: 'ASC', clave: 'ASC' } }),
      this.grupos.find({ order: { orden: 'ASC', id: 'ASC' } }),
      this.opciones.find({ order: { orden: 'ASC', id: 'ASC' } }),
    ]);
    return cats
      .filter((c) => !soloActivos || c.activa)
      .map((c) => ({
        clave: c.clave,
        etiqueta: c.etiqueta,
        prefijo: c.prefijo,
        digitos: c.digitos,
        inicio: c.inicio,
        activa: c.activa,
        grupos: grupos
          .filter((g) => g.categoria === c.clave && (!soloActivos || g.activo))
          .map((g) => ({
            id: g.id,
            clave: g.clave,
            etiqueta: g.etiqueta,
            activo: g.activo,
            dependeDeGrupoId: g.dependeDeGrupoId ?? null,
            opciones: opciones
              .filter((o) => o.grupoId === g.id && (!soloActivos || o.activa))
              .map((o) => ({ id: o.id, valor: o.valor, etiqueta: o.etiqueta, activa: o.activa, padres: o.padres ?? [] })),
          })),
      }));
  }

  listarParaUsuarios(): Promise<CategoriaVista[]> {
    return this.arbol(true);
  }

  listarParaAdministracion(): Promise<CategoriaVista[]> {
    return this.arbol(false);
  }

  // Grupos con opciones activas de una categoría activa, para validar una solicitud.
  private async gruposVigentes(categoria: string): Promise<GrupoVigente[]> {
    const vista = (await this.arbol(true)).find((c) => c.clave === categoria);
    if (!vista) return [];
    return vista.grupos.map((g) => ({
      clave: String(g.id),
      etiqueta: g.etiqueta,
      dependeDe: g.dependeDeGrupoId !== null ? String(g.dependeDeGrupoId) : undefined,
      opciones: g.opciones.map((o) => ({ valor: o.valor, etiqueta: o.etiqueta, padres: o.padres })),
    }));
  }

  async existeCategoriaActiva(clave: string): Promise<boolean> {
    return (await this.categorias.findOneBy({ clave, activa: true })) !== null;
  }

  // Valida una subcategoría contra el catálogo activo. Lanza 400 si no cumple las reglas.
  async validarSubcategoria(categoria: string, valor: unknown): Promise<string | null> {
    if (!(await this.existeCategoriaActiva(categoria))) {
      throw new BadRequestException('Categoría no válida.');
    }
    return validarSubcategoriaEn(await this.gruposVigentes(categoria), valor);
  }

  // Valida los filtros de una consulta. Acepta también categorías y opciones desactivadas,
  // porque el historial puede contenerlas.
  async validarFiltro(categorias: string[], subcategorias: string[]): Promise<void> {
    const todas = await this.arbol(false);
    const clavesCategorias = new Set(todas.map((c) => c.clave));
    if (categorias.some((c) => !clavesCategorias.has(c))) {
      throw new BadRequestException('Categoría no válida.');
    }
    const valores = new Set(todas.flatMap((c) => c.grupos.flatMap((g) => g.opciones.map((o) => o.valor))));
    if (subcategorias.some((s) => !valores.has(s))) {
      throw new BadRequestException('Subcategoría no válida.');
    }
  }

  // Para el filtro: a qué grupo pertenece cada opción (incluidas las desactivadas).
  async mapaGrupos(): Promise<Record<string, string>> {
    const mapa: Record<string, string> = {};
    for (const c of await this.arbol(false)) {
      for (const g of c.grupos) for (const o of g.opciones) mapa[o.valor] = String(g.id);
    }
    return mapa;
  }

  // Nombre visible de una subcategoría guardada, por ejemplo "12m,madera" -> "12 m · Madera".
  async etiquetaSubcategoria(valor: string | null): Promise<string> {
    const etiquetas = new Map<string, string>();
    for (const c of await this.arbol(false)) {
      for (const g of c.grupos) for (const o of g.opciones) etiquetas.set(o.valor, o.etiqueta);
    }
    return listarValores(valor)
      .map((v) => etiquetas.get(v) ?? v)
      .join(' · ');
  }

  async etiquetaCategoria(clave: string): Promise<string> {
    const categoria = await this.categorias.findOneBy({ clave });
    return categoria?.etiqueta ?? clave;
  }

  // Numeración de una categoría, para generar sus códigos.
  async numeracion(clave: string): Promise<Numeracion> {
    const categoria = await this.categorias.findOneBy({ clave });
    if (!categoria) throw new BadRequestException('Categoría no válida.');
    return { prefijo: categoria.prefijo, digitos: categoria.digitos, inicio: categoria.inicio };
  }

  // ---- Administración ----

  async crearCategoria(datos: NuevaCategoria): Promise<CategoriaCatalogoEntity> {
    const etiqueta = textoEtiqueta(datos.etiqueta, 'El nombre');
    const prefijo = typeof datos.prefijo === 'string' ? datos.prefijo.trim() : '';
    if (!PATRON_PREFIJO.test(prefijo)) {
      throw new BadRequestException('El prefijo solo puede tener letras mayúsculas (máximo 6). Puede quedar vacío.');
    }
    if (!Number.isInteger(datos.digitos) || datos.digitos < 1 || datos.digitos > 9) {
      throw new BadRequestException('Los dígitos deben ser un entero entre 1 y 9.');
    }
    const numeracion = { prefijo, digitos: datos.digitos, inicio: datos.inicio };
    if (!Number.isInteger(datos.inicio) || datos.inicio < 1 || datos.inicio > limiteCodigo(numeracion)) {
      throw new BadRequestException(`El número inicial debe estar entre 1 y ${limiteCodigo(numeracion)}.`);
    }

    // No puede haber dos categorías activas con el mismo nombre.
    const existentes = await this.categorias.find();
    if (existentes.some((c) => c.activa && normalizarNombre(c.etiqueta) === normalizarNombre(etiqueta))) {
      throw new ConflictException('Ya existe una categoría con ese nombre.');
    }
    // La clave se escribe a mano solo si hace falta una exacta; si no, se genera del nombre.
    const clavesUsadas = new Set(existentes.map((c) => c.clave));
    const claveEscrita = typeof datos.clave === 'string' ? datos.clave.trim() : '';
    if (claveEscrita !== '' && !PATRON_CLAVE.test(claveEscrita)) {
      throw new BadRequestException('La clave solo puede tener minúsculas, números y guion bajo (máximo 40).');
    }
    if (claveEscrita !== '' && clavesUsadas.has(claveEscrita)) {
      throw new ConflictException('Ya existe una categoría con esa clave.');
    }
    const clave = claveEscrita !== '' ? claveEscrita : claveLibre(claveDesdeNombre(etiqueta), (c) => clavesUsadas.has(c));
    // Dos categorías con el mismo prefijo producirían códigos parecidos, así que el prefijo es único.
    if (await this.categorias.findOneBy({ prefijo })) {
      throw new ConflictException('Ya existe una categoría con ese prefijo.');
    }

    const ultimo = await this.categorias.find({ order: { orden: 'DESC' }, take: 1 });
    return this.categorias.save(
      this.categorias.create({
        clave,
        etiqueta,
        prefijo,
        digitos: datos.digitos,
        inicio: datos.inicio,
        activa: true,
        orden: (ultimo[0]?.orden ?? 0) + 1,
      }),
    );
  }

  async crearGrupo(categoriaClave: string, datos: NuevoGrupo): Promise<GrupoCatalogoEntity> {
    const categoria = await this.categorias.findOneBy({ clave: categoriaClave, activa: true });
    if (!categoria) throw new NotFoundException('La categoría no existe o está desactivada.');
    const etiqueta = textoEtiqueta(datos.etiqueta, 'El nombre');
    const delaCategoria = await this.grupos.find({ where: { categoria: categoriaClave } });
    // No puede haber dos grupos activos con el mismo nombre en una categoría.
    if (delaCategoria.some((g) => g.activo && normalizarNombre(g.etiqueta) === normalizarNombre(etiqueta))) {
      throw new ConflictException('Ya existe un grupo con ese nombre en esta categoría.');
    }
    const clavesUsadas = new Set(delaCategoria.map((g) => g.clave));
    const claveEscrita = typeof datos.clave === 'string' ? datos.clave.trim() : '';
    if (claveEscrita !== '' && !PATRON_CLAVE.test(claveEscrita)) {
      throw new BadRequestException('La clave solo puede tener minúsculas, números y guion bajo (máximo 40).');
    }
    if (claveEscrita !== '' && clavesUsadas.has(claveEscrita)) {
      throw new ConflictException('Ya existe un grupo con esa clave en esta categoría.');
    }
    const clave = claveEscrita !== '' ? claveEscrita : claveLibre(claveDesdeNombre(etiqueta), (c) => clavesUsadas.has(c));
    // Si depende de otro grupo, ese debe ser un grupo activo de la misma categoría.
    let dependeDeGrupoId: number | null = null;
    if (datos.dependeDeGrupoId !== undefined && datos.dependeDeGrupoId !== null) {
      const idPadre = datos.dependeDeGrupoId;
      const padre = typeof idPadre === 'number' && Number.isInteger(idPadre) ? delaCategoria.find((g) => g.id === idPadre) : undefined;
      if (!padre || !padre.activo) {
        throw new BadRequestException('El grupo del que depende debe ser otro grupo activo de esta categoría.');
      }
      dependeDeGrupoId = padre.id;
    }
    const ultimo = await this.grupos.find({ where: { categoria: categoriaClave }, order: { orden: 'DESC' }, take: 1 });
    return this.grupos.save(
      this.grupos.create({
        categoria: categoriaClave,
        clave,
        etiqueta,
        activo: true,
        orden: (ultimo[0]?.orden ?? 0) + 1,
        dependeDeGrupoId,
      }),
    );
  }

  async crearOpcion(grupoId: number, datos: NuevaOpcion): Promise<OpcionCatalogoEntity> {
    const grupo = await this.grupos.findOneBy({ id: grupoId, activo: true });
    if (!grupo) throw new NotFoundException('El grupo no existe o está desactivado.');
    const categoria = await this.categorias.findOneBy({ clave: grupo.categoria, activa: true });
    if (!categoria) throw new NotFoundException('La categoría de este grupo está desactivada.');
    const etiqueta = textoEtiqueta(datos.etiqueta, 'El nombre');
    const todas = await this.opciones.find();
    // No puede haber dos opciones activas con el mismo nombre en un grupo.
    if (todas.some((o) => o.grupoId === grupoId && o.activa && normalizarNombre(o.etiqueta) === normalizarNombre(etiqueta))) {
      throw new ConflictException('Ya existe una opción con ese nombre en este grupo.');
    }
    // El valor se guarda en las solicitudes, así que no puede repetirse, ni siquiera si está desactivado. Si no se
    // escribe uno, se genera del nombre y, si ya existe, se le agrega un número (`rojo`, `rojo_2`...).
    const valoresUsados = new Set(todas.map((o) => o.valor));
    const valorEscrito = typeof datos.valor === 'string' ? datos.valor.trim() : '';
    if (valorEscrito !== '' && !PATRON_CLAVE.test(valorEscrito)) {
      throw new BadRequestException('El valor solo puede tener minúsculas, números y guion bajo (máximo 40).');
    }
    if (valorEscrito !== '' && valoresUsados.has(valorEscrito)) {
      throw new ConflictException('Ya existe una opción con ese valor.');
    }
    const valor = valorEscrito !== '' ? valorEscrito : claveLibre(claveDesdeNombre(etiqueta), (v) => valoresUsados.has(v));
    const padres = await this.validarPadres(grupo, datos.padres, todas);
    const ultimo = await this.opciones.find({ where: { grupoId }, order: { orden: 'DESC' }, take: 1 });
    return this.opciones.save(
      this.opciones.create({
        grupoId,
        valor,
        etiqueta,
        activa: true,
        orden: (ultimo[0]?.orden ?? 0) + 1,
        padres,
      }),
    );
  }

  // En un grupo que depende de otro, la opción debe indicar a qué opciones de aquel aplica (al menos una, todas activas).
  // En un grupo independiente no lleva nada. Si el grupo del que depende ya fue quitado, la dependencia no cuenta.
  private async validarPadres(grupo: GrupoCatalogoEntity, padres: unknown, opciones: OpcionCatalogoEntity[]): Promise<string[] | null> {
    const grupoPadre = grupo.dependeDeGrupoId === null ? null : await this.grupos.findOneBy({ id: grupo.dependeDeGrupoId, activo: true });
    const indicados = padres === undefined || padres === null ? [] : padres;
    if (!Array.isArray(indicados) || indicados.some((p) => typeof p !== 'string')) {
      throw new BadRequestException('Indica a qué opciones aplica como una lista de valores.');
    }
    if (!grupoPadre) {
      if (indicados.length > 0) {
        throw new BadRequestException('Este grupo no depende de otro: la opción no lleva "aplica a".');
      }
      return null;
    }
    const unicos = [...new Set(indicados as string[])];
    if (unicos.length === 0) {
      throw new BadRequestException(`Indica a qué opciones de ${grupoPadre.etiqueta} aplica.`);
    }
    const activasDelPadre = new Set(opciones.filter((o) => o.grupoId === grupoPadre.id && o.activa).map((o) => o.valor));
    const invalida = unicos.find((p) => !activasDelPadre.has(p));
    if (invalida !== undefined) {
      throw new BadRequestException(`"${invalida}" no es una opción activa de ${grupoPadre.etiqueta}.`);
    }
    return unicos;
  }

  // Desactivar no borra: la opción deja de ofrecerse, pero las solicitudes existentes la siguen mostrando.
  async desactivarCategoria(clave: string): Promise<void> {
    const categoria = await this.categorias.findOneBy({ clave });
    if (!categoria) throw new NotFoundException('La categoría no existe.');
    await this.categorias.update({ clave }, { activa: false });
  }

  async desactivarGrupo(id: number): Promise<void> {
    if (!(await this.grupos.findOneBy({ id }))) throw new NotFoundException('El grupo no existe.');
    await this.grupos.update({ id }, { activo: false });
  }

  async desactivarOpcion(id: number): Promise<void> {
    if (!(await this.opciones.findOneBy({ id }))) throw new NotFoundException('La opción no existe.');
    await this.opciones.update({ id }, { activa: false });
  }
}
