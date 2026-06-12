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
const SUPABASE_URL = "https://wuxuxbxegynyoxyoulcz.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind1eHV4YnhlZ3lueW94eW91bGN6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEyODQ5MzgsImV4cCI6MjA5Njg2MDkzOH0.upURSTJ49pOSVzWl392gCh8qUb-sSmDQgW4-q_Os0Gk";
