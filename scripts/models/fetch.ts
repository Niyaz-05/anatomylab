import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { BP3D, loadPartFiles, requiredFiles, skeletonSources } from './bodyparts3d';
import { muscleSources } from './muscleSources';

/**
 * pnpm models:fetch
 *
 * Downloads the BodyParts3D files the skeleton and the muscles are built from.
 * Only the files of the parts that are needed are read out of the archive with
 * HTTP range requests: about 41 MB for the skeleton and 390 MB for the muscles.
 * Nothing is sent to the server except the requests themselves.
 */

const PARALLEL = 6;
const HEADERS = { 'user-agent': 'curl' };

async function range(url: string, start: number, end: number): Promise<Buffer> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { ...HEADERS, range: `bytes=${start}-${end}` },
      });
      if (response.status !== 206) throw new Error(`HTTP ${response.status} for a range request`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt >= 4) throw error;
      await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
    }
  }
}

interface Entry {
  readonly name: string;
  readonly method: number;
  readonly compressedSize: number;
  readonly size: number;
  readonly offset: number;
}

/** Reads the table of contents at the end of a zip file. */
async function readDirectory(url: string): Promise<{ entries: Entry[]; directoryOffset: number }> {
  const head = await fetch(url, { method: 'HEAD', headers: HEADERS });
  const length = Number(head.headers.get('content-length'));
  if (!head.ok || !Number.isFinite(length)) throw new Error(`Cannot read the size of ${url}`);
  const tail = await range(url, Math.max(0, length - 65_557), length - 1);
  const end = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error('Not a zip file: no end-of-directory record');
  const directorySize = tail.readUInt32LE(end + 12);
  const directoryOffset = tail.readUInt32LE(end + 16);
  const directory = await range(url, directoryOffset, directoryOffset + directorySize - 1);
  const entries: Entry[] = [];
  for (let at = 0; at + 46 <= directory.length;) {
    if (directory.readUInt32LE(at) !== 0x02014b50) break;
    const nameLength = directory.readUInt16LE(at + 28);
    const extraLength = directory.readUInt16LE(at + 30);
    const commentLength = directory.readUInt16LE(at + 32);
    entries.push({
      name: directory.toString('utf8', at + 46, at + 46 + nameLength),
      method: directory.readUInt16LE(at + 10),
      compressedSize: directory.readUInt32LE(at + 20),
      size: directory.readUInt32LE(at + 24),
      offset: directory.readUInt32LE(at + 42),
    });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return { entries, directoryOffset };
}

async function main(): Promise<void> {
  mkdirSync(dirname(BP3D.listFile), { recursive: true });
  mkdirSync(BP3D.objDir, { recursive: true });
  if (!existsSync(BP3D.listFile)) {
    const response = await fetch(BP3D.listUrl, { headers: HEADERS });
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${BP3D.listUrl}`);
    writeFileSync(BP3D.listFile, Buffer.from(await response.arrayBuffer()));
  }
  const parts = loadPartFiles();
  const wanted = new Set(requiredFiles(skeletonSources(), parts));
  for (const { file } of muscleSources(parts)) wanted.add(file);
  const { entries, directoryOffset } = await readDirectory(BP3D.archiveUrl);
  const starts = [...entries.map((entry) => entry.offset), directoryOffset].sort((a, b) => a - b);
  // The files are named after the ID of their part: "FMA24474.obj", or "BP24.obj"
  // for a part that the Foundational Model of Anatomy does not have.
  const byPart = new Map<string, Entry>();
  for (const entry of entries) {
    const match = /((?:FMA|BP)\d+)\.obj$/.exec(entry.name);
    if (match?.[1]) byPart.set(match[1], entry);
  }
  const jobs: { entry: Entry; file: string }[] = [];
  for (const part of wanted) {
    const entry = byPart.get(part);
    if (!entry) throw new Error(`The archive has no file for part ${part}`);
    const file = join(BP3D.objDir, `${part}.obj`);
    if (existsSync(file) && statSync(file).size === entry.size) continue;
    jobs.push({ entry, file });
  }
  const megabytes = jobs.reduce((sum, job) => sum + job.entry.compressedSize, 0) / 1e6;
  console.log(
    `${entries.length} files in the archive, ${wanted.size} needed, ${jobs.length} to download (${megabytes.toFixed(1)} MB).`,
  );

  let done = 0;
  const work = async (): Promise<void> => {
    for (let job = jobs.pop(); job; job = jobs.pop()) {
      const { entry } = job;
      const next = starts.find((start) => start > entry.offset) ?? directoryOffset;
      const raw = await range(BP3D.archiveUrl, entry.offset, next - 1);
      if (raw.readUInt32LE(0) !== 0x04034b50) throw new Error(`Bad header for ${entry.name}`);
      const dataStart = 30 + raw.readUInt16LE(26) + raw.readUInt16LE(28);
      const packed = raw.subarray(dataStart, dataStart + entry.compressedSize);
      const data = entry.method === 0 ? packed : inflateRawSync(packed);
      if (data.length !== entry.size) throw new Error(`Size mismatch for ${entry.name}`);
      writeFileSync(job.file, data);
      done += 1;
      if (done % 20 === 0) console.log(`  ${done} files`);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, work));
  console.log(`Done: ${done} file(s) written to ${BP3D.objDir}.`);
}

await main();
