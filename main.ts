import { Hono } from "hono";

const BINANCE_ORIGIN = "https://api.binance.com";

/**
 * HTTP hop-by-hop headers must not cross a proxy boundary.
 *
 * Headers named by `Connection` are also removed dynamically below.
 */

const HOP_BY_HOP_HEADERS = [
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
];

/**
 * Creates a proxy-safe copy of HTTP headers.
 *
 * End-to-end headers are preserved, including Binance-specific headers such
 * as X-MBX-APIKEY. Hop-by-hop headers and headers named by Connection are
 * removed according to HTTP semantics.
 */
const createProxyHeaders = (
  source: Headers,
  { request = false }: { request?: boolean } = {},
): Headers => {
  const headers = new Headers(source);

  const connectionHeaders = headers
    .get("connection")
    ?.split(",")
    .map((name) => name.trim())
    .filter(Boolean) ?? [];

  for (const name of connectionHeaders) {
    headers.delete(name);
  }

  for (const name of HOP_BY_HOP_HEADERS) {
    headers.delete(name);
  }

  /*
   * The inbound Host belongs to the proxy.
   *
   * fetch() must generate Host from the Binance API URL instead.
   */
  if (request) {
    headers.delete("host");
  }

  return headers;
};

/**
 * Proxies an incoming request to Binance without parsing or reconstructing
 * its query string or payload.
 *
 * Preserves:
 * - HTTP method
 * - path
 * - raw query serialization/order
 * - request body bytes
 * - end-to-end request headers
 * - upstream status/statusText
 * - end-to-end response headers
 * - streaming response body
 */
const proxyToBinance = async (
  request: Request,
  fetcher: typeof fetch,
): Promise<Response> => {
  const incomingUrl = new URL(request.url);

  /*
   * IMPORTANT:
   *
   * Never use incomingUrl.searchParams here.
   *
   * Reading `.search` preserves the serialized query instead of parsing
   * parameters and building them again, which is important for Binance
   * SIGNED endpoints.
   */
  const targetUrl =
    `${BINANCE_ORIGIN}${incomingUrl.pathname}${incomingUrl.search}`;

  const method = request.method.toUpperCase();

  const headers = createProxyHeaders(request.headers, {
    request: true,
  });

  /*
   * Fetch does not permit a body for GET/HEAD.
   *
   * Binance GET/HEAD requests don't require request bodies; all other methods
   * receive the original ReadableStream so JSON, form-urlencoded, binary, etc.
   * remain untouched.
   */
  const body = method === "GET" || method === "HEAD" ? undefined : request.body;

  const upstream = await fetcher(targetUrl, {
    method,
    headers,
    body,
    redirect: "manual",
  });

  const responseHeaders = createProxyHeaders(upstream.headers);

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
};

/**
 * Catch-all Binance reverse proxy.
 *
 * Every path received by this server is mapped to the same path on
 * https://api.binance.com.
 */
export const createApp = (fetcher: typeof fetch = fetch): Hono => {
  const app = new Hono();

  app.all("*", async (c) => {
    try {
      return await proxyToBinance(c.req.raw, fetcher);
    } catch (error) {
      /*
       * This response is generated only when Binance could not be reached or
       * the proxy itself failed. Binance responses pass through untouched.
       */
      console.error("Binance proxy error:", error);

      return new Response(
        JSON.stringify({
          code: "PROXY_ERROR",
          message: "Unable to reach Binance API",
        }),
        {
          status: 502,
          headers: {
            "content-type": "application/json; charset=utf-8",
          },
        },
      );
    }
  });

  return app;
};

if (import.meta.main) {
  const app = createApp();
  const port = Number(Deno.env.get("PORT") ?? 8000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Invalid PORT: use an integer from 1 to 65535.");
  }
  Deno.serve({ port }, app.fetch);
}
