/**
 * Builds the Crime Explorer snapshot from the Raleigh `Police_Incidents` layer.
 *
 *   npm run build:incidents
 *
 * Writes public/data/incidents/YYYY-MM.json (current month + 13 before it) and
 * index.json. Exits non-zero, leaving existing files untouched, if the upstream
 * request fails or returns no usable records.
 */

import { mkdir, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  buildSnapshot,
  buildWhereClause,
  fetchAllRecords,
  snapshotMonths,
  type SnapshotResult,
} from "../lib/incidents/snapshot";

export const DEFAULT_OUT_DIR = path.join(process.cwd(), "public", "data", "incidents");

export interface GenerateOptions {
  outDir?: string;
  now?: Date;
  fetchImpl?: (url: string) => Promise<Response>;
  log?: (message: string) => void;
}

/** Everything is fetched and validated in memory first; files are only touched after that succeeds. */
export async function generateSnapshot(options: GenerateOptions = {}): Promise<SnapshotResult> {
  const { outDir = DEFAULT_OUT_DIR, now = new Date(), fetchImpl, log = console.log } = options;

  const months = snapshotMonths(now);
  const raw = await fetchAllRecords(buildWhereClause(months), fetchImpl);
  log(`Fetched ${raw.length} records from Police_Incidents`);

  const snapshot = buildSnapshot(raw, now);
  log(
    `Skipped ${snapshot.skipped.malformed} malformed and ` +
      `${snapshot.skipped.outsideWindow} out-of-window records`
  );

  await mkdir(outDir, { recursive: true });

  // Write to temp names first, then rename, so a mid-write failure can't leave a mix of old and new.
  const staged: string[] = [];
  const targets: string[] = [];
  try {
    for (const [month, records] of snapshot.files) {
      const target = path.join(outDir, `${month}.json`);
      const temp = `${target}.tmp`;
      await writeFile(temp, JSON.stringify(records) + "\n");
      staged.push(temp);
      targets.push(target);
    }
    const indexTarget = path.join(outDir, "index.json");
    await writeFile(`${indexTarget}.tmp`, JSON.stringify(snapshot.index, null, 2) + "\n");
    staged.push(`${indexTarget}.tmp`);
    targets.push(indexTarget);
  } catch (err) {
    await Promise.all(staged.map((f) => rm(f, { force: true })));
    throw err;
  }
  for (let i = 0; i < staged.length; i++) await rename(staged[i], targets[i]);

  // Drop month files that have aged out of the window.
  const keep = new Set([...snapshot.files.keys()].map((m) => `${m}.json`));
  for (const name of await readdir(outDir)) {
    if (/^\d{4}-\d{2}\.json$/.test(name) && !keep.has(name)) await rm(path.join(outDir, name));
  }

  log(`Wrote ${snapshot.index.total} records across ${months.length} months to ${outDir}`);
  return snapshot;
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  generateSnapshot().catch((err: unknown) => {
    console.error(`Snapshot failed: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
