export type Fact = {
  id: string;
  attribute: string;
  subject: string;
  op: string;
  value: string;
  unit: string;
  version: string;
  anchor: string;
  quote: string;
  clause: string;
  actor: string;
  verdict: string | null;
  reviewer: string | null;
};
const scales: Record<string, [string, bigint]> = {
  mm: ["length", 1n],
  cm: ["length", 10n],
  m: ["length", 1000n],
  Pa: ["pressure", 1n],
  kPa: ["pressure", 1000n],
  MPa: ["pressure", 1000000n],
  bar: ["pressure", 100000n],
  g: ["mass", 1n],
  kg: ["mass", 1000n],
  W: ["power", 1n],
  kW: ["power", 1000n],
  "%": ["percent", 1n],
  pcs: ["count", 1n],
  "°C": ["temperature", 1n],
};
export const units = ["text", ...Object.keys(scales)];
function decimal(value: string) {
  const raw = value
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
    .replace("٫", ".");
  if (!/^[+-]?\d{1,24}(?:\.\d{1,12})?$/.test(raw)) return null;
  const [whole, fraction = ""] = raw.split(".");
  return BigInt(whole + fraction.padEnd(12, "0"));
}
export function validValue(value: string, unit: string, op: string) {
  return (
    !!value &&
    value.length <= 160 &&
    (unit === "text"
      ? op === "="
      : Object.hasOwn(scales, unit) &&
        decimal(value) !== null &&
        ["=", ">=", "<=", ">", "<"].includes(op))
  );
}
export function compare(req: Fact, claims: Fact[]) {
  if (req.verdict !== "verified") return "unverified";
  const relevant = claims.filter(
    (c) =>
      c.subject && c.attribute === req.attribute && c.verdict !== "rejected",
  );
  if (!relevant.length) return "missing";
  if (relevant.some((c) => c.verdict !== "verified")) return "unverified";
  if (
    !validValue(req.value, req.unit, req.op) ||
    relevant.some((c) => !validValue(c.value, c.unit, c.op))
  )
    return "indeterminate";
  if (req.unit === "text") {
    if (relevant.some((c) => c.unit !== "text")) return "indeterminate";
    if (new Set(relevant.map((c) => c.value)).size > 1) return "conflict";
    return relevant[0].value === req.value ? "match" : "mismatch";
  }
  if (relevant.some((c) => scales[c.unit]?.[0] !== scales[req.unit][0]))
    return "indeterminate";
  const values = new Set(
    relevant.map((c) => decimal(c.value)! * scales[c.unit][1]),
  );
  if (values.size > 1) return "conflict";
  const [a] = values,
    b = decimal(req.value)! * scales[req.unit][1];
  const result = (
    {
      "=": a === b,
      ">=": a >= b,
      "<=": a <= b,
      ">": a > b,
      "<": a < b,
    } as Record<string, boolean>
  )[req.op];
  return result ? "match" : "mismatch";
}
export function matrix(facts: Fact[], subject: string) {
  const claims = facts.filter((f) => f.subject === subject && !!subject);
  return facts
    .filter((f) => !f.subject && f.verdict !== "rejected")
    .map((req) => ({
      req,
      result: compare(req, claims),
      claims: claims.filter(
        (c) => c.attribute === req.attribute && c.verdict !== "rejected",
      ),
    }));
}

// Candidate recognition never writes a fact or changes verification state.
export function suggestions(text: string) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.length > 240) continue;
    const m = line
      .trim()
      .match(
        /^([\p{L}][\p{L} \d_-]{0,60}?)\s*(>=|<=|=|>|<|:|≥|≤|minimum|maximum|على الأقل|على الأكثر)\s*([-+]?[\d٠-٩]+(?:[.٫][\d٠-٩]+)?)\s*([a-zA-Z°%]+)$/u,
      );
    if (!m) continue;
    const [, attribute, raw, value, unit] = m;
    const op = ["≥", "minimum", "على الأقل"].includes(raw)
      ? ">="
      : ["≤", "maximum", "على الأكثر"].includes(raw)
        ? "<="
        : raw === ":"
          ? "="
          : raw;
    if (validValue(value, unit, op))
      rows.push({ attribute, op, value, unit, quote: m[0] });
    if (rows.length === 20) break;
  }
  return rows;
}
export function supported(quote: string, value: string, unit: string) {
  if (unit === "text") return quote.includes(value);
  if (!validValue(value, unit, "=")) return false;
  // Reject partial digit and unit matches, including "1 m" inside "11 mm".
  const number = value.replaceAll(".", "\\.").replaceAll("+", "\\+");
  return new RegExp(
    "(?:^|[^\\p{L}\\p{N}.,٫،+−-])" +
      number +
      "\\s*" +
      unit +
      "(?![\\p{L}\\p{N}/²³])",
    "u",
  ).test(quote);
}
