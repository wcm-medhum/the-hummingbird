import { error } from '@sveltejs/kit';
import { editions, getEdition } from '#lib/editions.ts';
import type { EntryGenerator, PageLoad } from './$types';

// Tell the prerenderer which edition pages to build
export const entries: EntryGenerator = () => editions.map((e) => ({ slug: e.slug }));

export const load: PageLoad = ({ params }) => {
	const edition = getEdition(params.slug);
	if (!edition) error(404, 'Edition not found');
	return { edition };
};
