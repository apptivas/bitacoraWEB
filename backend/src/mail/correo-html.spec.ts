import { existsSync } from 'node:fs';
import { correoAnulacion } from './plantillas-anulacion.js';
import { correoCodigosAsignados } from './plantillas-codigos.js';
import { bienvenida, claveActualizada, codigoRecuperacion, codigoVerificacion, enlaceGbd, claveTemporalPorAdministrador } from './plantillas-correo.js';
import { CID_LOGO, RUTA_LOGO, contenidoDelLogo, esc, layoutCorreo } from './correo-html.js';

const datos = {
  reporteAdjunto: true,
  proyecto: 'Alimentador Sur',
  nombreSolicitante: 'María Loor',
  detalles: 'Obra nueva',
  fecha: new Date('2026-12-04T15:30:00Z'),
  grupos: [
    {
      categoria: 'poste',
      nombreCategoria: 'Postes',
      subcategoriaEtiqueta: '12 m · Madera',
      unidades: [
        { numero: 'SOL-0010', codigo: '143533' },
        { numero: 'SOL-0010', codigo: '143534' },
      ],
    },
    {
      categoria: 'pozo',
      nombreCategoria: 'Pozos',
      subcategoriaEtiqueta: 'Tapa de metal',
      unidades: [{ numero: 'SOL-0010', codigo: 'EEPG0551' }],
    },
  ],
};

describe('diseño de los correos', () => {
  it('el logotipo de ELECGALAPAGOS S.A. existe y es un PNG ligero', () => {
    expect(existsSync(RUTA_LOGO)).toBe(true);
    const logo = contenidoDelLogo()!;
    expect(logo.subarray(1, 4).toString()).toBe('PNG');
    expect(logo.length).toBeLessThan(100_000);
  });

  it('esc neutraliza el HTML que escribe un usuario', () => {
    expect(esc('<script>alert("x")</script> & \'y\'')).toBe('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;');
  });

  it('el diseño lleva el logotipo incrustado, el título y la firma del área', () => {
    const html = layoutCorreo({ titulo: 'Un título', subtitulo: 'Un subtítulo', contenido: '<p>Hola</p>' });
    expect(html).toContain(`src="cid:${CID_LOGO}"`);
    expect(html).toContain('alt="ELECGALAPAGOS S.A."');
    expect(html).toContain('Un título');
    expect(html).toContain('Un subtítulo');
    expect(html).toContain('Plataforma SIG');
    expect(html).toContain('lang="es"');
  });

  it('todas las plantillas traen versión HTML con el logotipo y conservan el texto plano', () => {
    const plantillas = [
      bienvenida('a@b.ec'),
      codigoRecuperacion('a@b.ec', '123456', 15),
      claveActualizada('a@b.ec'),
      codigoVerificacion('a@b.ec', '654321', 15),
      enlaceGbd('a@b.ec', 'https://ejemplo.test/gbd'),
      claveTemporalPorAdministrador('a@b.ec', 'Abc23456xy'),
      correoAnulacion({ numero: 'SOL-0010', codigos: ['143533'] }),
      correoCodigosAsignados(datos),
    ];
    for (const p of plantillas) {
      expect(p.html).toContain(`cid:${CID_LOGO}`);
      expect(p.mensaje.length).toBeGreaterThan(20);
    }
  });

  it('los códigos de verificación y recuperación salen destacados', () => {
    expect(codigoVerificacion('a@b.ec', '654321', 15).html).toContain('654321');
    expect(codigoRecuperacion('a@b.ec', '123456', 15).html).toContain('letter-spacing:0.3em');
  });

  it('el enlace de la GBD es un botón y se escapa', () => {
    const html = enlaceGbd('a@b.ec', 'https://ejemplo.test/gbd?a=1&b="2"').html!;
    expect(html).toContain('href="https://ejemplo.test/gbd?a=1&amp;b=&quot;2&quot;"');
  });
});

describe('correo de códigos asignados con diseño', () => {
  const html = correoCodigosAsignados(datos).html!;

  it('organiza los datos de la solicitud en una tabla', () => {
    expect(html).toContain('Datos de la solicitud');
    for (const [etiqueta, valor] of [
      ['Número de solicitud', 'SOL-0010'],
      ['Proyecto', 'Alimentador Sur'],
      ['Solicitante', 'María Loor'],
      ['Motivo', 'Obra nueva'],
      ['Total de elementos', '3'],
    ]) {
      expect(html).toMatch(new RegExp(`${etiqueta}</td><td[^>]*>${valor}</td>`));
    }
    // La fecha va en la hora de Galápagos.
    expect(html).toMatch(/Fecha<\/td><td[^>]*>4 de diciembre de 2026/);
  });

  it('cada tipo de elemento tiene su tabla de datos y su tabla de códigos', () => {
    expect(html.match(/Datos del elemento/g)).toHaveLength(2);
    expect(html).toContain('Elemento 1 de 2');
    expect(html).toContain('Elemento 2 de 2');
    expect(html).toMatch(/Características<\/td><td[^>]*>12 m · Madera/);
    expect(html).toMatch(/Cantidad<\/td><td[^>]*>2</);
    expect(html).toContain('Código asignado');
    for (const codigo of ['143533', '143534', 'EEPG0551']) expect(html).toContain(`>${codigo}</span>`);
  });

  it('incluye el aviso del reporte PDF y las especificaciones de marcado, y las omite si no aplican', () => {
    expect(html).toContain('Adjuntamos el reporte de tu solicitud en formato PDF.');
    expect(html).toContain('Recuerda que');
    expect(html).toContain('Placa metálica de aluminio de 41 x 6 cm');
    const sinReporte = correoCodigosAsignados({ ...datos, reporteAdjunto: false }).html!;
    expect(sinReporte).not.toContain('Adjuntamos el reporte');
  });

  it('con un solo tipo no numera los elementos', () => {
    const uno = correoCodigosAsignados({ ...datos, grupos: [datos.grupos[0]] }).html!;
    expect(uno).not.toContain('Elemento 1 de');
    expect(uno).toContain('Datos del elemento');
  });

  it('escapa lo que escribe el solicitante', () => {
    const malo = correoCodigosAsignados({ ...datos, proyecto: '<img src=x onerror=alert(1)>', detalles: '<b>hola</b> & chao' }).html!;
    expect(malo).not.toContain('<img src=x');
    expect(malo).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(malo).toContain('&lt;b&gt;hola&lt;/b&gt; &amp; chao');
  });

  it('el texto plano sigue igual de completo', () => {
    const plano = correoCodigosAsignados(datos).mensaje;
    expect(plano).toContain('Número de solicitud: SOL-0010');
    expect(plano).toContain('143533');
  });
});
