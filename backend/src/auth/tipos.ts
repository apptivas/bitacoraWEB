import { Request } from 'express';

// Carga útil del token JWT emitido por AuthService.
export interface PayloadSesion {
  sub: string;
  rol: string;
}

// Petición HTTP con el usuario autenticado que deja JwtAuthGuard.
export interface PeticionAutenticada extends Request {
  usuario?: PayloadSesion;
}
