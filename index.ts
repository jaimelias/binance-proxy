const UPSTREAM = "https://api.binance.com";

async function proxy(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const target = new URL(url.pathname + url.search, UPSTREAM);

  // Keep client and CDN metadata out of the Binance request.
  const headers = new Headers();
  for (const name of ["x-mbx-apikey", "content-type", "accept"]) {
    const value = req.headers.get(name);
    if (value !== null) headers.set(name, value);
  }

  const hasBody = req.method !== "GET" && req.method !== "HEAD";

  const upstreamRes = await fetch(target, {
    method: req.method,
    headers,
    body: hasBody ? req.body : undefined,
    redirect: "manual",
  });

  // Strip compression/length headers since fetch() auto-decompresses the body stream
  const resHeaders = new Headers(upstreamRes.headers);
  resHeaders.delete("content-encoding");
  resHeaders.delete("content-length");
  resHeaders.delete("transfer-encoding");

  return new Response(upstreamRes.body, {
    status: upstreamRes.status,
    statusText: upstreamRes.statusText,
    headers: resHeaders,
  });
}

const server = Bun.serve({
  port: Number(process.env.PORT) || 3000,
  hostname: "0.0.0.0",
  fetch: proxy,
});

console.log(`Proxy listening on http://${server.hostname}:${server.port}`);