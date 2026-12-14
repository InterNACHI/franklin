import type { AddressValue } from './types';

// Firefox and Safari often reload a page on Back instead of restoring it from
// the back/forward cache, and once Franklin has rebuilt the fields, the
// browser's own form restoration no longer finds them. So Franklin saves the
// address for this tab when the page is hidden, and restores it only when the
// visitor comes back with Back or Forward. A fresh visit, or a redirect after
// a failed server validation, still shows what the server rendered.

function key(name: string): string {
	return `franklin:${ location.pathname }${ location.search }:${ name }`;
}

/** Saves the address for this page and tab. Never throws. */
export function saveAddress(name: string, value: AddressValue): void {
	try {
		sessionStorage.setItem(key(name), JSON.stringify(value));
	} catch {
		// Storage can be full or blocked; Back then shows the server's values
	}
}

/**
 * The saved address when this page was reached with Back or Forward,
 * otherwise `null`. Never throws.
 */
export function restoredAddress(name: string): Partial<AddressValue> | null {
	try {
		const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
		if ('back_forward' !== navigation?.type) {
			return null;
		}
		const saved = JSON.parse(sessionStorage.getItem(key(name)) || 'null');
		return saved && 'object' === typeof saved && 'string' === typeof saved.country ? saved : null;
	} catch {
		return null;
	}
}
