import { parseCsv } from "./stats.js";
import { mixEngine } from "./mix-engine.js";

const { study, normalize } = mixEngine();
const required = ["segment", "a_total", "a_conversions", "b_total", "b_conversions"];
const decimal = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

function numeric(raw) {
  return decimal.test(raw) ? Number(raw) : NaN;
}

// Keep text such as "001" distinct from "1". A partial dataset would silently
// change the aggregate, so unlike the general X/Y views this parser fails closed.
export function readExperiment(text) {
  const csv = parseCsv(text, { preserveText: true, strictWidth: true });
  const names = csv.headers.map((name) =>
    name
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, "_"),
  );
  if (
    new Set(names).size !== names.length ||
    names.some((n) => / \(\d+\)$/.test(n.replaceAll("_", " ")))
  )
    throw new Error("Use distinct column names.");
  const byName = Object.fromEntries(names.map((key, i) => [key, csv.headers[i]]));
  const has = (key) => Object.hasOwn(byName, key);
  let groups = [],
    weights;
  if (required.every(has)) {
    groups = csv.rows.map((row) => ({
      segment: row[byName.segment],
      aTotal: numeric(row[byName.a_total]),
      aConversions: numeric(row[byName.a_conversions]),
      bTotal: numeric(row[byName.b_total]),
      bConversions: numeric(row[byName.b_conversions]),
    }));
    if (has("weight")) weights = normalize(csv.rows.map((row) => numeric(row[byName.weight])));
  } else if (["segment", "variant", "converted"].every(has)) {
    const counts = new Map();
    csv.rows.forEach((row, i) => {
      const segment = row[byName.segment],
        arm = row[byName.variant].toLowerCase(),
        flag = row[byName.converted];
      if (!segment || !["a", "b"].includes(arm) || !["0", "1"].includes(flag))
        throw new Error(
          "Data row " + (i + 1) + " needs a segment, variant A or B, and a 0 or 1 outcome.",
        );
      if (!counts.has(segment))
        counts.set(segment, { segment, aTotal: 0, aConversions: 0, bTotal: 0, bConversions: 0 });
      const group = counts.get(segment);
      group[arm + "Total"]++;
      group[arm + "Conversions"] += Number(flag);
    });
    groups = Array.from(counts.values());
  } else throw new Error("Check your column headers against the counts or visitor template.");
  const data = study(groups);
  return { data, weights: weights ?? data.weights.pooled };
}

// Quote every label and neutralize spreadsheet formulas. JSON retains exact text.
export function countsCsv(model, spreadsheet = true) {
  const records = [required.concat("weight").join(",")];
  for (const g of model.groups) {
    const label = (spreadsheet && /^[=+\-@]/.test(g.segment) ? "'" : "") + g.segment;
    const name = '"' + label.replaceAll('"', '""') + '"';
    records.push([name, g.aTotal, g.aConversions, g.bTotal, g.bConversions, g.weight].join(","));
  }
  return records.join("\r\n") + "\r\n";
}
