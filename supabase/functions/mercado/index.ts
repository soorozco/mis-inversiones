// ============================================================
// Edge Function "mercado" — intermediario seguro hacia Banxico
//
// El token de Banxico vive como secreto en Supabase (BANXICO_TOKEN),
// nunca en el código público ni en el navegador. Solo usuarios
// autenticados pueden consultar esta función.
// ============================================================
import { createClient } from "npm:@supabase/supabase-js@2";

const SERIES = "SF43936,SF43939,SF43942,SF43945,SP30578";
const PLAZOS: Record<string, string> = {
  SF43936: "28",
  SF43939: "91",
  SF43942: "182",
  SF43945: "364",
};

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  // Verificar que quien llama es un usuario con sesión iniciada
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } },
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json({ error: "No autorizado" }, 401);

  const r = await fetch(
    `https://www.banxico.org.mx/SieAPIRest/service/v1/series/${SERIES}/datos/oportuno`,
    { headers: { "Bmx-Token": Deno.env.get("BANXICO_TOKEN")! } },
  );
  if (!r.ok) return json({ error: "Banxico no disponible" }, 502);

  const datos = await r.json();
  const out: {
    cetes: Record<string, number>;
    inflacion: number | null;
    fecha_cetes: string | null;
    fecha_inflacion: string | null;
  } = { cetes: {}, inflacion: null, fecha_cetes: null, fecha_inflacion: null };

  for (const serie of datos.bmx?.series ?? []) {
    const d = serie.datos?.[0];
    if (!d || d.dato === "N/E") continue;
    if (PLAZOS[serie.idSerie]) {
      out.cetes[PLAZOS[serie.idSerie]] = parseFloat(d.dato);
      out.fecha_cetes = d.fecha;
    } else if (serie.idSerie === "SP30578") {
      out.inflacion = parseFloat(d.dato);
      out.fecha_inflacion = d.fecha;
    }
  }
  return json(out);
});
