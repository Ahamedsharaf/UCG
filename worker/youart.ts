import {
  musePrompt,
  type Product,
  type Script,
  type Options,
} from "../src/studio.ts";
import { Problem } from "./research.ts";
const base = "https://platform.youart.ai/v1";
async function youart<T>(
  path: string,
  key: string,
  body?: unknown,
  id?: string,
): Promise<T> {
  const res = await fetch(base + path, {
    method: body ? "POST" : "GET",
    redirect: "error",
    signal: AbortSignal.timeout(30000),
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
      ...(id ? { "Idempotency-Key": id } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const message: Record<number, string> = {
      400: "YouArt rejected these settings or this photo. Review the reference and script.",
      401: "Check your YouArt API key in Settings.",
      402: "Insufficient YouArt balance.",
      403: "YouArt access denied. Check generation permissions.",
      404: "YouArt could not find this generation.",
      409: "YouArt is still processing this request. Check your dashboard.",
      422: "YouArt could not process this photo or script.",
      429: "YouArt is at its request or concurrency limit. Try again later.",
    };
    throw new Problem(
      message[res.status] ||
        "YouArt is unavailable. Check your YouArt dashboard before resubmitting.",
      res.status,
    );
  }
  return res.json() as Promise<T>;
}
export async function uploadPhoto(photo: File, key: string) {
  const ext = (
    { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as Record<
      string,
      string
    >
  )[photo.type];
  if (!ext || !photo.size || photo.size > 8 * 1024 * 1024)
    throw new Problem("Use a JPG, PNG or WebP under 8 MB.");
  const upload = await youart<{
    headers: Record<string, string>;
    upload_url: string;
    upload_token: string;
  }>("/uploads", key, {
    filename: "product." + ext,
    content_type: photo.type,
    file_size: photo.size,
  });
  if (new URL(upload.upload_url).protocol !== "https:")
    throw new Problem("YouArt returned an invalid upload destination.");
  const headers = new Headers(upload.headers);
  headers.delete("content-length");
  headers.delete("authorization");
  const sent = await fetch(upload.upload_url, {
    method: "PUT",
    headers,
    body: await photo.arrayBuffer(),
    redirect: "error",
    signal: AbortSignal.timeout(35000),
  });
  if (!sent.ok && sent.status !== 412)
    throw new Problem("The photo upload failed. Select another image.", 502);
  const { file_url } = await youart<{ file_url: string }>(
    "/uploads/complete",
    key,
    { upload_token: upload.upload_token },
  );
  if (!file_url?.startsWith("https://"))
    throw new Problem("The photo upload did not complete.", 502);
  return file_url;
}
export async function submit(
  key: string,
  p: Product,
  s: Script,
  o: Options,
  reference: string,
  requestId: string,
) {
  const job = await youart<{
    id: string;
    status: string;
    estimated_cost_usd?: number;
  }>(
    "/generations",
    key,
    {
      model: "MuseVideo2Generate",
      params: {
        prompt: musePrompt(p, s, o, !!reference),
        duration: String(o.duration),
        aspect_ratio: o.ratio,
      },
      ...(reference ? { inputs: { image: [reference] } } : {}),
    },
    requestId,
  );
  if (!job.id)
    throw new Problem(
      "No generation ID received. Check the YouArt dashboard before trying again.",
      502,
    );
  return {
    id: job.id,
    status: job.status || "queued",
    cost: job.estimated_cost_usd,
  };
}
export async function status(key: string, id: string) {
  const job = await youart<{
    status: string;
    outputs?: Record<string, unknown>;
  }>("/generations/" + encodeURIComponent(id), key);
  const output = Object.values(job.outputs || {})
    .flat()
    .map((v) =>
      typeof v === "string"
        ? v
        : (v as { url?: string })?.url || (v as { urls?: string[] })?.urls?.[0],
    )
    .find((s) => typeof s === "string" && s.startsWith("https://"));
  return {
    status: job.status,
    video: output,
    error:
      job.status === "failed"
        ? "Generation failed. See YouArt for details."
        : job.status === "succeeded" && !output
          ? "Video link unavailable or expired. Check YouArt."
          : undefined,
  };
}

// CORS fallback for common product CDNs. Never proxy arbitrary page URLs or follow redirects.
const photoHosts = new Set([
  "cdn.shopify.com",
  "images.ctfassets.net",
  "cdn.sanity.io",
  "static.nike.com",
  "www.apple.com",
  "store.storeimages.cdn-apple.com",
  "m.media-amazon.com",
  "images-na.ssl-images-amazon.com",
  "images.pexels.com",
  "i.etsystatic.com",
  "images.unsplash.com",
  "res.cloudinary.com",
  "images.squarespace-cdn.com",
  "static.wixstatic.com",
  "cdn.prod.website-files.com",
  "www.rhodeskin.com",
]);
export async function readCdnPhoto(link: string) {
  const blocked = new Problem(
    "This website blocks photo downloads. Upload a JPG, PNG or WebP instead, or remove the reference. No render started.",
  );
  let u;
  try {
    u = new URL(link);
  } catch {
    throw blocked;
  }
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.port ||
    !photoHosts.has(u.hostname)
  )
    throw blocked;
  const res = await fetch(u.toString(), {
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
  });
  const type = res.headers.get("content-type")?.split(";")[0] || "";
  const limit = 8 * 1024 * 1024;
  if (
    !res.ok ||
    !res.body ||
    !["image/webp", "image/png", "image/jpeg"].includes(type) ||
    Number(res.headers.get("content-length")) > limit
  )
    throw blocked;
  const chunks: ArrayBuffer[] = [];
  let total = 0;
  const reader = res.body.getReader();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      throw blocked;
    }
    chunks.push(value.slice().buffer);
  }
  return new File(chunks, "product", { type });
}
