// Turns each edition PDF in static/editions/ into web images for the flipbook.
//
//   npm run editions            -> converts PDFs that are new or changed
//   npm run editions -- --force -> re-converts everything
//
// Input:  static/editions/<year>-<journal>-<volume>.pdf   (e.g. 2019-ascensus-08.pdf)
// Output: static/editions/<slug>/pages/001.webp ...       (one image per printed page)
//         static/editions/<slug>/cover.webp               (small cover for the Archive page)
//         src/lib/edition-pages.json                      (page count + size for every edition)
//
// Needs poppler's `pdfinfo` and `pdftoppm` (Mac: `brew install poppler`).
// Runs on your computer only; the converted images are committed to the repo.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const EDITIONS_DIR = path.join(ROOT, 'static/editions');
const MANIFEST = path.join(ROOT, 'src/lib/edition-pages.json');
const FILE_PATTERN = /^\d{4}-[a-z0-9]+-\d+\.pdf$/;

const PAGE_WIDTH = 1000; // px per printed page; sharp on retina at typical flipbook sizes
const COVER_WIDTH = 480;
const RENDER_DPI = 200;
const WEBP_QUALITY = 78;
const PAPER = { r: 255, g: 255, b: 255, alpha: 1 };

const force = process.argv.includes('--force');

/** Per-page sizes in points, from pdfinfo. */
function pageSizes(pdf) {
	const out = execFileSync('pdfinfo', ['-f', '1', '-l', '9999', pdf], {
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'ignore']
	});
	const sizes = [];
	for (const line of out.split('\n')) {
		const m = line.match(/^Page\s+\d+\s+size:\s+([\d.]+)\s+x\s+([\d.]+)/);
		if (m) sizes.push({ w: Number(m[1]), h: Number(m[2]) });
	}
	return sizes;
}

async function convert(file) {
	const slug = file.replace(/\.pdf$/, '');
	const pdf = path.join(EDITIONS_DIR, file);
	const outDir = path.join(EDITIONS_DIR, slug);
	const pagesDir = path.join(outDir, 'pages');
	const sizes = pageSizes(pdf);

	// Some issues were exported as two-page spreads. A PDF page much wider than the
	// narrowest page in the file is treated as a spread and split down the middle.
	const baseAspect = Math.min(...sizes.map((s) => s.w / s.h));
	const isSpread = sizes.map((s) => s.w / s.h > baseAspect * 1.6);
	const pageHeight = Math.round(PAGE_WIDTH / baseAspect);

	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `edition-${slug}-`));
	try {
		console.log(`${slug}: rendering ${sizes.length} PDF pages…`);
		execFileSync('pdftoppm', ['-png', '-r', String(RENDER_DPI), pdf, path.join(tmp, 'p')], {
			stdio: ['ignore', 'ignore', 'ignore']
		});
		const rendered = fs
			.readdirSync(tmp)
			.filter((f) => f.endsWith('.png'))
			.sort();
		if (rendered.length !== sizes.length) {
			throw new Error(`expected ${sizes.length} rendered pages, got ${rendered.length}`);
		}

		fs.rmSync(outDir, { recursive: true, force: true });
		fs.mkdirSync(pagesDir, { recursive: true });

		let n = 0;
		const save = async (img) => {
			n += 1;
			await img
				.resize(PAGE_WIDTH, pageHeight, { fit: 'contain', background: PAPER })
				.flatten({ background: PAPER })
				.webp({ quality: WEBP_QUALITY })
				.toFile(path.join(pagesDir, `${String(n).padStart(3, '0')}.webp`));
		};

		for (let i = 0; i < rendered.length; i++) {
			const src = path.join(tmp, rendered[i]);
			if (isSpread[i]) {
				const { width, height } = await sharp(src).metadata();
				const half = Math.floor(width / 2);
				await save(sharp(src).extract({ left: 0, top: 0, width: half, height }));
				await save(sharp(src).extract({ left: half, top: 0, width: width - half, height }));
			} else {
				await save(sharp(src));
			}
		}

		await sharp(path.join(pagesDir, '001.webp'))
			.resize(COVER_WIDTH)
			.webp({ quality: 80 })
			.toFile(path.join(outDir, 'cover.webp'));

		console.log(`${slug}: wrote ${n} pages`);
		return { pageCount: n, width: PAGE_WIDTH, height: pageHeight };
	} finally {
		fs.rmSync(tmp, { recursive: true, force: true });
	}
}

const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {};
const files = fs
	.readdirSync(EDITIONS_DIR)
	.filter((f) => FILE_PATTERN.test(f))
	.sort();

for (const f of fs.readdirSync(EDITIONS_DIR).filter((f) => f.endsWith('.pdf'))) {
	if (!FILE_PATTERN.test(f)) console.log(`skipping "${f}" (name should look like 2019-ascensus-08.pdf)`);
}

for (const file of files) {
	const slug = file.replace(/\.pdf$/, '');
	const cover = path.join(EDITIONS_DIR, slug, 'cover.webp');
	const upToDate =
		manifest[slug] &&
		fs.existsSync(cover) &&
		fs.statSync(cover).mtimeMs > fs.statSync(path.join(EDITIONS_DIR, file)).mtimeMs;
	if (upToDate && !force) {
		console.log(`${slug}: up to date`);
		continue;
	}
	manifest[slug] = await convert(file);
}

// Drop editions whose PDF was removed
for (const slug of Object.keys(manifest)) {
	if (!files.includes(`${slug}.pdf`)) delete manifest[slug];
}

const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(MANIFEST, JSON.stringify(sorted, null, '\t') + '\n');
console.log(`updated ${path.relative(ROOT, MANIFEST)}`);
