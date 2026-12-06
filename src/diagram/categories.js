// Significado de cada color de relleno usado en Lost.drawio.
// Si cambias o añades colores en el diagrama, ajusta esta tabla.
export const CATEGORIES = {
  '#1ba1e2': { key: 'personaje', label: 'Personajes' },
  '#0050ef': { key: 'secundario', label: 'Personajes que no han aparecido' },
  '#0af0ff': { key: 'muerto', label: 'Fallecidos' },
  '#a20025': { key: 'misterio', label: 'Misterios y objetos' },
  '#008a00': { key: 'lugar', label: 'Lugares' },
  '#fa6800': { key: 'criatura', label: 'Criaturas' },
  '#e3c800': { key: 'numeros', label: 'Números' },
  '#6d8764': { key: 'isla', label: 'La isla' },
}

export const UNKNOWN_CATEGORY = { key: 'otro', label: 'Otros' }

// Categorías que representan personas: alimentan el selector de personaje de las anotaciones
export const CHARACTER_KEYS = new Set(['personaje', 'secundario', 'muerto'])

export function categoryFor(fillColor) {
  if (!fillColor) return UNKNOWN_CATEGORY
  return CATEGORIES[fillColor.toLowerCase()] ?? UNKNOWN_CATEGORY
}
