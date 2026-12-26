import { useState, useRef, useEffect, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Check,
  Clock3,
  Copy,
  FolderClosed,
  Layers,
  Menu,
  Play,
  Settings2,
  X,
  Smartphone,
  Monitor,
  Square,
  ExternalLink,
  type LucideIcon,
} from "lucide-react";
import { clips, type Clip } from "./clips";
import {
  counts,
  durations,
  ratios,
  type Options,
  exampleProducts,
} from "./studio";

export function Header({
  open,
  jobCount,
}: {
  open: (view: "library" | "settings" | "how") => void;
  jobCount: number;
}) {
  const [menu, setMenu] = useState(false);
  return (
    <header id="create">
      <div className="wrap nav">
        <a className="brand" href="#create">
          <img width="38" height="38" src="/mark.svg" alt="" />
          UGC Factory
        </a>
        <nav className={menu ? "visible" : ""} onClick={() => setMenu(false)}>
          <a href="#create" className="active">
            Create
          </a>
          <a href="#examples">Examples</a>
          <button onClick={() => open("how")}>How it works</button>
        </nav>
        <div className="navRight">
          <button
            title="API settings"
            className="icon settings"
            aria-label="API settings"
            onClick={() => open("settings")}
          >
            <Settings2 size={19} />
          </button>
          <button className="libraryBtn" onClick={() => open("library")}>
            <FolderClosed size={17} />
            My videos{jobCount > 0 && <span>{jobCount}</span>}
          </button>
          <button
            aria-label="Toggle menu"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
            className="icon hamburger"
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}

export function Waves() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext("2d")!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0,
      last = 0,
      w = 0,
      h = 0,
      visible = true;
    function paint(t: number) {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#275eff";
      const step = w < 900 ? 9 : 11;
      const width = Math.max(65, Math.min(w * 0.3, (w - 650) / 2 + 56));
      const phase = t * 0.00045;
      for (let x = 0; x < width; x += step) {
        const u = x / width;
        const amp = Math.sin(phase + u * 4) * 0.024;
        const base = 0.49 + amp - 0.185 * Math.sin(u * 4.4 + 0.42);
        const center2 = 0.51 - 0.13 * Math.cos(3.7 * u + 1.1 + amp * 4);
        for (let y = 0; y < h; y += step) {
          const v = y / h;
          const noise = (Math.sin(x * 18.7 + y * 24.2) * 43758.5) % 1;
          const f = (d: number, sd: number) => Math.exp((-d * d) / (sd * sd));
          const field =
            0.95 * f(v - base, 0.09 + 0.04 * Math.sin(u * 7)) +
            0.52 * f(v - center2, 0.12) +
            0.22 * f(v - 0.49, 0.31);
          const intensity =
            Math.max(0, (field + noise * 0.15) * Math.pow(1 - u, 1.25)) *
            Math.min(1, (h - y) / 90, y / 90);
          if (intensity < 0.03) continue;
          const size = Math.round(1.4 + Math.min(1, intensity) * 5.7);
          ctx.globalAlpha = Math.min(0.96, intensity * 0.94);
          const top = Math.floor(y - size / 2);
          ctx.fillRect(x - size / 2, top, size, size);
          ctx.fillRect(w - x - size / 2, h - top - size, size, size);
        }
      }
      ctx.globalAlpha = 1;
    }
    function tick(t: number) {
      if (t - last > 65 && visible && !document.hidden) {
        paint(t);
        last = t;
      }
      if (!motion.matches && visible) frame = requestAnimationFrame(tick);
    }
    function resize() {
      const scale = Math.min(devicePixelRatio, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * scale;
      canvas.height = h * scale;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      paint(0);
    }
    function restart() {
      cancelAnimationFrame(frame);
      resize();
      if (!motion.matches && visible) frame = requestAnimationFrame(tick);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      restart();
    });
    io.observe(canvas);
    motion.addEventListener("change", restart);
    restart();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      io.disconnect();
      motion.removeEventListener("change", restart);
    };
  }, []);
  return <canvas className="waves" ref={ref} aria-hidden="true" />;
}
export function Providers() {
  return (
    <div className="providers">
      Powered by
      <a href="https://context.dev" target="_blank" rel="noreferrer">
        <svg viewBox="0 0 24 18" width="21" height="17" fill="#265bff">
          <path d="M7 1h16v15h-6a7 7 0 0 0-10-8Z" />
          <circle cx="5" cy="12.6" r="4.8" />
        </svg>
        Context.dev
      </a>
      <span>+</span>
      <a
        href="https://youart.ai/api/models/muse-video-2"
        target="_blank"
        rel="noreferrer"
      >
        <img src="/youart.svg" width="17" height="17" alt="" />
        YouArt
      </a>
    </div>
  );
}

