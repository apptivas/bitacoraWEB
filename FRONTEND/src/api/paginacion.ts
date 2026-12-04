// Cantidad de elementos que se muestran por página.
export const POR_PAGINA = 10

// Números de página que se dibujan: la primera, la última y las vecinas de la actual; el resto, como "…".
export function paginasVisibles(actual: number, total: number): (number | '…')[] {
  const numeros = new Set([1, total, actual - 1, actual, actual + 1])
  const ordenados = [...numeros].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b)
  const resultado: (number | '…')[] = []
  ordenados.forEach((n, i) => {
    if (i > 0 && n - ordenados[i - 1] > 1) resultado.push('…')
    resultado.push(n)
  })
  return resultado
}
