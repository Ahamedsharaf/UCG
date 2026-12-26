import {
  cleanText,
  localScripts,
  publicUrl,
  validOptions,
  styles,
  type Options,
  type Product,
  type Script,
} from "../src/studio.ts";
import { analyze, Problem, writeScripts } from "./research.ts";
import { submit, status, uploadPhoto, readCdnPhoto } from "./youart.ts";
type Env = {
  FACTORY_ACCESS_CODE?: string;
  CONTEXT_DEV_API_KEY?: string;
  OPENAI_API_KEY?: string;
  YOUART_API_KEY?: string;
};
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
async function route(req: Request, env: Env) {
  const path = new URL(req.url).pathname;
  if (!path.startsWith("/api/"))
    return new Response("Not found", { status: 404 });
  if (
    req.method !== "POST" ||
    req.headers.get("x-factory") !== "studio" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    throw new Problem("Use the studio to make this request.", 403);
  const code = req.headers.get("x-factory-code");
  const unlocked =
    !!env.FACTORY_ACCESS_CODE && code === env.FACTORY_ACCESS_CODE;
  if (code && !unlocked)
    throw new Problem("The workspace access code is incorrect.", 403);
  const ya =
    req.headers.get("x-video-key") || (unlocked ? env.YOUART_API_KEY : "");
  const premium = unlocked && !!env.CONTEXT_DEV_API_KEY;
  const gpt = unlocked && !!env.OPENAI_API_KEY;
  if (path === "/api/settings")
    return json({
      shared: !!env.FACTORY_ACCESS_CODE,
      premium,
      gpt,
      video: !!ya,
    });
  if (Number(req.headers.get("content-length")) > 9 * 1024 * 1024)
    throw new Problem("Request too large.", 413);
  if (path === "/api/photo") {
    if (!ya) throw new Problem("Connect YouArt in Settings.", 401);
    const form = await req.formData();
    const photo =
      form.get("image") || (await readCdnPhoto(String(form.get("url"))));
    if (!(photo instanceof File)) throw new Problem("Attach an image.");
    return json({ url: await uploadPhoto(photo, ya) });
  }
  if (!req.headers.get("content-type")?.includes("application/json"))
    throw new Problem("Expected JSON.");
  const raw = await req.text();
  if (raw.length > 30000) throw new Problem("Too much text.", 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new Problem("Invalid request.");
  }
  if (!body || typeof body !== "object") throw new Problem("Invalid request.");
  if (path === "/api/status") {
    if (!ya) throw new Problem("Connect YouArt in Settings.", 401);
    if (typeof body.id !== "string" || !/^[\w-]{1,130}$/.test(body.id))
      throw new Problem("Invalid job ID.");
    return json(await status(ya, body.id));
  }
  const o: Options = body.options;
  if (!validOptions(o))
    throw new Problem("Check the clip count, length and aspect ratio.");
  if (path === "/api/analyze") {
    const url = publicUrl(body.url);
    if (!url) throw new Problem("Enter a public product URL.");
    const start = styles.indexOf(body.style);
    const useContext = body.enhanced === true && premium;
    const p = await analyze(
      url,
      useContext ? env.CONTEXT_DEV_API_KEY : undefined,
    );
    let scripts = localScripts(p, o, Math.max(start, 0)),
      source = useContext ? "Context.dev Pro" : "Context.dev";
    let notice = "";
    if (body.gpt === true && gpt) {
      try {
        scripts = await writeScripts(
          p,
          o,
          Math.max(start, 0),
          env.OPENAI_API_KEY!,
        );
        source += " + GPT";
      } catch {
        notice =
          "GPT was unavailable. These editable scripts use the product details directly.";
      }
    }
    return json({
      product: p,
      scripts,
      options: o,
      source,
      photo: p.images[0] || "",
      notice,
    });
  }
  if (path === "/api/render") {
    if (!ya) throw new Problem("Connect YouArt in Settings.", 401);
    if (
      body.confirm !== true ||
      typeof body.requestId !== "string" ||
      !/^[\da-f-]{36}$/i.test(body.requestId)
    )
      throw new Problem("Confirm the render first.");
    const reference = body.reference || "";
    if (
      reference &&
      (!publicUrl(reference) || !reference.startsWith("https://"))
    )
      throw new Problem("Invalid reference.");
    const p: Product = {
      name: cleanText(body.product?.name, 130),
      facts: Array.isArray(body.product?.facts)
        ? body.product.facts.slice(0, 4).map((v: unknown) => cleanText(v, 180))
        : [],
      images: [],
      url: "",
    };
    const s: Script = {
      title: cleanText(body.script?.title, 50),
      speech: cleanText(body.script?.speech, 900),
      shots: cleanText(body.script?.shots, 700),
      post: "",
    };
    if (!s.speech || !p.name || !s.shots)
      throw new Problem(
        "Enter the product name, spoken words and shot direction.",
      );
    return json(await submit(ya, p, s, o, reference, body.requestId));
  }
  throw new Problem("Unknown route.", 404);
}
export default {
  async fetch(req: Request, env: Env) {
    try {
      return await route(req, env);
    } catch (err) {
      return err instanceof Problem
        ? json({ error: err.message }, err.status)
        : json(
            {
              error:
                "The request could not be completed. Check provider status before resubmitting.",
            },
            502,
          );
    }
  },
};
