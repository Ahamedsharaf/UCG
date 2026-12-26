import { useState } from "react";
import {
  ArrowRight,
  Check,
  Download,
  ExternalLink,
  Film,
  ImagePlus,
  LoaderCircle,
  RefreshCw,
  Settings2,
  X,
} from "lucide-react";
import { CopyBtn } from "./ui";
import { api, message, type Connection } from "./api";
import type { Draft, Job, Script } from "./studio";

export function Settings({
  conn,
  save,
}: {
  conn: Connection;
  save: (conn: Connection) => void;
}) {
  const [code, setCode] = useState(conn.code),
    [key, setKey] = useState(conn.key),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        setPending(true);
        setError("");
        try {
          const next = { ...conn, key: key.trim(), code: code.trim() };
          save({ ...next, ...(await api<Connection>("settings", next)) });
        } catch (e) {
          setError(message(e));
        } finally {
          setPending(false);
        }
      }}
    >
      <div className="service">
        <strong>Context.dev</strong>
        <span className="flag">
          {conn.premium ? "Pro available" : "Keyless analysis"}
        </span>
      </div>
      <p>
        Basic product analysis uses the free daily quota. Sample links and
        script editing work offline.
      </p>
      <div className="service">
        <strong>YouArt · Muse Video 2</strong>
        <a
          href="https://youart.ai/api/keys"
          rel="noreferrer"
          target="_blank"
          className="textLink"
        >
          Get API key <ExternalLink size={14} />
        </a>
      </div>
      <label>
        Personal YouArt API key
        <input
          type="password"
          autoComplete="off"
          placeholder={
            conn.video && !conn.key ? "Using workspace key" : "ya_live_…"
          }
          value={key}
          onChange={(e) => setKey(e.target.value)}
        />
      </label>
      {conn.shared && (
        <label>
          Workspace access code
          <input
            placeholder="Optional shared access"
            type="password"
            value={code}
            autoComplete="off"
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
      )}
      <p>
        Credentials stay in memory for this tab and go only to this app’s Worker
        for provider requests. Saving makes no provider calls. Clear the fields
        to disconnect.
      </p>
      {error && <p className="error">{error}</p>}
      <button disabled={pending} className="primary block">
        Save settings <Check size={17} />
      </button>
    </form>
  );
}

