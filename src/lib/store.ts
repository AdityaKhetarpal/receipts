// Saved memos and watches.
// On Vercel the data lives in a private Vercel Blob store (BLOB_READ_WRITE_TOKEN).
// Without that token (local runs, judges running from the README) it falls back
// to JSON files under .data/, so the app works the same with only a CoinGecko key.
//
// Every record is written once and never overwritten, so there is no stale-cache
// or lost-update problem: a watch's daily checks are separate files.

import { get, list, put } from "@vercel/blob";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const blobEnabled = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
const dataDir = () => path.resolve(process.env.RECEIPTS_DATA_DIR ?? ".data");

export interface StoredPath {
  pathname: string;
  uploadedAt: string;
}

function safe(pathname: string): string {
  if (!/^[A-Za-z0-9._\-/]+$/.test(pathname) || pathname.includes("..")) throw new Error(`Bad store path: ${pathname}`);
  return pathname;
}

export async function putJSON(pathname: string, data: unknown): Promise<void> {
  const p = safe(pathname);
  const body = JSON.stringify(data);
  if (blobEnabled()) {
    await put(p, body, { access: "private", contentType: "application/json", addRandomSuffix: false, allowOverwrite: false });
    return;
  }
  const file = path.join(dataDir(), p);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, body, { flag: "wx" }).catch((e: NodeJS.ErrnoException) => {
    if (e.code !== "EEXIST") throw e;
  });
}

export async function getJSON<T>(pathname: string): Promise<T | null> {
  const p = safe(pathname);
  if (blobEnabled()) {
    const res = await get(p, { access: "private" }).catch(() => null);
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    return JSON.parse(await new Response(res.stream).text()) as T;
  }
  try {
    return JSON.parse(await readFile(path.join(dataDir(), p), "utf8")) as T;
  } catch {
    return null;
  }
}

/** Every stored path under a prefix, oldest first. */
export async function listPaths(prefix: string): Promise<StoredPath[]> {
  const p = safe(prefix);
  const out: StoredPath[] = [];
  if (blobEnabled()) {
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: p, cursor, limit: 1000 });
      for (const b of page.blobs) out.push({ pathname: b.pathname, uploadedAt: new Date(b.uploadedAt).toISOString() });
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  } else {
    const root = dataDir();
    const walk = async (dir: string): Promise<void> => {
      const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
      for (const e of entries) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) await walk(full);
        else {
          const rel = path.relative(root, full).split(path.sep).join("/");
          if (rel.startsWith(p)) out.push({ pathname: rel, uploadedAt: (await stat(full)).mtime.toISOString() });
        }
      }
    };
    await walk(root);
  }
  return out.sort((a, b) => a.pathname.localeCompare(b.pathname));
}
