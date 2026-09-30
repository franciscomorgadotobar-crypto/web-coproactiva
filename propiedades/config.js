/* Conexión de solo lectura a las propiedades publicadas.
 *
 * Es el mismo proyecto de Supabase de la app Gestión diaria. La clave es la
 * pública (Supabase → Project Settings → API Keys: "anon" o "publishable"),
 * la misma que ya usa la app en el navegador. Es pública por diseño: la base
 * solo entrega las propiedades publicadas y sus datos públicos.
 *
 * Vive fuera de /assets/ a propósito: /assets/ se guarda un año en caché, y
 * un cambio acá tiene que verse en la próxima visita. */
window.COPROACTIVA_PROPIEDADES = {
  url: 'https://vnjqzpbtcccpnxngoqfx.supabase.co',
  clave: 'sb_publishable_koTIX5k9mhR7Q8mBoDvzPA_-N-PT5ZN'
};
