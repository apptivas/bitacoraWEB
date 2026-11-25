import { bienvenida } from './plantillas-correo';

describe('plantillas de correo', () => {
  it('el correo de bienvenida saluda al usuario y no incluye contraseñas', () => {
    const plantilla = bienvenida('nuevo@gmail.com');

    expect(plantilla.asunto).toContain('Bienvenido');
    expect(plantilla.mensaje).toContain('Hola, nuevo@gmail.com');
    expect(plantilla.mensaje.toLowerCase()).not.toContain('clave');
    expect(plantilla.mensaje.toLowerCase()).not.toContain('contraseña:');
  });
});
