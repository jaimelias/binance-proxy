import { createApp } from "./main.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test("forwards signed requests without changing query or body", async () => {
  const query =
    "symbol=BTCUSDT&timestamp=1234567890000&recvWindow=5000&signature=abc%2B123";
  const payload =
    "symbol=BTCUSDT&side=BUY&quantity=0.001&timestamp=1234567890000&signature=abc%2B123";
  let called = false;

  const fetcher: typeof fetch = async (input, init) => {
    called = true;
    assert(
      input === `https://api.binance.com/api/v3/order?${query}`,
      "upstream URL changed",
    );
    assert(init?.method === "POST", "method changed");
    assert(init?.redirect === "manual", "redirect handling changed");
    const headers = new Headers(init?.headers);
    assert(
      headers.get("x-mbx-apikey") === "secret-key",
      "API key was not forwarded",
    );
    assert(
      headers.get("content-type") === "application/x-www-form-urlencoded",
      "content type changed",
    );
    assert(
      headers.get("connection") === null,
      "hop-by-hop request header was forwarded",
    );
    assert(
      headers.get("x-remove-me") === null,
      "Connection-named request header was forwarded",
    );
    assert(await new Response(init?.body).text() === payload, "body changed");
    return new Response('{"orderId":123}', {
      status: 201,
      headers: {
        "content-type": "application/json",
        "x-mbx-used-weight-1m": "2",
        connection: "x-remove-response",
        "x-remove-response": "true",
      },
    });
  };

  const response = await createApp(fetcher).request(
    `http://localhost/api/v3/order?${query}`,
    {
      method: "POST",
      headers: {
        "x-mbx-apikey": "secret-key",
        "content-type": "application/x-www-form-urlencoded",
        connection: "x-remove-me",
        "x-remove-me": "true",
      },
      body: payload,
    },
  );

  assert(called, "upstream fetch was not called");
  assert(response.status === 201, "upstream status changed");
  assert(
    response.headers.get("x-mbx-used-weight-1m") === "2",
    "Binance response header was lost",
  );
  assert(
    response.headers.get("connection") === null,
    "hop-by-hop response header was forwarded",
  );
  assert(
    response.headers.get("x-remove-response") === null,
    "Connection-named response header was forwarded",
  );
  assert(await response.text() === '{"orderId":123}', "response body changed");
});

Deno.test("routes public requests only to api.binance.com", async () => {
  let called = false;
  const fetcher: typeof fetch = async (input, init) => {
    called = true;
    assert(
      input === "https://api.binance.com/api/v3/klines?symbol=BTCUSDT&limit=2",
      "wrong upstream URL",
    );
    assert(init?.method === "GET", "method changed");
    assert(init?.body == null, "GET body was forwarded");
    return new Response("[]", { status: 200 });
  };

  const response = await createApp(fetcher).request(
    "http://localhost/api/v3/klines?symbol=BTCUSDT&limit=2",
  );
  assert(called, "upstream fetch was not called");
  assert(await response.text() === "[]", "response body changed");
});

Deno.test("returns a proxy error when the upstream cannot be reached", async () => {
  const fetcher: typeof fetch = () => Promise.reject(new Error("offline"));
  const originalError = console.error;
  console.error = () => {};
  try {
    const response = await createApp(fetcher).request(
      "http://localhost/api/v3/time",
    );
    assert(response.status === 502, "expected 502");
    assert(
      (await response.json()).code === "PROXY_ERROR",
      "wrong error response",
    );
  } finally {
    console.error = originalError;
  }
});
