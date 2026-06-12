// ============================================================
// Configuración de Supabase
//
// Estos dos valores son PÚBLICOS por diseño (Supabase los llama
// "anon key" precisamente porque van en el navegador). La
// seguridad real de tus datos está en:
//   1. Las políticas RLS de la base de datos (ver schema.sql)
//   2. El registro de nuevos usuarios deshabilitado
//   3. Tu contraseña, que nunca está en este código
//
// La "service role key" NUNCA debe ponerse aquí.
// ============================================================
const SUPABASE_URL = "";
const SUPABASE_ANON_KEY = "";
