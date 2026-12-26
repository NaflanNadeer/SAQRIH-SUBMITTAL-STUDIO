import type { Rows } from "./jobs.ts";
export function columns(input: string) {
  const fields = input
    .toUpperCase()
    .split(",")
    .map((x) => x.trim());
  if (
    fields.length !== 3 ||
    new Set(fields).size !== 3 ||
    fields.some(
      (x) => !/^([A-Z]{1,2}|[A-W][A-Z]{2}|X[A-E][A-Z]|XF[A-D])$/.test(x),
    )
  )
    return null;
  return fields;
}
export function preview(rows: Rows, mapping = "A,B,C") {
  const fields = columns(mapping);
  if (!fields) return [];
  const [a, b, c] = fields;
  return rows
    .map(([anchor, line]) => {
      const cells = JSON.parse(line) as Record<string, string | null>;
      const n = anchor.split("#").at(-1);
      const item = cells[a + n]?.trim() ?? "",
        qty = cells[b + n]?.trim() ?? "",
        unit = cells[c + n]?.trim() ?? "";
      const errors = [];
      if (!item || item.length > 300) errors.push(a + n);
      if (!/^\d{1,16}(\.\d{1,8})?$/.test(qty) || Number(qty) <= 0)
        errors.push(b + n);
      if (!unit || unit.length > 30) errors.push(c + n);
      return { anchor, item, qty, unit, errors };
    })
    .filter((r) => !r.anchor.endsWith("#1"));
}