export function ScriptPanel({
  script,
  update,
}: {
  script: Script;
  update?: (s: Script) => void;
}) {
  const [tab, setTab] = useState<"speech" | "shots" | "post">("speech");
  return (
    <div className="scriptPanel">
      <div className="tabBar">
        <div>
          {(["speech", "shots", "post"] as const).map((key, i) => (
            <button
              key={key}
              className={tab === key ? "current" : ""}
              onClick={() => setTab(key)}
            >
              {["Script", "Shots", "X post"][i]}
            </button>
          ))}
        </div>
        <CopyBtn text={script[tab]} />
      </div>
      <textarea
        readOnly={!update}
        aria-label={tab}
        value={script[tab]}
        maxLength={tab === "speech" ? 900 : tab === "shots" ? 700 : 2300}
        onChange={(e) => update?.({ ...script, [tab]: e.target.value })}
      />
      <small>
        {tab === "speech"
          ? script.speech.trim().split(/\s+/).filter(Boolean).length + " words"
          : tab === "post"
            ? script.post.replace(/https?:\/\/\S+/g, "x".repeat(23)).length +
              " / 280 characters"
            : "Camera and scene direction"}
      </small>
    </div>
  );
}
export function Review({
  draft: d,
  change,
  connected,
  connect,
  confirm,
  busy,
  render,
  error,
  back,
}: {
  draft: Draft;
  change: (d: Draft) => void;
  connected: boolean;
  connect: () => void;
  confirm: boolean;
  busy: boolean;
  render: () => void;
  error: string;
  back: () => void;
}) {
  const [index, setIndex] = useState(0),
    [photoError, setPhotoError] = useState("");
  const { product: p, options: o, scripts, photo } = d;
  const total = (o.count * o.duration * 0.05).toFixed(2);
  const valid =
    p.name.trim() && scripts.every((s) => s.speech.trim() && s.shots.trim());
  return (
    <>
      <div className="review">
        <section className="product">
          <div className="selectedPhoto">
            {photo ? (
              <>
                <img
                  key={photo}
                  src={photo}
                  referrerPolicy="no-referrer"
                  alt={p.name}
                  onError={() =>
                    setPhotoError(
                      "Can’t display this photo. Pick another or remove it.",
                    )
                  }
                />
                <button
                  aria-label="Remove reference"
                  className="icon"
                  disabled={busy}
                  onClick={() => {
                    setPhotoError("");
                    change({ ...d, photo: "" });
                  }}
                >
                  <X size={15} />
                </button>
              </>
            ) : (
              <span>Text-only video</span>
            )}
          </div>
          <div className="thumbs">
            <label title="Upload product photo" className="upload">
              <ImagePlus size={18} />
              <input
                type="file"
                aria-label="Upload product photo"
                disabled={busy}
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  if (
                    f.size > 8 * 1024 * 1024 ||
                    !["image/jpeg", "image/png", "image/webp"].includes(f.type)
                  ) {
                    setPhotoError("Choose a JPG, WebP or PNG under 8 MB.");
                    return;
                  }
                  const src = URL.createObjectURL(f);
                  change({
                    ...d,
                    product: { ...p, images: [src, ...p.images] },
                    photo: src,
                  });
                  setPhotoError("");
                }}
              />
            </label>
            {p.images.map((url, i) => (
              <button
                key={url}
                disabled={busy}
                title={"Choose photo " + (i + 1)}
                className={photo === url ? "chosen" : ""}
                onClick={() => {
                  setPhotoError("");
                  change({ ...d, photo: url });
                }}
              >
                <img
                  referrerPolicy="no-referrer"
                  src={url}
                  alt={"Photo " + (i + 1)}
                />
              </button>
            ))}
          </div>
          {photoError && <p className="error">{photoError}</p>}
          <label>
            Product name
            <input
              value={p.name}
              readOnly={busy}
              maxLength={110}
              onChange={(e) =>
                change({ ...d, product: { ...p, name: e.target.value } })
              }
            />
          </label>
          {p.price && <p>{p.price}</p>}
          <ul>
            {p.facts.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
          <a href={p.url} rel="noreferrer" target="_blank" className="textLink">
            {d.source} <ExternalLink size={13} />
          </a>
        </section>
        <section className="variations">
          <div className="service">
            <h3>{o.count === 1 ? "Video script" : "Your variations"}</h3>
            <span>
              {o.ratio} · {o.duration}s
            </span>
          </div>
          {o.count > 1 && (
            <div className="tabs">
              {scripts.map((s, i) => (
                <button
                  key={i}
                  onClick={() => setIndex(i)}
                  className={index === i ? "selected" : ""}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          )}
          <div className="angle">{scripts[index].title}</div>
          <ScriptPanel
            script={scripts[index]}
            update={
              busy
                ? undefined
                : (s) =>
                    change({
                      ...d,
                      scripts: scripts.map((v, i) => (index === i ? s : v)),
                    })
            }
          />
          {scripts[index].speech.split(/\s+/).length > o.duration * 2.8 && (
            <p className="error">
              This script may be too long for {o.duration} seconds.
            </p>
          )}
          <div className="summary">
            <span>Muse Video 2 · 720p</span>
            <b>Est. ${total}</b>
          </div>
          <p className="fine">
            {confirm
              ? `Confirm ${o.count} paid render${o.count > 1 ? "s" : ""} using your YouArt balance. Your ${photo ? "photo and " : ""}scripts will be sent to YouArt.`
              : "Review your scripts and photo before generating. YouArt bills per second. Final charges may vary."}
          </p>
          {!valid && (
            <p className="error">
              Fill in the name, script and shots for each variation.
            </p>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {!connected ? (
            <button className="primary block" onClick={connect}>
              <Settings2 size={17} />
              Connect YouArt
            </button>
          ) : (
            <button
              className="primary block"
              onClick={(e) => {
                if (e.detail < 2) render();
              }}
              disabled={!valid || busy || !!photoError}
            >
              {busy ? (
                <>
                  <LoaderCircle className="spin" size={17} />
                  Submitting…
                </>
              ) : confirm ? (
                "Confirm & render · $" + total
              ) : (
                <>
                  Review cost <ArrowRight size={17} />
                </>
              )}
            </button>
          )}
          {confirm && !busy && (
            <button className="back" onClick={back}>
              Back to editing
            </button>
          )}
        </section>
      </div>
    </>
  );
}
export const pending = (j: Job) =>
  ["queued", "processing", "pending", "running"].includes(j.status);
export function Library({
  jobs,
  reload,
  remove,
  create,
  settings,
  connected,
}: {
  jobs: Job[];
  remove: (j: Job) => void;
  reload: (j: Job) => void;
  create: () => void;
  settings: () => void;
  connected: boolean;
}) {
  const [active, setActive] = useState(""),
    [deleting, setDeleting] = useState("");
  const item = jobs.find((j) => j.requestId === active);
  if (item)
    return (
      <div className="stack">
        <button className="textLink" onClick={() => setActive("")}>
          ← Back to videos
        </button>
        <h3>
          {item.name} · {item.script.title}
        </h3>
        {item.video ? (
          <>
            <video controls playsInline src={item.video} />
            <a
              href={item.video}
              className="textLink"
              target="_blank"
              rel="noreferrer"
              download
            >
              <Download size={16} />
              Open / download video
            </a>
          </>
        ) : (
          <p>{item.error || item.status}</p>
        )}
        <ScriptPanel script={item.script} />
      </div>
    );
  return jobs.length ? (
    <div className="stack">
      <p>
        Saved on this device. Download finished videos before their YouArt links
        expire.
      </p>
      {jobs.map((j) => (
        <div className="job" key={j.requestId}>
          <button className="jobMain" onClick={() => setActive(j.requestId)}>
            {j.video ? (
              <video preload="metadata" muted src={j.video} />
            ) : pending(j) ? (
              <LoaderCircle className="spin" />
            ) : (
              <Film />
            )}
            <span>
              <strong>{j.name}</strong>
              <span>
                {j.script.title} · {j.options.duration}s · {j.status}
              </span>
              {j.error && <small className="error">{j.error}</small>}
            </span>
          </button>
          {pending(j) && (
            <button
              className="icon"
              title="Refresh status"
              onClick={() => (connected ? reload(j) : settings())}
            >
              <RefreshCw size={17} />
            </button>
          )}
          {deleting === j.requestId ? (
            <button className="error" onClick={() => remove(j)}>
              Remove locally?
            </button>
          ) : (
            <button
              className="icon"
              title="Remove from device"
              onClick={() => setDeleting(j.requestId)}
            >
              <X size={16} />
            </button>
          )}
        </div>
      ))}
    </div>
  ) : (
    <div className="empty">
      <Film size={34} />
      <h3>No videos yet</h3>
      <p>Your renders will appear here on this device.</p>
      <button className="primary" onClick={create}>
        Create a video <ArrowRight size={16} />
      </button>
    </div>
  );
}
