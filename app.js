/* ============================================================
   Mis Inversiones · Lógica de la aplicación
   Frontend estático (GitHub Pages) + Supabase (auth y datos)
   ============================================================ */

const TIPOS = {
  cetes:  { nombre: "CETES / deuda gub.", chip: "chip-cetes",  clase: "cetes"  },
  accion: { nombre: "Acción",             chip: "chip-accion", clase: "etf"    },
  etf:    { nombre: "ETF",                chip: "chip-etf",    clase: "etf"    },
  cripto: { nombre: "Cripto",             chip: "chip-cripto", clase: "cripto" },
  fondo:  { nombre: "Fondo",              chip: "chip-fondo",  clase: "fondo"  },
  pagare: { nombre: "Pagaré",             chip: "chip-pagare", clase: "fondo"  },
};

const CLASES = {
  cetes:  "CETES / deuda",
  fondo:  "Fondos / pagarés",
  etf:    "Acciones / ETFs",
  cripto: "Cripto",
};

// Distribución sugerida según tolerancia al riesgo y horizonte
const ASIGNACIONES = {
  corto: {
    baja:  { cetes: 80, fondo: 15, etf: 5,  cripto: 0  },
    media: { cetes: 65, fondo: 15, etf: 17, cripto: 3  },
    alta:  { cetes: 50, fondo: 10, etf: 30, cripto: 10 },
  },
  medio: {
    baja:  { cetes: 65, fondo: 20, etf: 12, cripto: 3  },
    media: { cetes: 35, fondo: 15, etf: 40, cripto: 10 },
    alta:  { cetes: 20, fondo: 10, etf: 50, cripto: 20 },
  },
  largo: {
    baja:  { cetes: 50, fondo: 20, etf: 27, cripto: 3  },
    media: { cetes: 25, fondo: 10, etf: 53, cripto: 12 },
    alta:  { cetes: 10, fondo: 5,  etf: 60, cripto: 25 },
  },
};

const SUGERENCIAS = {
  cetes:  { instrumento: "CETES a 28 o 91 días", detalle: "Cetesdirecto (cetesdirecto.com). Sin comisiones, desde $100 MXN." },
  fondo:  { instrumento: "Pagaré bancario o fondo de deuda", detalle: "En tu banco o casa de bolsa. Compara la tasa (GAT) contra CETES antes de contratar." },
  etf:    { instrumento: "ETF diversificado (ej. VOO, VT o NAFTRAC)", detalle: "GBM+ o Kuspit. Un solo ETF amplio es suficiente para empezar." },
  cripto: { instrumento: "Bitcoin (y algo de Ethereum)", detalle: "Bitso. Es la parte más volátil: solo dinero que puedas dejar años." },
};

// Mapeo ticker → id de CoinGecko para precios automáticos de cripto
const CG_IDS = {
  BTC: "bitcoin", ETH: "ethereum", SOL: "solana", XRP: "ripple",
  ADA: "cardano", DOGE: "dogecoin", DOT: "polkadot", LTC: "litecoin",
  LINK: "chainlink", AVAX: "avalanche-2", MATIC: "matic-network",
  BNB: "binancecoin", USDT: "tether", USDC: "usd-coin",
};

const state = {
  db: null,
  sesion: null,
  posiciones: [],
  movimientos: [],
  ordenes: [],
  ajustes: null,
  fx: null,        // tipo de cambio USD→MXN
  fxFecha: null,
  grafica: null,
  mercado: null,     // tasas CETES e inflación (vía Edge Function → Banxico)
  tendencias: null,  // precios y tendencia 7/30 días de BTC/ETH (CoinGecko)
};

const $ = (id) => document.getElementById(id);
const fmtMXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
const fmt = (n) => fmtMXN.format(n || 0);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.remove("oculto");
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.add("oculto"), 3200);
}

/* ====== ARRANQUE ====== */
document.addEventListener("DOMContentLoaded", () => {
  $("form-login").addEventListener("submit", entrar);
  $("btn-logout").addEventListener("click", salir);
  $("modal-cerrar").addEventListener("click", cerrarModal);
  $("modal").addEventListener("click", (e) => { if (e.target.id === "modal") cerrarModal(); });
  $("btn-nueva-posicion").addEventListener("click", () => abrirFormPosicion());
  $("btn-nuevo-movimiento").addEventListener("click", abrirFormMovimiento);
  $("btn-precios").addEventListener("click", actualizarPrecios);
  $("form-asistente").addEventListener("submit", generarPropuesta);

  document.querySelectorAll(".nav-btn").forEach((b) =>
    b.addEventListener("click", () => mostrarVista(b.dataset.vista)));

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    $("aviso-config").classList.remove("oculto");
    $("btn-login").disabled = true;
    return;
  }
  state.db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  state.db.auth.onAuthStateChange((_evento, sesion) => {
    state.sesion = sesion;
    if (sesion) {
      $("pantalla-login").classList.add("oculto");
      $("app").classList.remove("oculto");
      $("ajustes-email").textContent = sesion.user.email;
      cargarTodo();
    } else {
      $("app").classList.add("oculto");
      $("pantalla-login").classList.remove("oculto");
    }
  });
});

