import { bienvenida, claveActualizada, codigoRecuperacion, codigoVerificacion, enlaceGbd } from './plantillas-correo.js';

describe('plantillas de correo', () => {
  it('el correo de bienvenida saluda al usuario y no incluye contraseñas', () => {
    const plantilla = bienvenida('nuevo@gmail.com');

    expect(plantilla.asunto).toContain('Bienvenido');
    expect(plantilla.mensaje).toContain('Hola, nuevo@gmail.com');
    expect(plantilla.mensaje.toLowerCase()).not.toContain('clave');
    expect(plantilla.mensaje.toLowerCase()).not.toContain('contraseña:');
  });

  it('el correo de recuperación lleva el código, su vigencia y avisa que se ignore si no se pidió', () => {
    const plantilla = codigoRecuperacion('tecnico@elecgalapagos.com.ec', '042517', 15);

    expect(plantilla.asunto).toContain('recuperar tu contraseña');
    expect(plantilla.mensaje).toContain('Hola, tecnico@elecgalapagos.com.ec');
    expect(plantilla.mensaje).toContain('Tu código es: 042517');
    expect(plantilla.mensaje).toContain('vence en 15 minutos');
    expect(plantilla.mensaje).toContain('ignora este mensaje');
  });

  it('el correo de verificación lleva el código, su vigencia y avisa que se ignore si no se está creando una cuenta', () => {
    const plantilla = codigoVerificacion('tecnico@elecgalapagos.com.ec', '042517', 15);

    expect(plantilla.asunto).toContain('Verifica tu correo');
    expect(plantilla.mensaje).toContain('Hola, tecnico@elecgalapagos.com.ec');
    expect(plantilla.mensaje).toContain('Tu código de verificación es: 042517');
    expect(plantilla.mensaje).toContain('vence en 15 minutos');
    expect(plantilla.mensaje).toContain('ignora este mensaje');
    expect(plantilla.mensaje.toLowerCase()).not.toContain('contraseña:');
  });

  it('el aviso de cambio de contraseña no incluye contraseñas y remite a Contacto', () => {
    const plantilla = claveActualizada('tecnico@elecgalapagos.com.ec');

    expect(plantilla.asunto).toContain('contraseña fue actualizada');
    expect(plantilla.mensaje).toContain('Hola, tecnico@elecgalapagos.com.ec');
    expect(plantilla.mensaje).toContain('Contacto');
    expect(plantilla.mensaje).not.toMatch(/\d{6}/);
  });

  it('el correo de la GBD lleva el enlace completo y saluda al usuario', () => {
    const enlace = 'https://drive.google.com/file/d/1bITCmcDpRCCwZNiUgyAbBSvVNp08zWoH/view?usp=sharing';
    const plantilla = enlaceGbd('tecnico@elecgalapagos.com.ec', enlace);

    expect(plantilla.asunto).toBe('Enlace para descargar la GBD - Bitácora de elementos');
    expect(plantilla.mensaje).toContain('Hola, tecnico@elecgalapagos.com.ec');
    expect(plantilla.mensaje).toContain(enlace);
    expect(plantilla.mensaje).toContain('ignorar este mensaje');
  });
});
