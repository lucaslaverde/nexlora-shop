// Servidor de la tienda real (Supabase). La URL y la clave "publishable" son públicas por diseño:
// la seguridad la ponen las reglas de supabase/schema.sql. Nunca pongas aquí la clave secreta.
// Ejemplo: window.NX_SERVER = { url: 'https://abcdxyz.supabase.co', key: 'sb_publishable_...' };
window.NX_SERVER = { url: 'https://codgbsqzflloausfngkc.supabase.co', key: 'sb_publishable_i5Iwlxgmuw15f91BBHw5FA_iXmY4Awh' };
// Tienda que abre la dirección principal (sin ?tienda=). El panel del dueño se abre con ?panel
// y la demo con ?demo.
window.NX_DEFAULT_STORE = 'nexlora-3d';
// Registro de cuentas nuevas: cerrado en la tienda publicada (solo el dueño entra). Para crear
// otra cuenta, cámbialo a true, publica y vuelve a cerrarlo.
window.NX_SIGNUPS = false;
