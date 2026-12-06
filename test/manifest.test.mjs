import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

test("module.json has the Trapwright identity", () => {
  assert.equal(manifest.id, "trapwright");
  assert.equal(manifest.title, "Trapwright");
  assert.equal(manifest.license, "LICENSE");
  assert.deepEqual(manifest.authors, [{ name: "Cody Green", url: "https://github.com/codyjgreen" }]);
});

test("module.json targets Foundry v14 and dnd5e 6.1 or newer", () => {
  assert.equal(manifest.compatibility.minimum, "14");
  assert.match(manifest.compatibility.verified, /^14\./);
  const dnd5e = manifest.relationships.systems.find(system => system.id === "dnd5e");
  assert.ok(dnd5e, "dnd5e is listed under relationships.systems");
  assert.equal(dnd5e.compatibility.minimum, "6.1.0");
});

test("module.json declares the trap Region behavior subtype", () => {
  assert.deepEqual(manifest.documentTypes.RegionBehavior, { trap: {} });
});

test("every file named in module.json exists", () => {
  const files = [...manifest.esmodules, ...manifest.languages.map(language => language.path), manifest.license];
  for (const file of files) assert.ok(fs.existsSync(path.join(root, file)), `${file} exists`);
});

test("release URLs point at the GitHub repo and match the version", () => {
  assert.equal(manifest.url, "https://github.com/codyjgreen/trapwright");
  assert.equal(manifest.manifest, "https://github.com/codyjgreen/trapwright/releases/latest/download/module.json");
  assert.equal(manifest.download, `https://github.com/codyjgreen/trapwright/releases/download/v${manifest.version}/module.zip`);
});

test("package.json version matches module.json", () => {
  assert.equal(pkg.version, manifest.version);
  assert.equal(pkg.license, "MIT");
});
