export const durations = [10, 15, 20, 30];
export const ratios = ["9:16", "16:9", "1:1"];
export const counts = [1, 2, 3, 4, 5, 6];
export const styles = [
  "Creator demo",
  "First look",
  "Daily routine",
  "Close-up",
  "Quick guide",
  "POV",
];
export type Options = { count: number; duration: number; ratio: string };
export type Product = {
  name: string;
  url: string;
  facts: string[];
  images: string[];
  price?: string;
};
export type Script = {
  title: string;
  speech: string;
  shots: string;
  post: string;
};
export type Draft = {
  product: Product;
  scripts: Script[];
  options: Options;
  source: string;
  photo: string;
};
export type Job = {
  id: string;
  name: string;
  created: number;
  script: Script;
  options: Options;
  status: string;
  video?: string;
  error?: string;
  requestId: string;
};
export const validOptions = (o: Options) =>
  o &&
  durations.includes(o.duration) &&
  ratios.includes(o.ratio) &&
  counts.includes(o.count);
export function publicUrl(raw: string): string {
  try {
    const input = raw.trim();
    if (!input || input.length > 2048 || /\s/.test(input)) return "";
    const u = new URL(/^[a-z]+:/i.test(input) ? input : "https://" + input);
    if (
      !["https:", "http:"].includes(u.protocol) ||
      u.username ||
      u.password ||
      u.port
    )
      return "";
    const h = u.hostname;
    if (
      !/^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}$/i.test(h) ||
      /(?:^|\.)(localhost|local|arpa|internal|onion|home|test|invalid|example|lan)$/.test(
        h,
      )
    )
      return "";
    u.hash = "";
    return u.href;
  } catch {
    return "";
  }
}
export const exampleProducts: Record<string, Product> = {
  apple: {
    name: "AirPods Max 2",
    url: "https://www.apple.com/airpods-max/",
    images: ["/products/apple.webp"],
    facts: [
      "Over-ear headphones with active noise cancellation.",
      "Five colors, including blue and midnight.",
      "The Digital Crown controls the volume.",
    ],
  },
  vanilla: {
    name: "Rhode Peptide Lip Treatment",
    url: "https://www.rhodeskin.com/products/peptide-lip-treatment-rhode-vanilla",
    images: ["/products/vanilla.webp"],
    facts: [
      "A vanilla-scented lip treatment with a glossy finish.",
      "The compact squeeze tube fits in a pocket.",
      "Use it alone or layer it over lip color.",
    ],
  },
  nike: {
    name: "Nike Air Force 1 ’07",
    url: "https://www.nike.com/t/air-force-1-07-mens-shoes-jBrhbr/CW2288-111",
    images: ["/products/nike.webp"],
    facts: [
      "A low-cut silhouette in all white.",
      "The perforated leather toe box adds ventilation.",
      "Nike Air cushioning sits inside the sole.",
    ],
  },
};
const shots = [
  "Start in selfie mode with the product in hand. Cut to a clear demonstration, then back to the creator.",
  "Show the packaging in natural light. Open it in one continuous take and turn the product toward the camera.",
  "Follow an adult creator through a realistic morning. Show the moment they reach for the product and how they use it.",
  "Use a tight handheld detail shot. Slowly change the angle to catch texture and finish, then show the product at full scale.",
  "Show the product from above. Demonstrate one useful feature in two clear steps, then show the result.",
  "Film from the creator’s point of view. Pick up the product, show the main feature in use and end with a close look.",
];
export function cleanText(s: unknown, n = 200) {
  return typeof s === "string"
    ? s
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, n)
    : "";
}
export function localScripts(
  p: Product,
  options: Options,
  offset = 0,
): Script[] {
  const name = p.name.split(/[|–—]/)[0].trim().split(" ").slice(0, 8).join(" ");
  const openers = [
    `Here’s how the ${name} works.`,
    `Let’s take a first look at ${name}.`,
    `Where does ${name} fit into a morning routine?`,
    `Take a closer look at ${name}.`,
    `Considering ${name}? Start here.`,
    `Imagine picking up ${name} for the first time.`,
  ];
  const endings = [
    "See the details at the link.",
    "Would you try it?",
    "How would you use it?",
    "Which detail caught your eye?",
    "Save this for your shortlist.",
    "Take a look for yourself.",
  ];
  const lines = p.facts
    .flatMap((f) => f.split(/(?<=[.!?])\s+/))
    .filter(Boolean)
    .map((s) => s.replace(/[.?!]+$/, "") + ".");
  return Array.from({ length: options.count }, (_, i) => {
    const k = (i + offset) % styles.length;
    const pivot = k % Math.max(lines.length, 1);
    const ordered = lines.slice(pivot).concat(lines.slice(0, pivot));
    const body = [openers[k]];
    let left =
      options.duration * 2.65 -
      (openers[k] + " " + endings[k]).split(" ").length;
    for (const line of ordered) {
      const words = line.split(" ");
      if (words.length <= left) {
        body.push(line);
        left -= words.length;
      } else if (body.length === 1 && left > 5) {
        const first = line.split(/[,;:] /)[0];
        if (first.split(" ").length <= left)
          body.push(first.replace(/[.]+$/, "") + ".");
      }
    }
    if (body.length === 1)
      body.push(
        [
          "Watch it in action.",
          "Here’s what it looks like up close.",
          "See how it works.",
          "Look at the details.",
          "Here’s a quick demo.",
          "Here it is in use.",
        ][k],
      );
    body.push(endings[k]);
    return {
      title: styles[k],
      speech: body.join(" "),
      shots: shots[k],
      post:
        (body.join(" ").length > 248
          ? [body[0], body[1], endings[k]].join(" ").slice(0, 249)
          : body.join(" ")) +
        "\n\n" +
        p.url,
    };
  });
}
export function musePrompt(
  p: Pick<Product, "name" | "facts">,
  s: Script,
  o: Options,
  hasPhoto: boolean,
) {
  return [
    `Film a realistic ${o.duration}-second ${o.ratio} creator video. Style: ${s.title}. Natural phone-camera movement, soft daylight, believable skin texture, realistic hands and physics.`,
    hasPhoto
      ? "Use @Image1 only as the product reference. Preserve exact package, color, branding, shape and scale throughout. Show one consistent product."
      : "Keep the product visually consistent.",
    "Product: " + p.name + ". Details for visual context: " + p.facts.join(" "),
    s.shots,
    "Use an original adult creator. Record natural, perfectly synchronized speech or voiceover, with room tone, no music, no superimposed text or watermark. Say exactly these words once, with natural pauses: " +
      JSON.stringify(s.speech),
  ].join("\n");
}
