// Serves built files, unchanged, for browser tests and manual device checks:
//
//   /franklin/   the docs demo (docs/dist), as published to GitHub Pages
//   /dist/       the published package files (packages/franklin/dist)
//   /fixtures/   test pages in e2e/fixtures that load /dist/ with no bundler,
//                plus checkout-rendered.html, rendered with renderAddressHTML()
//
// Run `pnpm build` first. Listens on $PORT (default 4180) on all interfaces,
// so an orb portal, a phone, or a device cloud tunnel can reach it.
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const mounts = {
	'/franklin/': join(root, 'docs/dist'),
	'/dist/': join(root, 'packages/franklin/dist'),
	'/fixtures/': join(root, 'e2e/fixtures'),
};
const types = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.mjs': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json',
	'.map': 'application/json',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.ico': 'image/x-icon',
};

function resolve(pathname) {
	for (const [prefix, dir] of Object.entries(mounts)) {
		if (pathname.startsWith(prefix)) {
			const file = join(dir, normalize(pathname.slice(prefix.length)).replace(/^(\.\.[/\\])+/, ''));
			try {
				return statSync(file).isDirectory() ? join(file, 'index.html') : file;
			} catch {
				return null;
			}
		}
	}
	return null;
}

// checkout.html with its hand-written fields replaced by what the package's
// renderAddressHTML() gives a server, which the element upgrades in place.
async function renderedCheckout() {
	const { renderAddressHTML } = await import(join(root, 'packages/franklin/dist/core.js'));
	const page = readFileSync(join(root, 'e2e/fixtures/checkout.html'), 'utf8');
	const fields = renderAddressHTML({ country: 'US' }, { name: 'shipping', section: 'shipping', refreshButton: true });
	return page.replace(/(<franklin-address [^>]*>)[\s\S]*?(<\/franklin-address>)/, `$1${ fields }$2`);
}

createServer(async (request, response) => {
	const { pathname } = new URL(request.url, 'http://localhost');
	if ('/fixtures/checkout-rendered.html' === pathname) {
		response.writeHead(200, { 'content-type': types['.html'], 'cache-control': 'no-store' }).end(await renderedCheckout());
		return;
	}
	const file = resolve(decodeURIComponent(pathname));
	try {
		statSync(file);
	} catch {
		response.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
		return;
	}
	response.writeHead(200, {
		'content-type': types[extname(file)] ?? 'application/octet-stream',
		'cache-control': 'no-store',
	});
	createReadStream(file).pipe(response);
}).listen(Number(process.env.PORT ?? 4180), '0.0.0.0');
