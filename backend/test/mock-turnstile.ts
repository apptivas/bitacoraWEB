// Sustituto de TurnstileService para las pruebas. Solo acepta el token de prueba,
// así se puede probar tanto el camino feliz como un token rechazado.
export const TOKEN_TURNSTILE_PRUEBA = 'token-turnstile-de-prueba';

export const mockTurnstileService = {
  verificar: async (token: string) => token === TOKEN_TURNSTILE_PRUEBA,
};
