import { claveNuevaValida, generarHash, MENSAJE_CLAVE_INVALIDA, verificarClave } from './clave.js';

describe('clave (hash de contraseñas)', () => {
  it('verifica la contraseña original y rechaza una incorrecta', async () => {
    const hash = await generarHash('secreto-123');

    expect(await verificarClave('secreto-123', hash)).toBe(true);
    expect(await verificarClave('otra-clave', hash)).toBe(false);
  });

  it('no guarda la contraseña en texto plano y usa sal distinta cada vez', async () => {
    const primero = await generarHash('secreto-123');
    const segundo = await generarHash('secreto-123');

    expect(primero).not.toContain('secreto-123');
    expect(primero).not.toBe(segundo);
  });

  it('rechaza un hash con formato desconocido', async () => {
    expect(await verificarClave('secreto-123', 'texto-invalido')).toBe(false);
  });
});

describe('reglas de una contraseña nueva', () => {
  it('acepta de 8 a 16 letras y números, con mayúsculas, minúsculas y dígitos', () => {
    expect(claveNuevaValida('abcdefgh')).toBe(true);
    expect(claveNuevaValida('ABCDEFGH')).toBe(true);
    expect(claveNuevaValida('12345678')).toBe(true);
    expect(claveNuevaValida('ClaveSegura1')).toBe(true);
    expect(claveNuevaValida('Abcdefgh12345678')).toBe(true);
  });

  it('rechaza menos de 8 y más de 16 caracteres', () => {
    expect(claveNuevaValida('Abc1234')).toBe(false);
    expect(claveNuevaValida('')).toBe(false);
    expect(claveNuevaValida('Abcdefgh123456789')).toBe(false);
  });

  it('rechaza espacios, símbolos y letras con tilde o ñ', () => {
    expect(claveNuevaValida('Clave Segura1')).toBe(false);
    expect(claveNuevaValida('clave-segura-1')).toBe(false);
    expect(claveNuevaValida('Clave_Segura1')).toBe(false);
    expect(claveNuevaValida('Contraseña1')).toBe(false);
    expect(claveNuevaValida('Clave1234!')).toBe(false);
    // Un salto de línea final no pasa por alto la regla.
    expect(claveNuevaValida('ClaveSegura1\n')).toBe(false);
  });

  it('el mensaje dice la regla completa', () => {
    expect(MENSAJE_CLAVE_INVALIDA).toBe('La contraseña debe tener de 8 a 16 caracteres, solo letras y números.');
  });
});
