// page-flip ships no TypeScript types; this covers the parts we use.
declare module 'page-flip/dist/js/page-flip.module.js' {
	export class PageFlip {
		constructor(element: HTMLElement, settings: Record<string, unknown>);
		loadFromHTML(items: HTMLElement[]): void;
		on(event: 'flip', cb: (e: { data: number }) => void): this;
		on(event: 'init' | 'changeOrientation' | 'changeState', cb: (e: { data: unknown }) => void): this;
		flipNext(): void;
		flipPrev(): void;
		turnToPage(page: number): void;
		getCurrentPageIndex(): number;
		getPageCount(): number;
		getOrientation(): 'portrait' | 'landscape';
		update(): void;
		/** The live settings object; changing a value takes effect on the next update(). */
		getSettings(): Record<string, unknown>;
		destroy(): void;
	}
}
