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
    // Clave del grupo de la misma categoría del que depende (debe ir antes en la lista).
    dependeDe?: string;
    // `padres`: valores de las opciones del grupo del que depende a las que aplica (si el grupo depende de otro).
    opciones: { valor: string; etiqueta: string; padres?: string[] }[];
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
      // La capacidad depende de las fases: los monofásicos y los trifásicos tienen capacidades distintas (algunas, como
      // 15 y 75 kVA, existen en ambos). Van ordenadas de menor a mayor para que cada lista salga en orden.
      {
        clave: 'capacidad',
        etiqueta: 'Capacidad',
        dependeDe: 'fases',
        opciones: [
          { valor: '5_kva', etiqueta: '5 kVA', padres: ['monofasico'] },
          { valor: '10_kva', etiqueta: '10 kVA', padres: ['monofasico'] },
          { valor: '15_kva', etiqueta: '15 kVA', padres: ['monofasico', 'trifasico'] },
          { valor: '25_kva', etiqueta: '25 kVA', padres: ['monofasico'] },
          { valor: '30_kva', etiqueta: '30 kVA', padres: ['trifasico'] },
          { valor: '37_5_kva', etiqueta: '37.5 kVA', padres: ['monofasico'] },
          { valor: '45_kva', etiqueta: '45 kVA', padres: ['trifasico'] },
          { valor: '50_kva', etiqueta: '50 kVA', padres: ['monofasico'] },
          { valor: '75_kva', etiqueta: '75 kVA', padres: ['monofasico', 'trifasico'] },
          { valor: '100_kva', etiqueta: '100 kVA', padres: ['monofasico'] },
          { valor: '112_5_kva', etiqueta: '112.5 kVA', padres: ['trifasico'] },
          { valor: '150_kva', etiqueta: '150 kVA', padres: ['trifasico'] },
          { valor: '225_kva', etiqueta: '225 kVA', padres: ['trifasico'] },
          { valor: '300_kva', etiqueta: '300 kVA', padres: ['trifasico'] },
          { valor: '500_kva', etiqueta: '500 kVA', padres: ['trifasico'] },
          { valor: '750_kva', etiqueta: '750 kVA', padres: ['trifasico'] },
          { valor: '1000_kva', etiqueta: '1000 kVA', padres: ['trifasico'] },
          { valor: '1500_kva', etiqueta: '1500 kVA', padres: ['trifasico'] },
          { valor: '2000_kva', etiqueta: '2000 kVA', padres: ['trifasico'] },
          { valor: '2500_kva', etiqueta: '2500 kVA', padres: ['trifasico'] },
        ],
      },
      // Tipos de instalación del transformador (banco, padmounted o convencional; en cabina, en poste o exterior).
      {
        clave: 'tipos',
        etiqueta: 'Tipos',
        opciones: [
          { valor: 'banco_de_2_transformadores_en_cabina', etiqueta: 'Banco de 2 Transformadores en Cabina' },
          { valor: 'banco_de_2_transformadores_en_poste', etiqueta: 'Banco de 2 Transformadores en Poste' },
          { valor: 'banco_de_3_transformadores_en_cabina', etiqueta: 'Banco de 3 Transformadores en Cabina' },
          { valor: 'banco_de_3_transformadores_en_poste', etiqueta: 'Banco de 3 Transformadores en Poste' },
          { valor: 'padmounted_monofasico_en_cabina', etiqueta: 'Padmounted Monofásico en Cabina' },
          { valor: 'padmounted_monofasico_exterior', etiqueta: 'Padmounted Monofásico Exterior' },
          { valor: 'padmounted_trifasico_en_cabina', etiqueta: 'Padmounted Trifásico en Cabina' },
          { valor: 'padmounted_trifasico_exterior', etiqueta: 'Padmounted Trifásico Exterior' },
          { valor: 'transformador_monofasico_en_cabina', etiqueta: 'Transformador Monofásico en Cabina' },
          { valor: 'transformador_monofasico_en_poste', etiqueta: 'Transformador Monofásico en Poste' },
          { valor: 'transformador_trifasico_en_cabina', etiqueta: 'Transformador Trifásico en Cabina' },
          { valor: 'transformador_trifasico_en_poste', etiqueta: 'Transformador Trifásico en Poste' },
        ],
      },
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
