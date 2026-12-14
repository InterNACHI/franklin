import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Downloads are cached in the repository's `data/` directory (ignored by Git),
// so rebuilding does not hit the network. Delete it to fetch fresh data.
export const CACHE_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'data');

export async function fetchText(url, cacheName) {
	const file = resolve(CACHE_DIR, cacheName);
	if (existsSync(file)) {
		return readFile(file, 'utf8');
	}

	const response = await fetch(url);
	if (!response.ok) {
		throw new Error(`Request for ${ url } failed with HTTP ${ response.status }.`);
	}

	const text = await response.text();
	await mkdir(dirname(file), { recursive: true });
	await writeFile(file, text);
	return text;
}

// Downloads and unpacks a GitHub release tarball, returning its directory.
export async function fetchTarball(repository, tag) {
	const name = `${ repository.replace('/', '-') }-${ tag }`;
	const dir = resolve(CACHE_DIR, name);
	if (existsSync(dir)) {
		return dir;
	}

	const url = `https://github.com/${ repository }/archive/refs/tags/${ tag }.tar.gz`;
	const response = await fetch(url);
	if (!response.ok) {
		throw new Error(`Request for ${ url } failed with HTTP ${ response.status }.`);
	}

	await mkdir(dir, { recursive: true });
	const archive = `${ dir }.tar.gz`;
	await writeFile(archive, Buffer.from(await response.arrayBuffer()));
	execFileSync('tar', ['-xzf', archive, '-C', dir, '--strip-components=1']);
	return dir;
}

// Runs `task` for each item with limited concurrency, keeping the order.
export async function mapLimit(items, limit, task) {
	const results = Array.from({ length: items.length });
	let next = 0;
	const worker = async () => {
		while (next < items.length) {
			const index = next++;
			results[index] = await task(items[index]);
		}
	};
	await Promise.all(Array.from({ length: limit }, worker));
	return results;
}