async function entrar(e) {
  e.preventDefault();
  const btn = $("btn-login");
  const errorEl = $("login-error");
  errorEl.classList.add("oculto");
  btn.disabled = true;
  btn.textContent = "Entrando…";
  const { error } = await state.db.auth.signInWithPassword({
    email: $("login-email").value.trim(),
    password: $("login-password").value,
  });
  btn.disabled = false;
  btn.textContent = "Entrar";
  if (error) {
    errorEl.textContent = "Correo o contraseña incorrectos.";
    errorEl.classList.remove("oculto");
  }
}

async function salir() {
  await state.db.auth.signOut();
}

/* ====== CARGA DE DATOS ====== */
async function cargarTodo() {
  const [pos, mov, ord, aj] = await Promise.all([
    state.db.from("posiciones").select("*").order("fecha_compra", { ascending: false }),
    state.db.from("movimientos").select("*").order("fecha", { ascending: false }),
    state.db.from("ordenes").select("*").order("creado", { ascending: false }),
    state.db.from("ajustes").select("*").maybeSingle(),
  ]);
  state.posiciones = pos.data || [];
  state.movimientos = mov.data || [];
  state.ordenes = ord.data || [];
  state.ajustes = aj.data || null;
  await cargarFX();
  renderTodo();
  cargarMercado(); // en segundo plano; refresca el panel del Asistente al llegar
}

/* ====== DATOS DE MERCADO (Banxico vía Edge Function + CoinGecko) ====== */
async function cargarMercado() {
  try {
    const { data, error } = await state.db.functions.invoke("mercado");
    if (!error && data && !data.error) state.mercado = data;
  } catch { /* la función puede no estar desplegada aún */ }
  try {
    const r = await fetch("https://api.coingecko.com/api/v3/coins/markets?vs_currency=mxn&ids=bitcoin,ethereum&price_change_percentage=7d,30d");
    if (r.ok) state.tendencias = await r.json();
  } catch { /* sin tendencias no pasa nada */ }
  renderMercado();
}

const pct = (n) => `<span class="${n >= 0 ? "positivo" : "negativo"}">${n >= 0 ? "+" : ""}${n.toFixed(1)}%</span>`;

function renderMercado() {
  const cont = $("mercado-hoy");
  if (!cont) return;
  if (!state.mercado && !state.tendencias) {
    cont.innerHTML = `<p class="nota">No se pudieron cargar los datos del mercado. La propuesta usará solo las reglas de perfil.</p>`;
    return;
  }
  let html = "";
  if (state.mercado) {
    const m = state.mercado;
    html += `<div class="tabla-scroll"><table>
      <tr><th>CETES (subasta ${m.fecha_cetes || "—"})</th><th class="num">Tasa anual</th><th class="num">Real (− inflación)</th></tr>`;
    for (const plazo of ["28", "91", "182", "364"]) {
      if (m.cetes[plazo] == null) continue;
      const real = m.inflacion != null ? m.cetes[plazo] - m.inflacion : null;
      html += `<tr><td>${plazo} días</td><td class="num"><strong>${m.cetes[plazo].toFixed(2)}%</strong></td>
        <td class="num">${real != null ? pct(real) : "—"}</td></tr>`;
    }
    html += `</table></div>
      <p class="nota">Inflación anual: <strong>${m.inflacion != null ? m.inflacion.toFixed(2) + "%" : "—"}</strong> (${m.fecha_inflacion || "—"}).
      Una tasa "real" positiva significa que tu dinero gana poder de compra.</p>`;
  } else {
    html += `<p class="nota">Tasas de CETES no disponibles por el momento.</p>`;
  }
  if (state.tendencias) {
    html += `<div class="tabla-scroll"><table>
      <tr><th>Cripto</th><th class="num">Precio (MXN)</th><th class="num">7 días</th><th class="num">30 días</th></tr>`;
    for (const c of state.tendencias) {
      html += `<tr><td>${esc(c.name)}</td><td class="num">${fmt(c.current_price)}</td>
        <td class="num">${pct(c.price_change_percentage_7d_in_currency ?? 0)}</td>
        <td class="num">${pct(c.price_change_percentage_30d_in_currency ?? 0)}</td></tr>`;
    }
    html += `</table></div>`;
  }
  cont.innerHTML = html;
}

