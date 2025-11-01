// MIGRADO AL BACKEND SEGURO
// Este archivo ahora redirige todas las funciones al nuevo backend API
// para mayor seguridad y consistencia con la aplicación móvil

// Re-export todas las funciones del backend API
export * from './backendAPI';

// Mensaje de deprecación para desarrolladores
console.warn('Advertencia: Las funciones de supabase.ts han sido migradas a backendAPI.ts para mayor seguridad');