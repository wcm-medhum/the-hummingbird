// Every edition shown on the site.
//
// To add a new edition:
//   1. Put the PDF in static/editions/, named <year>-<journal>-<volume>.pdf
//      (e.g. 2026-hummingbird-02.pdf)
//   2. Run `npm run editions` to make the page images
//   3. Add an entry below. `slug` must match the PDF file name without ".pdf".
//
// Page counts and sizes come from edition-pages.json, which `npm run editions` writes.

import type { AssetPath } from '$app/types';
import pages from './edition-pages.json';

type EditionInfo = {
	slug: string;
	journal: 'Ascensus' | 'The Hummingbird';
	volume: number;
	year: number;
	/** When it came out, e.g. "Fall 2020". Left out, just the year is shown. */
	date?: string;
	/** Issue title or theme, if it had one */
	title?: string;
};

const editionInfo: EditionInfo[] = [
	{ slug: '2019-ascensus-08', journal: 'Ascensus', volume: 8, year: 2019, date: 'Fall 2019' },
	{ slug: '2020-ascensus-09', journal: 'Ascensus', volume: 9, year: 2020, date: 'Fall 2020' },
	{ slug: '2021-ascensus-10', journal: 'Ascensus', volume: 10, year: 2021, date: 'Fall 2021' },
	{ slug: '2022-ascensus-11', journal: 'Ascensus', volume: 11, year: 2022, date: 'Fall 2022' },
	{ slug: '2023-ascensus-12', journal: 'Ascensus', volume: 12, year: 2023, date: 'Fall 2023' }
];

export type Edition = EditionInfo & {
	pageCount: number;
	/** Pixel size of each page image */
	width: number;
	height: number;
	/** Paths inside static/, for asset() from $app/paths */
	pdf: AssetPath;
	cover: AssetPath;
	pageImage: (n: number) => AssetPath;
};

const pageData: Record<string, { pageCount: number; width: number; height: number }> = pages;

/** Newest first. Editions whose images haven't been generated yet are left out. */
export const editions: Edition[] = editionInfo
	.filter((e) => pageData[e.slug])
	.map((e) => ({
		...e,
		...pageData[e.slug],
		pdf: `editions/${e.slug}.pdf` as AssetPath,
		cover: `editions/${e.slug}/cover.webp` as AssetPath,
		pageImage: (n: number) =>
			`editions/${e.slug}/pages/${String(n).padStart(3, '0')}.webp` as AssetPath
	}))
	.sort((a, b) => b.year - a.year || b.volume - a.volume);

export function getEdition(slug: string): Edition | undefined {
	return editions.find((e) => e.slug === slug);
}

const ROMAN: [number, string][] = [
	[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
	[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']
];

export function roman(n: number): string {
	let out = '';
	for (const [value, numeral] of ROMAN) {
		while (n >= value) {
			out += numeral;
			n -= value;
		}
	}
	return out;
}