async function cargarFX() {
  try {
    const r = await fetch("https://api.frankfurter.dev/v1/latest?base=USD&symbols=MXN");
    const j = await r.json();
    state.fx = j.rates.MXN;
    state.fxFecha = j.date;
  } catch {
    try {
      const r = await fetch("https://open.er-api.com/v6/latest/USD");
      const j = await r.json();
      state.fx = j.rates.MXN;
      state.fxFecha = new Date().toISOString().slice(0, 10);
    } catch {
      state.fx = null;
    }
  }
}

function renderTodo() {
  renderDashboard();
  renderPortafolio();
  renderOrdenes();
  renderMovimientos();
  renderAjustes();
}

/* ====== NAVEGACIÓN ====== */
function mostrarVista(vista) {
  document.querySelectorAll(".vista").forEach((v) => v.classList.add("oculto"));
  $(`vista-${vista}`).classList.remove("oculto");
  document.querySelectorAll(".nav-btn").forEach((b) =>
    b.classList.toggle("activo", b.dataset.vista === vista));
}

/* ====== VALUACIÓN ====== */
function valorPosicion(p) {
  if (p.estado === "cerrada") return 0;
  // Instrumentos de tasa: interés simple, convención mexicana de 360 días
  if (p.tasa_anual != null && ["cetes", "pagare", "fondo"].includes(p.tipo)) {
    const dias = Math.max(0, (Date.now() - new Date(p.fecha_compra + "T00:00:00")) / 86400000);
    return Number(p.monto_invertido) * (1 + (Number(p.tasa_anual) / 100) * (dias / 360));
  }
  // Instrumentos de precio: unidades × precio actual (con tipo de cambio si es USD)
  if (p.unidades && p.precio_actual) {
    let v = Number(p.unidades) * Number(p.precio_actual);
    if (p.moneda === "USD" && p.tipo !== "cripto" && state.fx) v *= state.fx;
    return v;
  }
  return Number(p.monto_invertido);
}

function activas() {
  return state.posiciones.filter((p) => p.estado === "activa");
}

/* ====== DASHBOARD ====== */
function renderDashboard() {
  const pos = activas();
  const invertido = pos.reduce((s, p) => s + Number(p.monto_invertido), 0);
  const valor = pos.reduce((s, p) => s + valorPosicion(p), 0);
  const pyl = valor - invertido;
  const rend = invertido > 0 ? (pyl / invertido) * 100 : 0;

  $("kpi-valor").textContent = fmt(valor);
  $("kpi-invertido").textContent = fmt(invertido);
  const pylEl = $("kpi-pyl");
  pylEl.textContent = `${pyl >= 0 ? "+" : ""}${fmt(pyl)}`;
  pylEl.className = "kpi-valor " + (pyl >= 0 ? "positivo" : "negativo");
  const rendEl = $("kpi-rend");
  rendEl.textContent = `${rend >= 0 ? "+" : ""}${rend.toFixed(2)}%`;
  rendEl.className = "kpi-valor " + (rend >= 0 ? "positivo" : "negativo");

  // Distribución por clase
  const porClase = { cetes: 0, fondo: 0, etf: 0, cripto: 0 };
  pos.forEach((p) => { porClase[TIPOS[p.tipo].clase] += valorPosicion(p); });

  dibujarDona(porClase, valor);
  renderObjetivo(porClase, valor);
  renderResumen(pos);
}

function dibujarDona(porClase, total) {
  const ctx = $("grafica-dona");
  if (state.grafica) state.grafica.destroy();
  const etiquetas = [], datos = [], colores = [];
  const paleta = { cetes: "#4ade80", fondo: "#fbbf24", etf: "#38bdf8", cripto: "#c084fc" };
  for (const [clase, v] of Object.entries(porClase)) {
    if (v > 0) {
      etiquetas.push(`${CLASES[clase]} (${((v / total) * 100).toFixed(0)}%)`);
      datos.push(v);
      colores.push(paleta[clase]);
    }
  }
  if (!datos.length) {
    etiquetas.push("Sin posiciones");
    datos.push(1);
    colores.push("#334155");
  }
  state.grafica = new Chart(ctx, {
    type: "doughnut",
    data: { labels: etiquetas, datasets: [{ data: datos, backgroundColor: colores, borderWidth: 0 }] },
    options: {
      plugins: { legend: { position: "bottom", labels: { color: "#e2e8f0", padding: 14 } } },
      cutout: "62%",
    },
  });
}

