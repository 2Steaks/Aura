/**
 * The soundscape tool (ADR 0026, ADR 0030):
 * `npm run soundscape -- soundscapes/<id>/ [--listen] [--seconds N]`.
 *
 * Takes a recipe folder (`recipe.json`), as `npm run import-piece` writes it. Sound is designed and
 * made in soundscape-skills, never here (ADR 0030): a recipe naming a nature manifest (`nature`), or
 * a bare designer manifest, is refused.
 *
 * 1. (Retired: the nature-soundscape-designer skill's checker; nature arrives as recorded pieces,
 *    ADR 0029.)
 * 2. Compiles into `src/engine/modes/soundscapes/<id>.aura.json`, the file the app plays, saying
 *    which manifest layers play as which AURA source and what can't play yet.
 * 3. Renders it through AURA's own engine, its recordings loaded
 *    (`src/audition/soundscape-preview.test.ts`), to `renders/soundscape-<id>.wav`; levels it
 *    with its Mode (writing the gain back into the recipe's `gainDb`) and prints what it measures. A name the engine doesn't know (a
 *    Layer, Pulse Style or kit, recorded set) fails the render with what it is.
 * 4. With `--listen`, plays the render (macOS `afplay`).
 *
 * The app finds the compiled file by itself: `npm run dev`, then Menu → Soundscapes.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { SOUNDSCAPE_ICON_NAMES } from '../../src/app/components/soundscape-icons.ts';
import { compileRecipe, presetIdOf } from '../../src/engine/modes/soundscapes/compile.ts';

const ROOT = join(import.meta.dirname, '../..');
const OUT_DIR = join(ROOT, 'src/engine/modes/soundscapes');
const MAX_LEVELLING_PASSES = 2;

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
const target = args.find((each) => !each.startsWith('--'));
const listen = args.includes('--listen');
const secondsAt = args.indexOf('--seconds');
const seconds = secondsAt >= 0 ? Number(args[secondsAt + 1]) : 120;
if (!target) {
  fail('usage: npm run soundscape -- soundscapes/<id>/ [--listen] [--seconds N]');
}
if (!existsSync(target)) fail(`nothing at ${target}`);
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
/** The file the levelled gain is written back to, and where in it. */
const recipePath = statSync(target).isDirectory()
  ? join(target, 'recipe.json')
  : basename(target) === 'recipe.json'
    ? target
    : fail(
        `${target} is not a recipe: sound is made in soundscape-skills and imported (npm run import-piece, ADR 0030)`,
      );
if (!existsSync(recipePath)) fail(`no recipe at ${recipePath}`);
const recipe = read(recipePath);
if (recipe.nature !== undefined) {
  fail(
    'a recipe names a nature manifest: nature arrives as recorded pieces from soundscape-skills (ADR 0029, ADR 0030)',
  );
}
const source = recipePath;
if (!(seconds >= 20 && seconds <= 1800)) fail('--seconds is 20–1800');

// 2. Compile.
const compiled = compileRecipe(recipe);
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
  $comment: `Compiled by npm run soundscape from ${relative(ROOT, source)}. Edit that, not this.`,
  ...file,
};
save(out, written);
console.log(`\nCompiled ${file.title} (${file.category}) → ${relative(ROOT, out)}`);
for (const match of file.layers ?? []) {
  console.log(`  ${match.layer.padEnd(24)} ${(match.source ?? '—').padEnd(9)} by ${match.by}`);
}
if (file.bed) console.log(`  bed: ${file.bed.from}`);
if (file.pulse) {
  const { style, tempoBpm, kit, level } = file.pulse;
  console.log(
    `  beat: ${style} at ${tempoBpm} BPM, kit ${kit ?? "the category's"}, level ${level}`,
  );
}
if (file.nature)
  console.log(`  nature: ${JSON.stringify(file.nature.mix)} at level ${file.nature.level}`);
for (const lane of file.recorded ?? []) {
  console.log(`  recorded: ${lane.set} (${lane.mode}) at level ${lane.level}`);
}

// 3. Render through AURA's engine, levelling it with its Mode: when it misses the target,
// write the measured gain back into the recipe and the file, and render again.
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
  save(recipePath, { ...read(recipePath), gainDb: measured.suggestedGainDb });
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
console.log("\nIn the app: npm run dev, then the category's tiles (or Menu → Soundscapes).");

// 4. Listen.
if (listen) {
  if (process.platform !== 'darwin') {
    console.log(`Open ${measured.wav} to listen.`);
  } else {
    console.log('Playing (Ctrl-C stops)…');
    spawnSync('afplay', [join(ROOT, measured.wav)], { stdio: 'inherit' });
  }
}
