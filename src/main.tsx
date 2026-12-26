import { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Link2,
  LoaderCircle,
  Sparkles,
  X,
} from "lucide-react";
import "@fontsource-variable/geist";
import "./style.css";
import {
  publicUrl,
  exampleProducts,
  styles,
  localScripts,
  type Options,
  type Draft,
  type Job,
} from "./studio";
import {
  Header,
  Waves,
  Providers,
  OptionsRow,
  Samples,
  Gallery,
  Modal,
  CopyBtn,
  How,
} from "./ui";
import { api, initial, message, readJobs, referencePhoto } from "./api";
import { Settings, Review, Library, pending } from "./panels";
import { clips } from "./clips";

type View =
  "home" | "settings" | "review" | "library" | "clip" | "how" | "manual";
function App() {
  const [view, setView] = useState<View>("home");
  const [previous, setPrevious] = useState<View>("home");
  const [conn, setConn] = useState(initial);
  const [clip, setClip] = useState(clips[0]);
  const [url, setUrl] = useState("");
  const [o, setOptions] = useState<Options>({
    count: 1,
    ratio: "9:16",
    duration: 15,
  });
  const [style, setStyle] = useState("");
  const [enhanced, setEnhanced] = useState(false),
    [gpt, setGPT] = useState(false);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [rendering, setRendering] = useState(false);
  const [draft, setDraft] = useState<Draft>();
  const [manual, setManual] = useState(false);
  const [resume, setResume] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [renderError, setRenderError] = useState("");
  const [jobs, setJobs] = useState<Job[]>(readJobs);
  const [toast, setToast] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  const showSettings = () => {
    setPrevious(view);
    setView("settings");
  };
  function close() {
    if (rendering) return;
    if (view === "review") {
      setResume(true);
      setConfirm(false);
    }
    setView(view === "settings" ? previous : "home");
  }
  function start() {
    setView("home");
    window.scrollTo({ top: 0, behavior: "smooth" });
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  }
  useEffect(() => {
    api<typeof initial>("settings", initial)
      .then((r) => setConn((c) => ({ ...c, shared: r.shared })))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    try {
      localStorage.setItem("ugc.jobs", JSON.stringify(jobs));
    } catch {
      setToast(
        "Browser storage is full. Save your video links before leaving.",
      );
    }
  }, [jobs]);
  const activePolls = useRef(new Set<string>());
  async function reload(j: Job) {
    if (activePolls.current.has(j.id)) return;
    activePolls.current.add(j.id);
    try {
      const result = await api<Pick<Job, "status" | "video" | "error">>(
        "status",
        conn,
        { id: j.id },
      );
      setJobs((items) =>
        items.map((v) =>
          v.id === j.id ? { ...v, error: undefined, ...result } : v,
        ),
      );
    } catch (e) {
      setJobs((items) =>
        items.map((v) => (v.id === j.id ? { ...v, error: message(e) } : v)),
      );
    } finally {
      activePolls.current.delete(j.id);
    }
  }
  useEffect(() => {
    if (!conn.video || !jobs.some(pending)) return;
    const timer = setInterval(() => {
      if (!document.hidden)
        jobs
          .filter(
            (j) =>
              pending(j) && !j.error && Date.now() - j.created < 30 * 60 * 1000,
          )
          .forEach(reload);
    }, 5000);
    return () => clearInterval(timer);
  }, [jobs, conn]);
  function review(data: Draft) {
    setResume(false);
    setDraft(data);
    setConfirm(false);
    setRenderError("");
    setView("review");
  }
  function offline(product: Draft["product"], source: string) {
    review({
      product,
      source,
      scripts: localScripts(product, o, Math.max(0, styles.indexOf(style))),
      options: o,
      photo: product.images[0] || "",
    });
  }
  async function analyze() {
    if (busy) return;
    setError("");
    setManual(false);
    const link = publicUrl(url);
    if (!link) {
      setError("Enter a public product link, such as apple.com/airpods-max.");
      input.current?.focus();
      return;
    }
    if (
      resume &&
      draft?.product.url === link &&
      draft.options === o &&
      !enhanced &&
      !gpt
    ) {
      review(draft);
      return;
    }
    const sample = Object.values(exampleProducts).find((p) => p.url === link);
    if (sample) {
      offline(sample, "Sample product");
      return;
    }
    setBusy(true);
    try {
      const d = await api<Draft & { notice: string }>("analyze", conn, {
        url: link,
        options: o,
        style,
        enhanced,
        gpt,
      });
      review(d);
      setRenderError(d.notice);
    } catch (e) {
      setError(message(e));
      setManual(true);
    } finally {
      setBusy(false);
    }
  }
  async function render() {
    if (!draft || inFlight.current) return;
    if (!confirm) {
      setConfirm(true);
      return;
    }
    inFlight.current = true;
    setRendering(true);
    setRenderError("");
    try {
      const reference = draft.photo
        ? await referencePhoto(draft.photo, conn)
        : "";
      const created = Date.now();
      const batch = await Promise.all(
        draft.scripts.map(async (script) => {
          const requestId = crypto.randomUUID();
          const base = {
            requestId,
            created,
            options: draft.options,
            name: draft.product.name,
            script,
            id: "",
            status: "unconfirmed",
          };
          try {
            const result = await api<{ id: string; status: string }>(
              "render",
              conn,
              {
                requestId,
                options: draft.options,
                product: {
                  name: draft.product.name,
                  facts: draft.product.facts,
                },
                reference,
                script,
                confirm: true,
              },
            );
            return { ...base, ...result };
          } catch (e) {
            return {
              ...base,
              error: message(e) + " Check YouArt before trying again.",
            };
          }
        }),
      );
      setJobs((list) => [...batch, ...list]);
      setView("library");
      setConfirm(false);
      setResume(false);
    } catch (e) {
      setRenderError(message(e));
      setConfirm(false);
    } finally {
      inFlight.current = false;
      setRendering(false);
    }
  }
  const updateUrl = (value: string) => {
    setUrl(value);
    setError("");
    setManual(false);
  };
  return (
    <>
      <Header
        open={(v) => (v === "settings" ? showSettings() : setView(v))}
        jobCount={jobs.length}
      />
      <main>
        <section className="hero">
          <Waves />
          <div className="intro">
            <Providers />
            <h1>
              Turn product links
              <br />
              into <em>UGC videos</em>
            </h1>
            <p className="lead">
              Paste a product link. Get realistic videos, scripts, and social
              posts.
            </p>
          </div>
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              analyze();
            }}
          >
            <div className="inputLine">
              <Link2 className="linkIcon" size={23} strokeWidth={2} />
              <input
                ref={input}
                inputMode="url"
                aria-label="Product link"
                name="url"
                maxLength={2048}
                autoComplete="off"
                spellCheck={false}
                value={url}
                onChange={(e) => updateUrl(e.target.value)}
                disabled={busy}
                placeholder="Paste your product URL here…"
              />
              {url && !busy && (
                <button
                  type="button"
                  aria-label="Clear link"
                  onClick={() => {
                    updateUrl("");
                    input.current?.focus();
                  }}
                  className="icon"
                >
                  <X size={18} />
                </button>
              )}
            </div>
            {style && (
              <button
                type="button"
                className="styleTag"
                onClick={() => setStyle("")}
              >
                {style} <X size={13} />
              </button>
            )}
            {(conn.premium || conn.gpt) && (
              <div className="addons">
                {conn.premium && (
                  <label>
                    <input
                      type="checkbox"
                      checked={enhanced}
                      onChange={(e) => setEnhanced(e.target.checked)}
                    />
                    Paid Context.dev analysis
                  </label>
                )}
                {conn.gpt && (
                  <label>
                    <input
                      type="checkbox"
                      checked={gpt}
                      onChange={(e) => setGPT(e.target.checked)}
                    />
                    Paid GPT scripts
                  </label>
                )}
              </div>
            )}
            <div className="actions">
              <OptionsRow
                options={o}
                onChange={(next) => {
                  if (!busy) setOptions(next);
                }}
              />
              <button type="submit" className="primary create" disabled={busy}>
                {busy ? (
                  <>
                    <LoaderCircle className="spin" size={18} />
                    Analyzing…
                  </>
                ) : (
                  <>
                    <Sparkles size={18} fill="white" strokeWidth={1.6} />
                    Create {o.count === 1 ? "video" : "videos"}
                    <ArrowRight size={17} />
                  </>
                )}
              </button>
            </div>
          </form>
          <div className="under">
            {resume && draft && !busy && (
              <button className="resume textLink" onClick={() => review(draft)}>
                Resume draft · {draft.product.name} <ArrowRight size={15} />
              </button>
            )}
            {error ? (
              <div className="feedback" role="alert">
                {error}
                {manual && (
                  <button
                    type="button"
                    className="textLink"
                    onClick={() => setView("manual")}
                  >
                    Enter details
                  </button>
                )}
              </div>
            ) : null}
            {busy ? (
              <div className="analyzing" role="status">
                Reading your product page and finding photos…
              </div>
            ) : (
              <Samples
                onClick={(v) => {
                  updateUrl(v);
                  input.current?.focus();
                }}
              />
            )}
          </div>
        </section>
        <Gallery
          show={(c) => {
            setClip(c);
            setView("clip");
          }}
        />
      </main>
      <footer className="wrap">
        <span>© {new Date().getFullYear()} UGC Factory</span>
        <button onClick={() => setView("how")}>How it works</button>
        <button onClick={showSettings}>
          API settings <ArrowUpRight size={15} />
        </button>
      </footer>
      {view === "clip" && (
        <Modal wide title={clip.name} close={close}>
          <div className="clipView">
            <video
              src={"/clips/" + clip.id + ".mp4"}
              poster={"/clips/" + clip.id + ".webp"}
              playsInline
              controls
              autoPlay
              loop
            />
            <div className="stack">
              <div className="service">
                <h3>{clip.style}</h3>
                <span>9:16 · {clip.duration}s</span>
              </div>
              <h4>
                Sample script <CopyBtn text={clip.script} />
              </h4>
              <p className="quote">“{clip.script}”</p>
              <p>
                Silent stock footage from Pexels. Use this style to start your
                own script.
              </p>
              <button
                className="primary block"
                onClick={() => {
                  setResume(false);
                  setStyle(clip.style);
                  setOptions({ ...o, ratio: "9:16" });
                  start();
                }}
              >
                Use this style <ArrowRight size={17} />
              </button>
            </div>
          </div>
        </Modal>
      )}
      {view === "how" && (
        <Modal title="How it works" close={close}>
          <How back={start} />
        </Modal>
      )}
      {view === "manual" && (
        <Modal title="Add product details" close={close}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              offline(
                {
                  url: publicUrl(url),
                  name: String(data.get("name")).trim(),
                  facts: String(data.get("facts"))
                    .trim()
                    .split("\n")
                    .filter(Boolean)
                    .slice(0, 4),
                  images: [],
                },
                "Manual entry",
              );
            }}
          >
            <label>
              Product name
              <input required name="name" maxLength={100} />
            </label>
            <label>
              Key features
              <textarea
                required
                rows={4}
                name="facts"
                maxLength={560}
                placeholder="One short sentence per feature"
              />
            </label>
            <button className="primary">
              Create scripts <ArrowRight size={16} />
            </button>
          </form>
        </Modal>
      )}
      {view === "settings" && (
        <Modal title="API settings" close={close}>
          <Settings
            conn={conn}
            save={(next) => {
              setConn(next);
              setEnhanced(false);
              setGPT(false);
              close();
              setToast("Settings saved for this tab");
            }}
          />
        </Modal>
      )}
      {view === "library" && (
        <Modal title="My videos" close={close}>
          <Library
            jobs={jobs}
            remove={(job) => setJobs(jobs.filter((j) => j !== job))}
            reload={reload}
            create={start}
            settings={showSettings}
            connected={conn.video}
          />
        </Modal>
      )}
      {view === "review" && draft && (
        <Modal
          title={
            draft.options.count === 1
              ? "Review your video"
              : "Review your videos"
          }
          wide
          close={close}
        >
          <Review
            draft={draft}
            change={(d) => {
              setDraft(d);
              setConfirm(false);
            }}
            connected={conn.video}
            connect={showSettings}
            confirm={confirm}
            busy={rendering}
            render={render}
            error={renderError}
            back={() => setConfirm(false)}
          />
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={16} />
          {toast}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
