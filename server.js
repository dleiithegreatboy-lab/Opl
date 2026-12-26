// OPULENCE V7 — quote engine only (PAPER / READ_ONLY)
const http = require("node:http");
const { URL } = require("node:url");

const PORT = Number(process.env.PORT || 3000);
const ZERO_EX_API_KEY = process.env.ZERO_EX_API_KEY || "";
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";
const CHAINS = {
  polygon: { id: 137, name: "Polygon", gasToken: "POL" },
  base: { id: 8453, name: "Base", gasToken: "ETH" },
  arbitrum: { id: 42161, name: "Arbitrum", gasToken: "ETH" },
  optimism: { id: 10, name: "Optimism", gasToken: "ETH" },
  ethereum: { id: 1, name: "Ethereum", gasToken: "ETH" },
  bnb: { id: 56, name: "BNB Chain", gasToken: "BNB" }
};

function send(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": ALLOWED_ORIGIN,
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type"
  });
  res.end(JSON.stringify(body));
}
function validAddress(v) { return typeof v === "string" && /^0x[a-fA-F0-9]{40}$/.test(v); }
function fmt(raw, decimals) {
  const n = BigInt(raw);
  const scale = 10n ** BigInt(decimals);
  const whole = n / scale;
  const fraction = (n % scale).toString().padStart(decimals, "0").slice(0, 6).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : `${whole}`;
}
async function quote(chainId, sellToken, buyToken, sellAmount) {
  const url = new URL("https://api.0x.org/swap/allowance-holder/price");
  url.search = new URLSearchParams({ chainId: String(chainId), sellToken, buyToken, sellAmount: String(sellAmount) });
  const r = await fetch(url, {
    headers: { "0x-api-key": ZERO_EX_API_KEY, "0x-version": "v2", "accept": "application/json" }
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const detail = body?.validationErrors?.[0]?.reason || body?.reason || body?.message || JSON.stringify(body);
    throw new Error(`0x HTTP ${r.status}: ${detail}`);
  }
  if (!body.buyAmount) throw new Error("0x no devolvió buyAmount");
  return body;
}
async function readBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 12000) throw new Error("Solicitud demasiado grande");
  }
  return JSON.parse(raw || "{}");
}
async function handle(req, res) {
  const origin = req.headers.origin || "";
  if (req.method === "OPTIONS") return send(res, 204, {});
  if (ALLOWED_ORIGIN !== "*" && origin && origin !== ALLOWED_ORIGIN) {
    return send(res, 403, { error: "Origen no autorizado" });
  }
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (req.method === "GET" && url.pathname === "/health") {
    return send(res, 200, { ok: true, service: "OPULENCE V7 Quote Engine", mode: "PAPER_READ_ONLY", apiKeyConfigured: Boolean(ZERO_EX_API_KEY), chains: Object.keys(CHAINS) });
  }
  if (req.method !== "POST" || url.pathname !== "/api/cycle-quote") {
    return send(res, 404, { error: "Ruta no encontrada" });
  }
  if (!ZERO_EX_API_KEY) return send(res, 503, { error: "ZERO_EX_API_KEY no está configurada en Render" });
  try {
    const input = await readBody(req);
    const chainKey = String(input.chain || "").toLowerCase();
    const chain = CHAINS[chainKey];
    if (!chain) throw new Error("Red no soportada");
    const { sellToken, bridgeToken } = input;
    if (!validAddress(sellToken) || !validAddress(bridgeToken) || sellToken.toLowerCase() === bridgeToken.toLowerCase()) {
      throw new Error("Direcciones de tokens inválidas o iguales");
    }
    const amount = Number(input.amountUsdc);
    if (!Number.isFinite(amount) || amount < 1 || amount > 1000000) throw new Error("Importe de prueba fuera de rango (1–1.000.000)");
    const sellDecimals = Number(input.sellDecimals ?? 6);
    const bridgeDecimals = Number(input.bridgeDecimals ?? 18);
    if (![6,8,18].includes(sellDecimals) || ![6,8,18].includes(bridgeDecimals)) throw new Error("Decimales no admitidos");
    const sellRaw = BigInt(Math.round(amount * (10 ** sellDecimals)));
    const first = await quote(chain.id, sellToken, bridgeToken, sellRaw);
    const second = await quote(chain.id, bridgeToken, sellToken, BigInt(first.buyAmount));
    const gas1 = BigInt(first.gas || 0);
    const gas2 = BigInt(second.gas || 0);
    const buyAmount = BigInt(second.buyAmount);
    return send(res, 200, {
      ok: true, mode: "PAPER_READ_ONLY", provider: "0x Swap API v2", chain: chain.name, chainId: chain.id,
      input: { amountUsdc: amount, amountRaw: String(sellRaw) },
      firstLeg: { buyAmountRaw: String(first.buyAmount), buyAmount: fmt(first.buyAmount, bridgeDecimals), gas: String(gas1), liquidityAvailable: first.liquidityAvailable ?? null },
      secondLeg: { buyAmountRaw: String(second.buyAmount), buyAmount: fmt(second.buyAmount, sellDecimals), gas: String(gas2), liquidityAvailable: second.liquidityAvailable ?? null },
      outputAmount: fmt(buyAmount, sellDecimals),
      outputRaw: String(buyAmount),
      estimatedGasUnits: String(gas1 + gas2),
      note: "Cotizaciones indicativas consecutivas; no se construye, firma ni envía ninguna transacción."
    });
  } catch (err) {
    console.error("QUOTE_ERROR:", err.message);
    return send(res, 400, { error: err.message });
  }
}
http.createServer((req, res) => handle(req, res).catch(e => send(res, 500, { error: e.message }))).listen(PORT, "0.0.0.0", () => {
  console.log(`OPULENCE V7 Quote Engine listening on ${PORT}`);
});
