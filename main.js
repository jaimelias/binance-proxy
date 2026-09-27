const UPSTREAM = "https://api.binance.com";

async function proxy(req) {
  const url = new URL(req.url);
  const target = new URL(url.pathname + url.search, UPSTREAM);
  const headers = new Headers(req.headers);
  headers.delete("host");

  const response = await fetch(target, {
    method: req.method,
    headers,
    body: req.body,
    redirect: "manual",
  });
  return response;
}

Deno.serve(proxy);