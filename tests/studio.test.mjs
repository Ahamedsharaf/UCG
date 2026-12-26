import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.ts";
import { publicUrl, exampleProducts, localScripts } from "../src/studio.ts";
import { parsePage } from "../worker/research.ts";

const options = { count: 3, ratio: "9:16", duration: 15 };
const product = exampleProducts.apple;
const script = localScripts(product, options)[0];
const creds = {
  FACTORY_ACCESS_CODE: "fixture-code",
  CONTEXT_DEV_API_KEY: "test-context",
  OPENAI_API_KEY: "test-openai",
  YOUART_API_KEY: "test-youart",
};
const workspace = { "x-factory-code": "fixture-code" };
const source = "https://shop.example.com/running";
const fixture = {
  url: source,
  markdown: { data: "# Shoes\n![Shoe](/shoe.png)" },
  metadata: {
    title: "Store",
    jsonLd: [
      {
        "@type": "Product",
        name: "Running shoes",
        description: "Reflective laces for your run.",
        image: "https://example.com/image.jpg",
        offers: { price: "57", priceCurrency: "USD" },
      },
    ],
  },
};
async function request(path, body = {}, headers = {}, env = creds) {
  const multipart = body instanceof FormData;
  const res = await worker.fetch(
    new Request("https://localhost/api/" + path, {
      method: "POST",
      headers: {
        "X-Factory": "studio",
        ...headers,
        ...(multipart ? {} : { "Content-Type": "application/json" }),
      },
      body: multipart ? body : JSON.stringify(body),
    }),
    env,
  );
  return { status: res.status, data: await res.json() };
}
// No provider traffic. Every unexpected outbound call is an error.
const blocked = () => {
  throw Error("Outbound traffic is disabled in tests");
};
globalThis.fetch = blocked;
function stub(t, handler) {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const req = new Request(input, init);
    requests.push(req);
    return handler(req);
  });
  return requests;
}
test("rejects non-public or ambiguous product links", () => {
  for (const v of [
    "localhost",
    "http://[::1]/",
    "127.0.0.1",
    "http://2130706433",
    "file:///etc/passwd",
    "https://demo.local/",
    "http://10.0.0.1/",
    "https://token@example.com",
    "https://example.com:876/",
    "data:text/html,hello",
  ])
    assert.equal(publicUrl(v), "");
  assert.equal(
    publicUrl("shop.example.com/item#details"),
    "https://shop.example.com/item",
  );
});
test("product metadata takes precedence, relative photos resolve and duplicate images collapse", () => {
  const p = parsePage(
    {
      ...fixture,
      images: { data: [{ url: "/shoe.png" }, { url: "data:image/png," }] },
    },
    source,
  );
  assert.deepEqual(p, {
    url: source,
    name: "Running shoes",
    images: [
      "https://example.com/image.jpg",
      "https://shop.example.com/shoe.png",
    ],
    price: "USD 57",
    facts: ["Reflective laces for your run."],
  });
});
test("six distinct scripts and captions reference the same product", () => {
  const scripts = localScripts(product, { ...options, count: 6 }, 4);
  assert.equal(new Set(scripts.map((s) => s.speech)).size, 6);
  for (const s of scripts) {
    assert(s.post.endsWith(product.url));
    assert(s.shots);
    assert(s.speech.includes("AirPods"));
  }
});
test("shared provider keys require the correct code and are never returned", async (t) => {
  const out = stub(t, blocked);
  assert.equal((await request("settings")).data.video, false);
  assert.equal((await request("settings", {}, workspace)).data.video, true);
  assert(
    !JSON.stringify(await request("settings", {}, workspace)).includes("test-"),
  );
  assert.equal(
    (await request("status", { id: "123" }, { "x-factory-code": "bad" }))
      .status,
    403,
  );
  assert.equal(
    (await request("settings", {}, workspace, { YOUART_API_KEY: "present" }))
      .status,
    403,
  );
  assert.equal(
    (await request("render", { options, confirm: true })).status,
    401,
  );
  assert.equal(
    (await request("settings", {}, { "sec-fetch-site": "cross-site" })).status,
    403,
  );
  assert.equal(out.length, 0);
});
test("keyless Context SDK request is one markdown scrape with no inherited credentials", async (t) => {
  const calls = stub(t, () => Response.json(fixture));
  const result = await request("analyze", { url: source, options }, workspace);
  assert.equal(result.status, 200);
  assert.equal(result.data.product.name, "Running shoes");
  assert.equal(result.data.scripts.length, 3);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.context.dev/v1/web/scrape");
  assert.equal(calls[0].headers.get("authorization"), null);
  assert.deepEqual((await calls[0].json()).formats, { markdown: true });
});
test("structured product extraction and GPT photo guidance are opt-in", async (t) => {
  const calls = stub(t, (req) =>
    req.url.includes("api.context.dev")
      ? Response.json({
          ...fixture,
          json: { data: { name: "Runner", facts: ["Lightweight soles."] } },
        })
      : Response.json({
          output: [
            {
              content: [
                {
                  text: JSON.stringify({
                    scripts: [
                      {
                        speech: "Runner has lightweight soles.",
                        shots: "Show soles.",
                        post: "The Runner.",
                      },
                    ],
                  }),
                },
              ],
            },
          ],
        }),
  );
  const result = await request(
    "analyze",
    {
      url: source,
      options: { ...options, count: 1 },
      enhanced: true,
      gpt: true,
    },
    workspace,
  );
  assert.equal(result.data.product.name, "Runner");
  assert.equal(result.data.scripts[0].speech, "Runner has lightweight soles.");
  assert.equal(calls.length, 2);
  assert.equal(calls[0].headers.get("Authorization"), "Bearer test-context");
  assert.equal((await calls[0].json()).formats.images, true);
  assert.equal(calls[1].url, "https://api.openai.com/v1/responses");
  assert.equal((await calls[1].json()).input[0].content[1].type, "input_image");
});
test("photo upload uses a signed PUT with no YouArt bearer forwarded", async (t) => {
  const calls = stub(t, (r) =>
    r.url.endsWith("uploads")
      ? Response.json({
          upload_url: "https://upload.example.com/file",
          headers: { "Content-Type": "image/png" },
          upload_token: "sample",
        })
      : r.method === "PUT"
        ? new Response(null)
        : Response.json({ file_url: "https://static.example.com/img.png" }),
  );
  const data = new FormData();
  data.append("image", new File(["fake"], "x.png", { type: "image/png" }));
  const res = await request("photo", data, workspace);
  assert.equal(res.data.url, "https://static.example.com/img.png");
  assert.equal(calls.length, 3);
  assert.equal(calls[1].headers.get("Authorization"), null);
  assert.equal(calls[1].method, "PUT");
  assert.deepEqual(await calls[2].json(), { upload_token: "sample" });
});
test("Muse requires a confirmation and uses one idempotent submission per variation", async (t) => {
  const calls = stub(t, () =>
    Response.json({ id: "fake-id", status: "queued" }),
  );
  const data = {
    options,
    product,
    script,
    requestId: crypto.randomUUID(),
    reference: "https://static.example.com/img.png",
  };
  assert.equal((await request("render", data, workspace)).status, 400);
  assert.equal(
    (
      await request(
        "render",
        { ...data, options: { ...options, count: 7 }, confirm: true },
        workspace,
      )
    ).status,
    400,
  );
  assert.equal(calls.length, 0);
  const res = await request("render", { ...data, confirm: true }, workspace);
  assert.equal(res.data.status, "queued");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://platform.youart.ai/v1/generations");
  assert.equal(calls[0].headers.get("idempotency-key"), data.requestId);
  const body = await calls[0].json();
  assert.equal(body.model, "MuseVideo2Generate");
  assert.equal(body.params.aspect_ratio, "9:16");
  assert.equal(body.params.duration, "15");
  assert.match(body.params.prompt, /@Image1/);
  assert.deepEqual(body.inputs.image, [data.reference]);
});
test("polling resolves output links, including the edge-out shape", async (t) => {
  const calls = stub(t, () =>
    Response.json({
      status: "succeeded",
      outputs: {
        "edge-out": { type: "VIDEO", url: "https://example.com/example.mp4" },
      },
    }),
  );
  const { data } = await request(
    "status",
    { id: "job-123" },
    { "x-video-key": "demo" },
  );
  assert.equal(data.video, "https://example.com/example.mp4");
  assert.equal(calls[0].headers.get("authorization"), "Bearer demo");
});
test("upstream rate limits never trigger paid retries or leak error details", async (t) => {
  const calls = stub(t, () =>
    Response.json({ error: "secret information" }, { status: 429 }),
  );
  const { data, status } = await request(
    "analyze",
    { url: source, options, enhanced: true },
    workspace,
  );
  assert.equal(status, 429);
  assert.equal(calls.length, 1);
  assert(!data.error.includes("secret"));
});
test("photo fallback rejects untrusted origins before making any request", async (t) => {
  const calls = stub(t, blocked);
  for (const link of [
    "http://localhost/file",
    "https://cdn.shopify.com.attacker.com/pic.png",
    "https://cdn.shopify.com@evil.com/foo.jpg",
  ]) {
    const form = new FormData();
    form.append("url", link);
    assert.equal((await request("photo", form, workspace)).status, 400);
  }
  assert.equal(calls.length, 0);
});
