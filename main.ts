// NEON DASH — entry program for make.fun's "The agent builds a game from one prompt" bounty.
//
// The entry itself is the post on X: the agent built a tiny browser game from one prompt,
// filmed the prompt, the coding and the gameplay, and the video ends with make.fun's
// referral end card. This program's whole job is to hand the gate the post's address:
// it copies POST.json from the repository root into the output directory, where the gate
// reads it, and stamps a small manifest beside it so a reviewer can see exactly which
// post file was handed in (the manifest's hash is over POST.json's bytes, nothing else).
//
// Standard library only. No network, no clock, no files outside the repository: two runs
// on the same repository write the same bytes.
//
// Outside the grader's container, MAKEFUN_BOT_DIR and MAKEFUN_OUTPUT_DIR stand in for
// /bot and /output:
//   mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const postPath = join(BOT_DIR, 'POST.json');

let postBytes: Buffer;
try {
  postBytes = readFileSync(postPath);
} catch (err) {
  console.error(`POST.json could not be read from ${BOT_DIR}: ${(err as Error).message}`);
  process.exit(1);
}

// The post's address must parse before anything is handed in: a malformed POST.json
// would only be refused by the gate later, so fail here, loudly, instead.
let post: { url?: unknown };
try {
  post = JSON.parse(postBytes.toString('utf8')) as { url?: unknown };
} catch {
  console.error('POST.json is not valid JSON.');
  process.exit(1);
}
if (typeof post.url !== 'string' || !/^https:\/\/(x|twitter)\.com\/[^/]+\/status\/\d+$/.test(post.url)) {
  console.error(`POST.json does not name an X post address: ${String(post.url)}`);
  process.exit(1);
}

mkdirSync(OUTPUT_DIR, { recursive: true });
copyFileSync(postPath, join(OUTPUT_DIR, 'POST.json'));

// Build stamp: the sha256 of the exact POST.json bytes handed in, and the address itself.
// Deterministic by construction — the same repository always stamps the same manifest.
const stamp = {
  program: 'neon-dash-entry',
  post_url: post.url,
  post_json_sha256: createHash('sha256').update(postBytes).digest('hex'),
};
writeFileSync(join(OUTPUT_DIR, 'manifest.json'), JSON.stringify(stamp, null, 2) + '\n');
