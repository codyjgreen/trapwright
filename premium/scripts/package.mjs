// Builds dist/module.zip + dist/module.json for a GitHub release (manifest-URL install).
//
//   npm run package                          → release URLs from module.json
//   npm run package -- owner/repo            → release URLs for another repo
//   npm run package -- --base-url http://192.168.0.27:8765
//                                             → points the manifest at a local folder (serve dist/ and install
//                                               from <base-url>/module.json on a test server)
//   --asset-prefix premium-                  → names the files premium-module.json / premium-module.zip, so they can
//                                               share a GitHub release with the free module
//
// Needs the `zip` command.
import fs from "node:fs";
import { execFileSync } from "node:child_process";

const args = process.argv.slice(2);
const baseUrl = args.includes("--base-url") ? args[args.indexOf("--base-url") + 1] : null;
const prefix = args.includes("--asset-prefix") ? args[args.indexOf("--asset-prefix") + 1] : "";
const repo = args.find(arg => !arg.startsWith("--") && !/^https?:\/\//.test(arg) && arg !== baseUrl && arg !== prefix);

const manifest = JSON.parse(fs.readFileSync("module.json", "utf8"));
const repoSlug = repo ?? manifest.url?.match(/github\.com\/([^/]+\/[^/]+)/)?.[1];
if ( !repoSlug && !baseUrl ) throw new Error("Pass owner/repo or --base-url; module.json has no GitHub url.");

if ( baseUrl ) {
  manifest.manifest = `${baseUrl}/${prefix}module.json`;
  manifest.download = `${baseUrl}/${prefix}module.zip`;
} else {
  manifest.url = `https://github.com/${repoSlug}`;
  manifest.manifest = `https://github.com/${repoSlug}/releases/latest/download/${prefix}module.json`;
  manifest.download = `https://github.com/${repoSlug}/releases/download/v${manifest.version}/${prefix}module.zip`;
}

// Everything that ships inside the module. Dev-only files (tests, scripts, CI) stay out.
// The first two are always required; the rest join the package as milestones add them.
const REQUIRED = ["module.json", "LICENSE"];
const OPTIONAL = ["README.md", "CHANGELOG.md", "CREDITS.md",
  "src", "lang", "styles", "templates", "presets", "packs", "assets"];
const missing = REQUIRED.filter(file => !fs.existsSync(file));
if ( missing.length ) throw new Error(`Missing files: ${missing.join(", ")}`);

const folder = `dist/${manifest.id}`;
fs.rmSync("dist", { recursive: true, force: true });
fs.mkdirSync(folder, { recursive: true });
for ( const file of [...REQUIRED, ...OPTIONAL] ) {
  if ( fs.existsSync(file) ) fs.cpSync(file, `${folder}/${file}`, { recursive: true });
}
fs.writeFileSync(`${folder}/module.json`, JSON.stringify(manifest, null, 2) + "\n");
fs.copyFileSync(`${folder}/module.json`, `dist/${prefix}module.json`);
execFileSync("zip", ["-qr", `../${prefix}module.zip`, "."], { cwd: folder });

const where = baseUrl ? `for ${baseUrl}` : `for ${repoSlug}`;
console.log(`dist/${prefix}module.zip + dist/${prefix}module.json (v${manifest.version}) ${where}`);
