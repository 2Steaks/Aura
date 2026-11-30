/**
 * The soundscape tool (ADR 0024): `npm run soundscape -- <manifest.json> [--listen] [--seconds N]`.
 *
 * 1. Checks the Composition Manifest with the nature-soundscape-designer skill's checker (when
 *    the skill is installed; AURA_SOUNDSCAPE_SKILL points elsewhere).
 * 2. Compiles it into `src/engine/modes/soundscapes/<id>.aura.json`, the file the app plays,
 *    saying which layers play as which AURA source and what can't play yet.
 * 3. Renders it through AURA's own engine (`src/audition/soundscape-preview.test.ts`) to
 *    `renders/soundscape-<id>.wav`, levels it with its Mode (writing the gain that does it back
 *    into the manifest's `extensions.aura.gainDb`) and prints what it measures.
 * 4. With `--listen`, plays the render (macOS `afplay`).
 *
 * The app finds the compiled file by itself: `npm run dev`, then Menu → Soundscapes.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, relative } from 'node:path';
import { SOUNDSCAPE_ICON_NAMES } from '../../src/app/components/soundscape-icons.ts';
import { compileManifest, presetIdOf } from '../../src/engine/modes/soundscapes/compile.ts';

const ROOT = join(import.meta.dirname, '../..');
const OUT_DIR = join(ROOT, 'src/engine/modes/soundscapes');
const MAX_LEVELLING_PASSES = 2;
const SKILL =
  process.env.AURA_SOUNDSCAPE_SKILL ?? join(homedir(), '.claude/skills/nature-soundscape-designer');

/** Write JSON as the repo formats it, so a compile leaves `npm run lint` clean. */
function save(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
  spawnSync('npx', ['prettier', '--write', '--log-level=warn', path], {
    cwd: ROOT,
    stdio: 'inherit',
  });
}

function fail(message: string): never {
  console.error(`\n✗ ${message}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const manifestPath = args.find((each) => !each.startsWith('--'));
const listen = args.includes('--listen');
const secondsAt = args.indexOf('--seconds');
const seconds = secondsAt >= 0 ? Number(args[secondsAt + 1]) : 120;
if (!manifestPath) fail('usage: npm run soundscape -- <manifest.json> [--listen] [--seconds N]');
if (!existsSync(manifestPath)) fail(`no manifest at ${manifestPath}`);
if (!(seconds >= 20 && seconds <= 1800)) fail('--seconds is 20–1800');

// 1. The skill's own checks: schema, references, ecology, repetition risks.
const checker = join(SKILL, 'scripts/check-manifest.mjs');
if (existsSync(checker)) {
  console.log('Checking the manifest with the nature-soundscape-designer skill…');
  const checked = spawnSync(process.execPath, [checker, manifestPath], { stdio: 'inherit' });
  if (checked.status !== 0) fail('the manifest has errors (above)');
} else {
  console.log(`(The skill's checker isn't at ${checker}: skipping its checks.)`);
}

// 2. Compile.
const compiled = compileManifest(JSON.parse(readFileSync(manifestPath, 'utf8')));
for (const note of compiled.notes) console.log(`  · ${note}`);
const problems = [...compiled.problems];
const icon = compiled.file?.icon;
if (icon && !SOUNDSCAPE_ICON_NAMES.includes(icon)) {
  problems.push(`icon "${icon}" is not one of ${SOUNDSCAPE_ICON_NAMES.join(', ')}`);
}
if (!compiled.file || problems.length > 0) {
  fail(`it doesn't compile:\n${problems.map((each) => `  - ${each}`).join('\n')}`);
}
const { file } = compiled;
const out = join(OUT_DIR, `${file.id}.aura.json`);
const written = {
  $comment: `Compiled by npm run soundscape from ${relative(ROOT, manifestPath)}. Edit that, not this.`,
  ...file,
};
save(out, written);
console.log(`\nCompiled ${file.title} (${file.category}) → ${relative(ROOT, out)}`);
for (const match of file.layers) {
  console.log(`  ${match.layer.padEnd(24)} ${(match.source ?? '—').padEnd(9)} by ${match.by}`);
}
console.log(`  mix ${JSON.stringify(file.nature.mix)} at level ${file.nature.level}`);

// 3. Render through AURA's engine, levelling it with its Mode: when it misses the target,
// write the measured gain back into the manifest and the file, and render again.
interface Measured {
  wav: string;
  lufs: number;
  target: { min: number; max: number };
  levelled: boolean;
  gainDb: number;
  suggestedGainDb: number;
  truePeakDbfs: number;
  centroidHz: number;
  bandsPercent: Record<string, number>;
}
const preset = presetIdOf(file);
function render(): Measured {
  console.log(`\nRendering ${preset} for ${seconds} s through AURA's engine…`);
  const rendered = spawnSync(
    'npx',
    ['vitest', 'run', 'src/audition/soundscape-preview.test.ts', '--reporter=dot'],
    {
      cwd: ROOT,
      stdio: ['ignore', 'ignore', 'inherit'],
      env: { ...process.env, AURA_PREVIEW: preset, AURA_PREVIEW_SECONDS: String(seconds) },
    },
  );
  if (rendered.status !== 0) fail('the render failed (above)');
  return JSON.parse(
    readFileSync(join(ROOT, `renders/soundscape-${file.id}-measurements.json`), 'utf8'),
  ) as Measured;
}
let measured = render();
for (let pass = 0; !measured.levelled && pass < MAX_LEVELLING_PASSES; pass++) {
  if (measured.suggestedGainDb === measured.gainDb) break;
  console.log(
    `  ${measured.lufs} LUFS, target ${measured.target.min} to ${measured.target.max}: levelling (gainDb ${measured.gainDb} → ${measured.suggestedGainDb})`,
  );
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.extensions.aura.gainDb = measured.suggestedGainDb;
  save(manifestPath, manifest);
  save(out, { ...written, gainDb: measured.suggestedGainDb });
  measured = render();
}
console.log(`\n${basename(measured.wav)}`);
console.log(
  `  loudness ${measured.lufs} LUFS, target ${measured.target.min} to ${measured.target.max}: ${
    measured.levelled
      ? 'levelled'
      : `not levelled even at gainDb ${measured.gainDb}: the mix is too quiet or loud to level`
  }`,
);
console.log(`  true peak ${measured.truePeakDbfs} dBFS, centroid ${measured.centroidHz} Hz`);
console.log(
  `  bands ${Object.entries(measured.bandsPercent)
    .map(([band, share]) => `${band} ${share}%`)
    .join(', ')}`,
);
console.log('\nIn the app: npm run dev, then Menu → Soundscapes.');

// 4. Listen.
if (listen) {
  if (process.platform !== 'darwin') {
    console.log(`Open ${measured.wav} to listen.`);
  } else {
    console.log('Playing (Ctrl-C stops)…');
    spawnSync('afplay', [join(ROOT, measured.wav)], { stdio: 'inherit' });
  }
}
