// Catálogo con el que arranca el sistema la primera vez (tabla vacía).
// Después, el administrador lo cambia desde la pantalla de catálogo.
// Inicio de numeración: continúa donde terminó el registro del Excel (poste 143532, transformador 2061,
// pozo 550). Gabinetes no tiene registro: empieza en 1.

export interface CategoriaInicial {
  clave: string;
  etiqueta: string;
  prefijo: string;
  digitos: number;
  inicio: number;
  grupos: {
    clave: string;
    etiqueta: string;
    opciones: { valor: string; etiqueta: string }[];
  }[];
}

export const CATALOGO_INICIAL: CategoriaInicial[] = [
  {
    clave: 'poste',
    etiqueta: 'Postes',
    prefijo: '',
    digitos: 6,
    inicio: 143533,
    grupos: [
      {
        clave: 'altura',
        etiqueta: 'Altura',
        opciones: [
          { valor: '12m', etiqueta: '12 m' },
          { valor: '9m', etiqueta: '9 m' },
        ],
      },
      {
        clave: 'material',
        etiqueta: 'Material',
        opciones: [
          { valor: 'hormigon', etiqueta: 'Hormigón' },
          { valor: 'fibra_vidrio', etiqueta: 'Fibra de vidrio' },
          { valor: 'madera', etiqueta: 'Madera' },
          { valor: 'metalico', etiqueta: 'Metálico' },
        ],
      },
    ],
  },
  {
    clave: 'pozo',
    etiqueta: 'Pozos',
    prefijo: 'EEPG',
    digitos: 4,
    inicio: 551,
    grupos: [
      {
        clave: 'tapa',
        etiqueta: 'Tapa',
        opciones: [
          { valor: 'tapa_metal', etiqueta: 'Tapa de metal' },
          { valor: 'tapa_hormigon', etiqueta: 'Tapa de hormigón' },
        ],
      },
    ],
  },
  {
    clave: 'transformador',
    etiqueta: 'Transformadores',
    prefijo: 'EEPG',
    digitos: 4,
    inicio: 2062,
    grupos: [
      {
        clave: 'fases',
        etiqueta: 'Fases',
        opciones: [
          { valor: 'monofasico', etiqueta: 'Monofásico' },
          { valor: 'trifasico', etiqueta: 'Trifásico' },
        ],
      },
      // Sin valores todavía: no se muestra ni es obligatorio hasta que tenga opciones.
      { clave: 'capacidad', etiqueta: 'Capacidad', opciones: [] },
    ],
  },
  {
    clave: 'gabinete',
    etiqueta: 'Gabinetes',
    prefijo: 'EEPG',
    digitos: 4,
    inicio: 1,
    grupos: [],
  },
];
