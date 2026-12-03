// Builds client/public/maps/us-states.json: one SVG path per state (50 + DC)
// in a 975×610 Albers USA frame, plus a label point for each. Source: the
// us-atlas package (Census Bureau cartographic boundaries, ISC license).
//
// Regenerate (needs the packages only while running):
//   cd <scratch dir> && npm i us-atlas@3.0.1 topojson-client@3.1.0 topojson-simplify@3.0.3
//   node script/us-map/generate.mjs <scratch dir>/node_modules
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const modules = process.argv[2];
if (!modules) throw new Error("usage: node generate.mjs <node_modules dir>");
const require = createRequire(path.join(modules, "noop.js"));
const topo = require("topojson-client");
const simp = require("topojson-simplify");
const atlas = JSON.parse(readFileSync(path.join(modules, "us-atlas/states-albers-10m.json"), "utf8"));

const CODES = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO",
  Connecticut: "CT", Delaware: "DE", "District of Columbia": "DC", Florida: "FL", Georgia: "GA",
  Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY",
  Louisiana: "LA", Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN",
  Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH",
  "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND",
  Ohio: "OH", Oklahoma: "OK", Oregon: "OR", Pennsylvania: "PA", "Rhode Island": "RI",
  "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT",
  Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY",
};

const simplified = simp.simplify(simp.presimplify(atlas), 0.25);
const fc = topo.feature(simplified, simplified.objects.states);
const r = (n) => Math.round(n * 10) / 10;

function ringArea(ring) {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return a / 2;
}
function ringCentroid(ring) {
  let x = 0, y = 0, a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    x += (ring[j][0] + ring[i][0]) * f; y += (ring[j][1] + ring[i][1]) * f; a += f;
  }
  return [r(x / (3 * a)), r(y / (3 * a))];
}

const states = [];
for (const f of fc.features) {
  const code = CODES[f.properties.name];
  if (!code) continue;
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  let d = "";
  let biggest = null;
  for (const poly of polys) {
    for (const ring of poly) {
      if (ring.length < 3) continue;
      d += "M" + ring.map(([x, y]) => `${r(x)},${r(y)}`).join("L") + "Z";
    }
    const outer = poly[0];
    if (outer && (!biggest || Math.abs(ringArea(outer)) > Math.abs(ringArea(biggest)))) biggest = outer;
  }
  states.push({ code, name: f.properties.name, d, label: biggest ? ringCentroid(biggest) : [0, 0] });
}
states.sort((a, b) => a.code.localeCompare(b.code));
const out = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../client/public/maps/us-states.json");
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ width: 975, height: 610, states }));
console.log(`wrote ${states.length} states → ${out}`);
