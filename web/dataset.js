import { numericColumn, parseCsv, summary } from "./stats.js";

/** A single line of numbers or a whitespace list is a single series.
 * Keep structured CSV/TSV intact, including a leading empty cell. */
export function readData(text, paste = false) {
  const source = text.replace(/^\uFEFF/, "");
  if (!source.trim()) throw new Error("Select a file or paste some numbers first.");
  const parts = source
    .trim()
    .split(/[\s,;]+/)
    .filter(Boolean);
  const list = (paste && !/[\r\n]/.test(source.trim())) || !/[,;\t]/.test(source);
  const data =
    list && parts.every((v) => v && Number.isFinite(Number(v)))
      ? parseCsv("Value\n" + parts.join("\n"))
      : parseCsv(source);
  if (!data.numericColumns.length)
    throw new Error("No numeric columns found. Check the file or paste.");
  return data;
}

/** Never compact X and Y separately before aligning observations. Independent
 * samples use all available values. Outlier fences use original X units. */
export function selectRows(data, xName, yName, drop = false, log = false) {
  const raw = summary(numericColumn(data.columns, xName));
  const x = [],
    y = [],
    pairedX = [],
    pairedY = [],
    ids = [];
  const records = data.rows.map((row, i) => {
    const a = row[xName],
      b = row[yName];
    const record = { id: i + 1, status: "Included", row };
    if (Number.isFinite(b)) y.push(b);
    if (!Number.isFinite(a)) record.status = "Missing X";
    else if (drop && (a < raw.fenceLow || a > raw.fenceHigh)) record.status = "Outlier";
    else if (log && a <= 0) record.status = "X ≤ 0";
    else {
      record.x = log ? Math.log10(a) : a;
      x.push(record.x);
      if (Number.isFinite(b)) {
        pairedX.push(record.x);
        pairedY.push(b);
        ids.push(record.id);
      } else if (yName) record.status = "Missing Y";
    }
    return record;
  });
  return { x, y, pairedX, pairedY, ids, records, raw };
}

export function workingCsv({ records }, paired) {
  const rows = [paired ? "row,x,y" : "row,x"];
  for (const { id, x, status, row } of records) {
    if (!Number.isFinite(x) || (paired && status !== "Included")) continue;
    rows.push(paired ? [id, x, row[paired]].join(",") : [id, x].join(","));
  }
  return rows.join("\r\n") + "\r\n";
}
