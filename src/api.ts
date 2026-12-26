import type { Job } from "./studio";
export type Connection = {
  key: string;
  code: string;
  shared: boolean;
  video: boolean;
  premium: boolean;
  gpt: boolean;
};
export const initial: Connection = {
  key: "",
  code: "",
  shared: false,
  video: false,
  premium: false,
  gpt: false,
};
export async function api<T>(
  route: string,
  conn: Connection,
  body: object = {},
): Promise<T> {
  const headers = new Headers({ "X-Factory": "studio" });
  if (conn.code) headers.set("X-Factory-Code", conn.code);
  if (conn.key && route !== "analyze") headers.set("X-Video-Key", conn.key);
  if (!(body instanceof FormData))
    headers.set("Content-Type", "application/json");
  const res = await fetch("/api/" + route, {
    method: "POST",
    headers,
    body: body instanceof FormData ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(115000),
  });
  const data = await res.json().catch(() => null);
  if (!data)
    throw new Error("The studio server is unavailable. Check your connection.");
  if (!res.ok)
    throw new Error(data.error || "Could not complete that request.");
  return data;
}
export function message(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong. Try again.";
}
export function readJobs(): Job[] {
  try {
    return JSON.parse(localStorage.getItem("ugc.jobs") || "[]");
  } catch {
    return [];
  }
}
export async function referencePhoto(photo: string, conn: Connection) {
  let blob;
  const data = new FormData();
  try {
    const res = await fetch(photo, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(18000),
    });
    if (!res.ok) throw Error();
    blob = await res.blob();
    if (!["image/jpeg", "image/png", "image/webp"].includes(blob.type))
      throw Error();
  } catch {
    data.append("url", photo);
    return (await api<{ url: string }>("photo", conn, data)).url;
  }
  if (blob.size > 8 * 1024 * 1024)
    throw new Error("Choose an image under 8 MB. No render was started.");
  data.append("image", blob, "image");
  return (await api<{ url: string }>("photo", conn, data)).url;
}