function Picker({
  label,
  value,
  choices,
  format,
  icon: Icon,
  select,
}: {
  label: string;
  value: string | number;
  choices: (string | number)[];
  format: (v: string | number) => string;
  icon: LucideIcon;
  select: (v: string | number) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
    };
  }, []);
  return (
    <div
      className="picker"
      ref={wrap}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setOpen(false);
          wrap.current?.querySelector("button")?.focus();
        }
      }}
    >
      <button
        type="button"
        className="pick"
        title={label}
        aria-label={label + ", " + format(value)}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon size={16} />
        {format(value)}
        <ChevronDown size={14} />
      </button>
      {open && (
        <div className="choices">
          <span>{label}</span>
          {choices.map((v) => (
            <button
              type="button"
              key={v}
              onClick={() => {
                select(v);
                setOpen(false);
                wrap.current?.querySelector("button")?.focus();
              }}
            >
              {format(v)}
              {v === value && <Check size={15} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export function OptionsRow({
  options,
  onChange,
}: {
  options: Options;
  onChange: (o: Options) => void;
}) {
  return (
    <div className="options">
      <Picker
        label="How many videos?"
        icon={Layers}
        value={options.count}
        choices={counts}
        format={(v) => v + " video" + (v === 1 ? "" : "s")}
        select={(v) => onChange({ ...options, count: +v })}
      />
      <Picker
        label="Aspect ratio"
        icon={
          options.ratio === "9:16"
            ? Smartphone
            : options.ratio === "1:1"
              ? Square
              : Monitor
        }
        value={options.ratio}
        choices={ratios}
        format={String}
        select={(v) => onChange({ ...options, ratio: String(v) })}
      />
      <Picker
        label="Duration"
        icon={Clock3}
        value={options.duration}
        choices={durations}
        format={(v) => v + "s"}
        select={(v) => onChange({ ...options, duration: +v })}
      />
    </div>
  );
}

export function Samples({ onClick }: { onClick: (url: string) => void }) {
  return (
    <div className="samples">
      <span>Try an example</span>
      <button onClick={() => onClick(exampleProducts.apple.url)}>
        <svg width="15" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path d="M17.05 12.54c.03 3.59 3.15 4.78 3.19 4.79-.03.09-.5 1.72-1.64 3.4-.99 1.45-2.02 2.9-3.65 2.93-1.6.03-2.12-.95-3.95-.95s-2.41.92-3.92.98c-1.58.06-2.78-1.58-3.78-3.02C1.26 17.71-.3 12.3 1.8 8.66c1.04-1.81 2.9-2.96 4.92-2.99 1.54-.03 2.99 1.03 3.94 1.03.95 0 2.72-1.27 4.57-1.08.77.03 2.96.31 4.37 2.38-.11.07-2.6 1.51-2.55 4.54ZM14.06 3.7C14.9 2.69 15.47 1.29 15.32 0c-1.21.05-2.68.81-3.55 1.83-.78.91-1.47 2.35-1.29 3.62 1.35.1 2.73-.68 3.58-1.75Z" />
        </svg>
        AirPods Max
      </button>
      <button onClick={() => onClick(exampleProducts.nike.url)}>
        <svg width="21" height="14" viewBox="0 0 24 12" fill="currentColor">
          <path d="M24 1.3 6.8 8.9C2.9 10.8 1 10.5.2 8.6c-.6-1.5.5-4.1 3-6.7C1.6 5.4 3.8 6.8 6.9 6z" />
        </svg>
        Nike
      </button>
      <button onClick={() => onClick(exampleProducts.vanilla.url)}>
        <b>rhode</b>
      </button>
    </div>
  );
}

export function Gallery({ show }: { show: (c: Clip) => void }) {
  const track = useRef<HTMLDivElement>(null);
  function scroll(d: number) {
    const el = track.current!;
    const step =
      el.children[1].getBoundingClientRect().left -
      el.children[0].getBoundingClientRect().left;
    let next = el.scrollLeft + d * step;
    if (d < 0 && el.scrollLeft <= 2) next = el.scrollWidth;
    if (d > 0 && el.scrollLeft + el.clientWidth >= el.scrollWidth - 2) next = 0;
    el.scrollTo({
      left: next,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  return (
    <section id="examples" className="wrap examples">
      <div className="sectionTop">
        <h2>Video examples</h2>
        <div className="directions">
          <button aria-label="Previous examples" onClick={() => scroll(-1)}>
            <ArrowLeft size={18} />
          </button>
          <button aria-label="Next examples" onClick={() => scroll(1)}>
            <ArrowRight size={18} />
          </button>
        </div>
      </div>
      <div className="track" ref={track}>
        {clips.map((c) => (
          <button
            className="clip"
            aria-label={"Play " + c.name + " example"}
            key={c.id}
            onClick={() => show(c)}
          >
            <img
              src={"/clips/" + c.id + ".webp"}
              alt={c.name}
              loading={clips.indexOf(c) > 5 ? "lazy" : "eager"}
            />
            <span className="play">
              <Play size={14} strokeWidth={1.7} fill="white" />
            </span>
            <span className="clipCaption">
              {c.style}
              <time>0:{String(c.duration).padStart(2, "0")}</time>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function Modal({
  children,
  close,
  title,
  wide = false,
}: {
  children: ReactNode;
  close: () => void;
  title: string;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      d.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className={wide ? "wide" : ""}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="modalBody">
        <div className="modalHead">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function CopyBtn({ text }: { text: string }) {
  const [done, set] = useState(false);
  return (
    <button
      className="copy"
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          set(true);
          setTimeout(() => set(false), 1700);
        } catch {
          window.prompt("Copy text", text);
        }
      }}
    >
      {done ? <Check size={14} /> : <Copy size={14} />}
      {done ? "Copied" : "Copy"}
    </button>
  );
}
export function How({ back }: { back: () => void }) {
  return (
    <div className="how">
      {[
        [
          "Paste a product link",
          "Use a public product page. Context.dev reads its details and looks for product photos. The sample links use saved details and cost nothing.",
        ],
        [
          "Choose your videos",
          "Pick 1–6 variations, an aspect ratio and a length. Review the selected photo, script, shot list and X post for every video.",
        ],
        [
          "Confirm and render",
          "Connect a YouArt API key in Settings. Confirm the estimated cost to render with Muse Video 2. Download completed clips from My videos.",
        ],
      ].map(([title, body], i) => (
        <section key={title}>
          <span>{i + 1}</span>
          <div>
            <h3>{title}</h3>
            <p>{body}</p>
          </div>
        </section>
      ))}
      <a
        className="textLink"
        href="https://youart.ai/api/models/muse-video-2"
        rel="noreferrer"
        target="_blank"
      >
        Muse Video 2 pricing <ExternalLink size={14} />
      </a>
      <button className="primary block" onClick={back}>
        Start creating <ArrowRight size={17} />
      </button>
    </div>
  );
}
