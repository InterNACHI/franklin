// @vitest-environment node
import { expect, test } from 'vitest';

test('importing the element on a server, where HTMLElement doesn\'t exist, doesn\'t throw', async () => {
	const element = await import('./FranklinAddress');
	expect(() => element.defineFranklinAddress()).not.toThrow();
});
