
import { MercadoPagoConfig } from "mercadopago";

// Mantém uma única instância do cliente durante a vida do servidor.
let client: MercadoPagoConfig | null = null;

const FRONTEND_PRODUCTION_URL =
  "https://digital-trading-selling.vercel.app";

const BACKEND_PRODUCTION_URL =
  "https://marketplace-de-produtos-nu.vercel.app";

function isLocalUrl(url: string) {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(
    url
  );
}

// Cria o cliente sob demanda.
export function getMercadoPagoClient() {
  if (client) return client;

  const accessToken = process.env.MP_ACCESS_TOKEN;

  if (!accessToken) {
    throw new Error("MP_ACCESS_TOKEN não configurada.");
  }

  client = new MercadoPagoConfig({
    accessToken,
    options: { timeout: 8000 },
  });

  return client;
}

// URLs públicas utilizadas pelo Mercado Pago.
export function getFrontendUrl() {
  const configuredUrl = process.env.FRONTEND_URL?.trim();

  if (!configuredUrl || isLocalUrl(configuredUrl)) {
    return FRONTEND_PRODUCTION_URL;
  }

  return configuredUrl.replace(/\/+$/, "");
}

export function getBackendUrl() {
  const configuredUrl = process.env.BACKEND_URL?.trim();

  if (!configuredUrl || isLocalUrl(configuredUrl)) {
    return BACKEND_PRODUCTION_URL;
  }

  return configuredUrl.replace(/\/+$/, "");
}
