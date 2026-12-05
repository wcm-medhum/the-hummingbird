import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// SvelteKit 3: all SvelteKit config lives here (svelte.config.js is no longer used).
export default defineConfig(({ command, isPreview }) => ({
	plugins: [
		sveltekit({
			// Use Svelte 5 runes everywhere in our own code
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// 404.html lets GitHub Pages show our own "not found" page
			adapter: adapter({ fallback: '404.html' }),
			paths: {
				// The GitHub Actions workflow sets BASE_PATH to "/the-hummingbird" for github.io.
				// When we move to a custom domain, set BASE_PATH to "" in .github/workflows/deploy.yml.
				// Local dev (npm run dev) always uses "".
				base: command === 'serve' && !isPreview ? '' : ((process.env.BASE_PATH ?? '') as '' | `/${string}`)
			}
		})
	]
}));
