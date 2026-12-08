import { ServiceUnavailableException } from '@nestjs/common';
import { TurnstileService } from './turnstile.service.js';

describe('TurnstileService', () => {
  const secretoOriginal = process.env.TURNSTILE_SECRET_KEY;
  let servicio: TurnstileService;

  beforeEach(() => {
    servicio = new TurnstileService();
    process.env.TURNSTILE_SECRET_KEY = 'secreto-de-prueba';
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (secretoOriginal === undefined) delete process.env.TURNSTILE_SECRET_KEY;
    else process.env.TURNSTILE_SECRET_KEY = secretoOriginal;
  });

  it('acepta el token cuando Cloudflare responde success=true', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));

    await expect(servicio.verificar('token-valido', '10.0.0.1')).resolves.toBe(true);

    const [url, opciones] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('challenges.cloudflare.com');
    expect((opciones.body as URLSearchParams).get('secret')).toBe('secreto-de-prueba');
    expect((opciones.body as URLSearchParams).get('response')).toBe('token-valido');
    expect((opciones.body as URLSearchParams).get('remoteip')).toBe('10.0.0.1');
  });

  it('rechaza el token cuando Cloudflare responde success=false', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ success: false }), { status: 200 }));

    await expect(servicio.verificar('token-malo')).resolves.toBe(false);
  });

  it('falla cerrada si no hay clave secreta configurada', async () => {
    delete process.env.TURNSTILE_SECRET_KEY;

    await expect(servicio.verificar('cualquier-token')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('falla cerrada si no se puede contactar a Cloudflare', async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('sin red'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(servicio.verificar('token')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
