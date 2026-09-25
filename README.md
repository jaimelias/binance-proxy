# binance-proxy

A small Deno reverse proxy for `https://api.binance.com`. It forwards the path,
query string, method, body, and end-to-end headers to Binance, including signed
requests and `X-MBX-APIKEY`.

## Run locally

```sh
deno task start
```

The proxy listens on port 8000 by default. Set `PORT` to use another port. Every
request is forwarded to `https://api.binance.com` with the same path and query
string.

Use `deno task dev` for automatic restarts, and `deno task test` to verify
request forwarding.

## Call the proxy

```sh
curl 'http://localhost:8000/api/v3/time'
curl 'http://localhost:8000/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=2'
```

This proxy passes authenticated requests through. Use HTTPS for a deployed URL
and keep Binance API keys in the client environment, outside this repository.
