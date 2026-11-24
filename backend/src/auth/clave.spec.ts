import { generarHash, verificarClave } from './clave';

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