function renderObjetivo(porClase, total) {
  const obj = state.ajustes?.objetivo;
  if (!obj) {
    $("tabla-objetivo").innerHTML =
      `<p class="nota">Aún no tienes una distribución objetivo. Usa el <strong>Asistente</strong> para generarla.</p>`;
    $("nota-perfil").textContent = "";
    return;
  }
  let html = `<div class="tabla-scroll"><table><tr><th>Clase</th><th class="num">Objetivo</th><th class="num">Actual</th><th class="num">Diferencia</th></tr>`;
  for (const clase of Object.keys(CLASES)) {
    const objetivo = obj[clase] || 0;
    const actual = total > 0 ? ((porClase[clase] || 0) / total) * 100 : 0;
    const dif = actual - objetivo;
    html += `<tr><td>${CLASES[clase]}</td><td class="num">${objetivo}%</td><td class="num">${actual.toFixed(1)}%</td>
      <td class="num ${Math.abs(dif) > 5 ? "negativo" : "positivo"}">${dif >= 0 ? "+" : ""}${dif.toFixed(1)}%</td></tr>`;
  }
  html += `</table></div>`;
  $("tabla-objetivo").innerHTML = html;
  const perfiles = { baja: "conservador", media: "moderado", alta: "agresivo" };
  $("nota-perfil").textContent = state.ajustes?.perfil_riesgo
    ? `Perfil: ${perfiles[state.ajustes.perfil_riesgo]}. Si una clase se desvía más de 5%, considera rebalancear.`
    : "";
}

function renderResumen(pos) {
  if (!pos.length) {
    $("tabla-resumen").innerHTML = `<div class="vacio">Sin posiciones activas. Empieza en <strong>Asistente</strong> o agrega una en <strong>Portafolio</strong>.</div>`;
    return;
  }
  let html = `<div class="tabla-scroll"><table><tr><th>Posición</th><th>Tipo</th><th class="num">Invertido</th><th class="num">Valor actual</th><th class="num">G/P</th></tr>`;
  for (const p of pos) {
    const v = valorPosicion(p);
    const pyl = v - Number(p.monto_invertido);
    html += `<tr><td>${esc(p.nombre)}</td><td><span class="chip ${TIPOS[p.tipo].chip}">${TIPOS[p.tipo].nombre}</span></td>
      <td class="num">${fmt(p.monto_invertido)}</td><td class="num">${fmt(v)}</td>
      <td class="num ${pyl >= 0 ? "positivo" : "negativo"}">${pyl >= 0 ? "+" : ""}${fmt(pyl)}</td></tr>`;
  }
  html += `</table></div>`;
  $("tabla-resumen").innerHTML = html;
}

/* ====== PORTAFOLIO ====== */
function renderPortafolio() {
  $("nota-fx").textContent = state.fx
    ? `Tipo de cambio: $${state.fx.toFixed(2)} MXN por USD (${state.fxFecha}). Los precios de cripto se actualizan con el botón; los de acciones/ETFs se capturan manualmente.`
    : "No se pudo obtener el tipo de cambio USD/MXN; las posiciones en USD se muestran sin convertir.";

  const cont = $("lista-posiciones");
  if (!state.posiciones.length) {
    cont.innerHTML = `<div class="vacio">Aún no hay posiciones registradas.</div>`;
    return;
  }
  cont.innerHTML = state.posiciones.map((p) => {
    const v = valorPosicion(p);
    const pyl = v - Number(p.monto_invertido);
    const detalles = [];
    if (p.ticker) detalles.push(esc(p.ticker));
    if (p.plataforma) detalles.push(esc(p.plataforma));
    if (p.tasa_anual != null) detalles.push(`${p.tasa_anual}% anual`);
    if (p.unidades) detalles.push(`${p.unidades} unidades`);
    if (p.precio_actual) detalles.push(`precio: ${p.moneda === "USD" && p.tipo !== "cripto" ? "USD " : ""}${Number(p.precio_actual).toLocaleString("es-MX")}`);
    detalles.push(`desde ${p.fecha_compra}`);
    const cerrada = p.estado === "cerrada";
    return `<div class="pos-card" style="${cerrada ? "opacity:.55" : ""}">
      <div class="pos-info">
        <span class="chip ${TIPOS[p.tipo].chip}">${TIPOS[p.tipo].nombre}</span>
        <span class="pos-nombre">${esc(p.nombre)}</span>${cerrada ? " · cerrada" : ""}
        <div class="pos-detalle">${detalles.join(" · ")}</div>
      </div>
      <div class="pos-cifras">
        <div class="pos-valor">${cerrada ? fmt(p.monto_invertido) : fmt(v)}</div>
        ${cerrada ? "" : `<div class="pos-pyl ${pyl >= 0 ? "positivo" : "negativo"}">${pyl >= 0 ? "+" : ""}${fmt(pyl)}</div>`}
      </div>
      <div class="pos-botones">
        <button class="btn btn-mini" onclick="abrirFormPosicion('${p.id}')">Editar</button>
        ${cerrada ? "" : `<button class="btn btn-mini" onclick="cerrarPosicion('${p.id}')">Cerrar</button>`}
        <button class="btn btn-mini btn-peligro" onclick="borrarPosicion('${p.id}')">🗑</button>
      </div>
    </div>`;
  }).join("");
}

