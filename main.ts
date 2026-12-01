// main.ts — NEON DASH entry hand-off for the make.fun bounty
// "The agent builds a game from one prompt".
//
// What this program is for
// ------------------------
// The actual entry in that bounty is a post on X: an AI agent was given a
// single prompt, wrote a small browser game (NEON DASH) from it, and filmed
// the prompt, the coding and the gameplay. The film ends with make.fun's
// referral end card. The grader, however, needs the address of that post in
// a machine-readable place, and that is all this program does:
//
//   1. It loads POST.json from the bot directory. POST.json is a tiny JSON
//      document of the form { "url": "https://x.com/<user>/status/<id>" }.
//   2. It copies those bytes, unchanged, to a file also named POST.json in
//      the output directory, where the grader picks the address up.
//   3. Next to the copy it drops a manifest, post-manifest.json, recording
//      the SHA-256 digest of the POST.json bytes. Anyone reviewing the run
//      can hash the delivered file and compare it against the manifest to
//      confirm exactly which post document was handed in.
//
// Guarantees
// ----------
// * Standard library only (node:fs, node:crypto, node:path).
// * Deterministic: the outputs depend only on the bytes of POST.json. The
//   program never reads the clock, never uses randomness and never touches
//   the network, so repeated runs over the same input produce identical
//   output files.
// * Nothing outside the two directories below is read or written.
//
// Locations can be overridden through the environment, which is how the
// program is exercised outside the grader's container:
//   MAKEFUN_BOT_DIR     directory holding POST.json  (default "/bot")
//   MAKEFUN_OUTPUT_DIR  directory receiving outputs  (default "/output")

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

const POST_FILENAME = "POST.json";
const MANIFEST_FILENAME = "post-manifest.json";

function abort(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

function run(): void {
  const botDir = process.env.MAKEFUN_BOT_DIR ?? "/bot";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

  const sourcePath = join(botDir, POST_FILENAME);

  let postBytes: Buffer;
  try {
    postBytes = readFileSync(sourcePath);
  } catch (err) {
    abort(`cannot read ${sourcePath}: ${(err as Error).message}`);
  }

  // Sanity-check the payload before handing it on: it must parse as JSON
  // and carry a non-empty string in its "url" field. The bytes themselves
  // are still copied verbatim below — this check never rewrites them.
  let parsed: unknown;
  try {
    parsed = JSON.parse(postBytes.toString("utf8"));
  } catch (err) {
    abort(`POST.json is not valid JSON: ${(err as Error).message}`);
  }
  const url = (parsed as { url?: unknown } | null)?.url;
  if (typeof url !== "string" || url.length === 0) {
    abort('POST.json must contain a non-empty string field "url"');
  }

  try {
    mkdirSync(outputDir, { recursive: true });
  } catch (err) {
    abort(`cannot create output directory ${outputDir}: ${(err as Error).message}`);
  }

  // Step 1: the byte-for-byte copy the grader reads.
  const deliveredPath = join(outputDir, POST_FILENAME);
  try {
    writeFileSync(deliveredPath, postBytes);
  } catch (err) {
    abort(`cannot write ${deliveredPath}: ${(err as Error).message}`);
  }

  // Step 2: the manifest, so the hand-off is auditable. Fields are kept in
  // a fixed order and no timestamps are included, preserving determinism.
  const digest = createHash("sha256").update(postBytes).digest("hex");
  const manifest = {
    file: POST_FILENAME,
    sha256: digest,
    bytes: postBytes.length,
    url,
  };
  const manifestPath = join(outputDir, MANIFEST_FILENAME);
  try {
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  } catch (err) {
    abort(`cannot write ${manifestPath}: ${(err as Error).message}`);
  }

  console.log(`delivered ${POST_FILENAME} (${postBytes.length} bytes, sha256 ${digest})`);
}

run();
