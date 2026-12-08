const UPSTREAM = "https://api.binance.com";

async function proxy(req) {
  const url = new URL(req.url);
  const target = new URL(url.pathname + url.search, UPSTREAM);
  // Keep client and CDN metadata out of the Binance request.
  const headers = new Headers();
  for (const name of ["x-mbx-apikey", "content-type", "accept"]) {
    const value = req.headers.get(name);
    if (value !== null) headers.set(name, value);
  }

  const response = await fetch(target, {
    method: req.method,
    headers,
    body: req.body,
    redirect: "manual",
  });
  return response;
}

Deno.serve(proxy);