function abrirFormPosicion(id, prefill) {
  const p = id ? state.posiciones.find((x) => x.id === id) : (prefill || {});
  $("modal-titulo").textContent = id ? "Editar posición" : "Nueva posición";
  $("modal-cuerpo").innerHTML = `
    <form id="form-posicion">
      <label>Tipo
        <select id="f-tipo" ${id ? "disabled" : ""}>
          ${Object.entries(TIPOS).map(([k, t]) =>
            `<option value="${k}" ${p.tipo === k ? "selected" : ""}>${t.nombre}</option>`).join("")}
        </select>
      </label>
      <label>Nombre <input id="f-nombre" required value="${esc(p.nombre || "")}" placeholder="Ej. CETES 28 días, Bitcoin, VOO"></label>
      <div class="fila-form">
        <label>Plataforma / broker <input id="f-plataforma" value="${esc(p.plataforma || "")}" placeholder="Cetesdirecto, GBM+, Bitso…"></label>
        <label>Fecha de compra <input type="date" id="f-fecha" required value="${p.fecha_compra || new Date().toISOString().slice(0, 10)}"></label>
      </div>
      <label>Monto invertido (MXN) <input type="number" id="f-monto" min="0" step="0.01" required value="${p.monto_invertido ?? ""}"></label>
      <div id="campos-tasa">
        <div class="fila-form">
          <label>Tasa anual (%) <input type="number" id="f-tasa" step="0.01" value="${p.tasa_anual ?? ""}" placeholder="Ej. 9.50"></label>
          <label>Plazo (días) <input type="number" id="f-plazo" value="${p.plazo_dias ?? ""}" placeholder="28, 91, 182…"></label>
        </div>
      </div>
      <div id="campos-precio">
        <div class="fila-form">
          <label>Ticker <input id="f-ticker" value="${esc(p.ticker || "")}" placeholder="BTC, VOO, NAFTRAC…"></label>
          <label id="label-moneda">Moneda del precio
            <select id="f-moneda">
              <option value="MXN" ${p.moneda !== "USD" ? "selected" : ""}>MXN</option>
              <option value="USD" ${p.moneda === "USD" ? "selected" : ""}>USD</option>
            </select>
          </label>
        </div>
        <div class="fila-form">
          <label>Unidades <input type="number" id="f-unidades" step="any" value="${p.unidades ?? ""}" placeholder="Ej. 0.0015"></label>
          <label>Precio actual <input type="number" id="f-precio" step="any" value="${p.precio_actual ?? ""}" placeholder="Por unidad"></label>
        </div>
      </div>
      <label>Notas <input id="f-notas" value="${esc(p.notas || "")}"></label>
      <button type="submit" class="btn btn-primario">${id ? "Guardar cambios" : "Agregar posición"}</button>
    </form>`;

  const ajustarCampos = () => {
    const tipo = $("f-tipo").value;
    const esTasa = ["cetes", "pagare", "fondo"].includes(tipo);
    $("campos-tasa").style.display = esTasa ? "" : "none";
    $("campos-precio").style.display = esTasa ? "none" : "";
    // El precio de cripto siempre se maneja en MXN (CoinGecko lo entrega así)
    $("label-moneda").style.display = tipo === "cripto" ? "none" : "";
  };
  $("f-tipo").addEventListener("change", ajustarCampos);
  ajustarCampos();

  $("form-posicion").addEventListener("submit", async (e) => {
    e.preventDefault();
    const tipo = $("f-tipo").value;
    const esTasa = ["cetes", "pagare", "fondo"].includes(tipo);
    const fila = {
      tipo,
      nombre: $("f-nombre").value.trim(),
      plataforma: $("f-plataforma").value.trim() || null,
      fecha_compra: $("f-fecha").value,
      monto_invertido: Number($("f-monto").value),
      tasa_anual: esTasa && $("f-tasa").value !== "" ? Number($("f-tasa").value) : null,
      plazo_dias: esTasa && $("f-plazo").value !== "" ? Number($("f-plazo").value) : null,
      ticker: !esTasa ? $("f-ticker").value.trim().toUpperCase() || null : null,
      moneda: tipo === "cripto" ? "MXN" : $("f-moneda").value,
      unidades: !esTasa && $("f-unidades").value !== "" ? Number($("f-unidades").value) : null,
      precio_actual: !esTasa && $("f-precio").value !== "" ? Number($("f-precio").value) : null,
      fecha_precio: !esTasa && $("f-precio").value !== "" ? new Date().toISOString() : null,
      notas: $("f-notas").value.trim() || null,
    };
    let resultado;
    if (id) {
      resultado = await state.db.from("posiciones").update(fila).eq("id", id);
    } else {
      resultado = await state.db.from("posiciones").insert(fila).select().single();
    }
    if (resultado.error) { toast("Error al guardar: " + resultado.error.message); return; }

    // Si venía de una orden sugerida, marcarla como colocada
    if (!id && prefill?._ordenId && resultado.data) {
      await state.db.from("ordenes")
        .update({ estado: "colocada", posicion_id: resultado.data.id })
        .eq("id", prefill._ordenId);
      await state.db.from("movimientos").insert({
        posicion_id: resultado.data.id, tipo: "compra",
        monto: fila.monto_invertido, notas: `Compra: ${fila.nombre}`,
      });
    }
    cerrarModal();
    toast(id ? "Posición actualizada ✓" : "Posición agregada ✓");
    cargarTodo();
  });

  $("modal").classList.remove("oculto");
}

async function cerrarPosicion(id) {
  const p = state.posiciones.find((x) => x.id === id);
  if (!confirm(`¿Cerrar la posición "${p.nombre}"? Se conserva en el historial pero deja de contar en el portafolio.`)) return;
  const { error } = await state.db.from("posiciones").update({ estado: "cerrada" }).eq("id", id);
  if (error) { toast("Error: " + error.message); return; }
  toast("Posición cerrada ✓");
  cargarTodo();
}

async function borrarPosicion(id) {
  const p = state.posiciones.find((x) => x.id === id);
  if (!confirm(`¿Borrar definitivamente "${p.nombre}"? Esta acción no se puede deshacer.`)) return;
  const { error } = await state.db.from("posiciones").delete().eq("id", id);
  if (error) { toast("Error: " + error.message); return; }
  toast("Posición borrada");
  cargarTodo();
}

/* ====== PRECIOS AUTOMÁTICOS ====== */
async function actualizarPrecios() {
  const btn = $("btn-precios");
  btn.disabled = true;
  btn.textContent = "Actualizando…";
  let actualizadas = 0;
  try {
    await cargarFX();
    const criptos = activas().filter((p) => p.tipo === "cripto" && CG_IDS[p.ticker]);
    if (criptos.length) {
      const ids = [...new Set(criptos.map((p) => CG_IDS[p.ticker]))].join(",");
      const r = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=mxn`);
      const precios = await r.json();
      for (const p of criptos) {
        const precio = precios[CG_IDS[p.ticker]]?.mxn;
        if (precio) {
          await state.db.from("posiciones")
            .update({ precio_actual: precio, fecha_precio: new Date().toISOString() })
            .eq("id", p.id);
          actualizadas++;
        }
      }
    }
    const sinAuto = activas().filter((p) => ["accion", "etf"].includes(p.tipo)).length;
    toast(`Precios actualizados: ${actualizadas} cripto · tipo de cambio al día.` +
      (sinAuto ? ` Las ${sinAuto} acciones/ETFs se actualizan editando la posición.` : ""));
    cargarTodo();
  } catch {
    toast("No se pudieron obtener los precios. Intenta de nuevo en un momento.");
  } finally {
    btn.disabled = false;
    btn.textContent = "🔄 Actualizar precios";
  }
}

/* ====== ASISTENTE ====== */
// Dato del mercado de hoy que acompaña a cada clase en la propuesta
function datoMercado(clase, horizonte) {
  const m = state.mercado;
  if (clase === "cetes" && m) {
    const plazo = horizonte === "corto" ? "91" : horizonte === "medio" ? "182" : "364";
    const tasa = m.cetes[plazo];
    if (tasa == null) return "";
    const real = m.inflacion != null ? ` · real ${(tasa - m.inflacion).toFixed(1)}% sobre inflación` : "";
    return `<br>📊 <strong>Hoy: ${plazo} días paga ${tasa.toFixed(2)}% anual</strong>${real}`;
  }
  if (clase === "fondo" && m && m.cetes["91"] != null) {
    return `<br>📊 Referencia: solo conviene si paga más que CETES 91 días (${m.cetes["91"].toFixed(2)}%)`;
  }
  if (clase === "cripto" && state.tendencias) {
    const btc = state.tendencias.find((c) => c.id === "bitcoin");
    if (!btc) return "";
    const v30 = btc.price_change_percentage_30d_in_currency ?? 0;
    return `<br>📊 BTC últimos 30 días: ${pct(v30)} — ${v30 < -10 ? "viene de una caída fuerte; entra poco a poco" : v30 > 15 ? "viene subiendo fuerte; cuidado con comprar en máximos" : "movimiento normal para cripto"}`;
  }
  return "";
}

function generarPropuesta(e) {
  e.preventDefault();
  const monto = Number($("asist-monto").value);
  const horizonte = $("asist-horizonte").value;
  const riesgo = $("asist-riesgo").value;
  const dist = ASIGNACIONES[horizonte][riesgo];

  let filas = "";
  for (const [clase, porcentaje] of Object.entries(dist)) {
    if (porcentaje === 0) continue;
    const sug = SUGERENCIAS[clase];
    filas += `<tr>
      <td><strong>${CLASES[clase]}</strong><div class="nota">${sug.instrumento}<br><small>${sug.detalle}</small>${datoMercado(clase, horizonte)}</div></td>
      <td class="num">${porcentaje}%</td>
      <td class="num"><strong>${fmt(monto * porcentaje / 100)}</strong></td>
    </tr>`;
  }

  $("propuesta").innerHTML = `
    <h2>Propuesta para ${fmt(monto)}</h2>
    <div class="tabla-scroll"><table>
      <tr><th>Clase / instrumento sugerido</th><th class="num">%</th><th class="num">Monto</th></tr>
      ${filas}
    </table></div>
    <br>
    <button class="btn btn-primario" onclick='guardarOrdenes(${monto}, "${horizonte}", "${riesgo}")'>
      Guardar como órdenes pendientes
    </button>
    <p class="nota">Al guardar, esta distribución se vuelve tu objetivo y cada renglón aparece en <strong>Órdenes</strong> para que lo coloques en tu broker.</p>`;
  $("propuesta").classList.remove("oculto");
}

async function guardarOrdenes(monto, horizonte, riesgo) {
  const dist = ASIGNACIONES[horizonte][riesgo];
  const ordenes = Object.entries(dist)
    .filter(([, pct]) => pct > 0)
    .map(([clase, pct]) => ({
      instrumento: SUGERENCIAS[clase].instrumento,
      tipo: clase,
      monto: Math.round(monto * pct / 100),
      detalle: SUGERENCIAS[clase].detalle,
    }));
  const { error } = await state.db.from("ordenes").insert(ordenes);
  if (error) { toast("Error: " + error.message); return; }
  await state.db.from("ajustes").upsert({
    user_id: state.sesion.user.id,
    perfil_riesgo: riesgo,
    objetivo: dist,
    actualizado: new Date().toISOString(),
  });
  toast("Órdenes guardadas ✓ Revisa la pestaña Órdenes");
  await cargarTodo();
  mostrarVista("ordenes");
}

/* ====== ÓRDENES ====== */
function renderOrdenes() {
  const cont = $("lista-ordenes");
  if (!state.ordenes.length) {
    cont.innerHTML = `<div class="vacio">No hay órdenes. Genera una propuesta en el <strong>Asistente</strong>.</div>`;
    return;
  }
  cont.innerHTML = state.ordenes.map((o) => `
    <div class="pos-card">
      <div class="pos-info">
        <span class="chip chip-${o.estado}">${o.estado}</span>
        <span class="pos-nombre">${esc(o.instrumento)}</span>
        <div class="pos-detalle">${esc(o.detalle || "")} · ${new Date(o.creado).toLocaleDateString("es-MX")}</div>
      </div>
      <div class="pos-cifras"><div class="pos-valor">${fmt(o.monto)}</div></div>
      <div class="pos-botones">
        ${o.estado === "pendiente" ? `
          <button class="btn btn-mini btn-primario" onclick="colocarOrden('${o.id}')">Ya la coloqué</button>
          <button class="btn btn-mini" onclick="cancelarOrden('${o.id}')">Cancelar</button>` : ""}
      </div>
    </div>`).join("");
}

function colocarOrden(id) {
  const o = state.ordenes.find((x) => x.id === id);
  const tipoMap = { cetes: "cetes", fondo: "pagare", etf: "etf", cripto: "cripto" };
  abrirFormPosicion(null, {
    tipo: tipoMap[o.tipo] || "fondo",
    nombre: o.instrumento,
    monto_invertido: o.monto,
    _ordenId: o.id,
  });
}

async function cancelarOrden(id) {
  const { error } = await state.db.from("ordenes").update({ estado: "cancelada" }).eq("id", id);
  if (error) { toast("Error: " + error.message); return; }
  cargarTodo();
}

/* ====== MOVIMIENTOS ====== */
function renderMovimientos() {
  const cont = $("lista-movimientos");
  if (!state.movimientos.length) {
    cont.innerHTML = `<div class="vacio">Sin movimientos registrados.</div>`;
    return;
  }
  const nombres = { aporte: "Aporte", retiro: "Retiro", compra: "Compra", venta: "Venta", interes: "Interés", dividendo: "Dividendo" };
  let html = `<div class="tabla-scroll"><table><tr><th>Fecha</th><th>Tipo</th><th class="num">Monto</th><th>Notas</th><th></th></tr>`;
  for (const m of state.movimientos) {
    const negativo = ["retiro", "venta"].includes(m.tipo);
    html += `<tr>
      <td>${m.fecha}</td><td>${nombres[m.tipo]}</td>
      <td class="num ${negativo ? "negativo" : "positivo"}">${negativo ? "−" : "+"}${fmt(m.monto)}</td>
      <td>${esc(m.notas || "")}</td>
      <td class="num"><button class="btn btn-mini btn-peligro" onclick="borrarMovimiento('${m.id}')">🗑</button></td>
    </tr>`;
  }
  html += `</table></div>`;
  cont.innerHTML = html;
}

function abrirFormMovimiento() {
  $("modal-titulo").textContent = "Registrar movimiento";
  $("modal-cuerpo").innerHTML = `
    <form id="form-movimiento">
      <label>Tipo
        <select id="m-tipo">
          <option value="aporte">Aporte (metí dinero)</option>
          <option value="retiro">Retiro (saqué dinero)</option>
          <option value="interes">Interés recibido</option>
          <option value="dividendo">Dividendo recibido</option>
        </select>
      </label>
      <div class="fila-form">
        <label>Monto (MXN) <input type="number" id="m-monto" min="0.01" step="0.01" required></label>
        <label>Fecha <input type="date" id="m-fecha" value="${new Date().toISOString().slice(0, 10)}" required></label>
      </div>
      <label>Notas <input id="m-notas" placeholder="Opcional"></label>
      <button type="submit" class="btn btn-primario">Guardar</button>
    </form>`;
  $("form-movimiento").addEventListener("submit", async (e) => {
    e.preventDefault();
    const { error } = await state.db.from("movimientos").insert({
      tipo: $("m-tipo").value,
      monto: Number($("m-monto").value),
      fecha: $("m-fecha").value,
      notas: $("m-notas").value.trim() || null,
    });
    if (error) { toast("Error: " + error.message); return; }
    cerrarModal();
    toast("Movimiento registrado ✓");
    cargarTodo();
  });
  $("modal").classList.remove("oculto");
}

async function borrarMovimiento(id) {
  if (!confirm("¿Borrar este movimiento?")) return;
  const { error } = await state.db.from("movimientos").delete().eq("id", id);
  if (error) { toast("Error: " + error.message); return; }
  cargarTodo();
}

/* ====== AJUSTES ====== */
function renderAjustes() {
  const perfiles = { baja: "Conservador", media: "Moderado", alta: "Agresivo" };
  $("ajustes-perfil").textContent = state.ajustes?.perfil_riesgo
    ? perfiles[state.ajustes.perfil_riesgo] : "Sin definir (usa el Asistente)";
}

/* ====== MODAL ====== */
function cerrarModal() {
  $("modal").classList.add("oculto");
  $("modal-cuerpo").innerHTML = "";
}
