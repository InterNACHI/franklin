import { test as base, expect } from '@playwright/test';

// Every test fails if the page throws, rejects a promise without handling
// it, or logs a console error, because on a checkout page any of those can
// lose an order. A test that provokes an expected error, such as a blocked
// request, lists it with `test.use({ allowedErrors: [/pattern/] })`.
export const test = base.extend({
	allowedErrors: [[], { option: true }],
	page: async ({ page, allowedErrors }, run) => {
		const errors = [];
		const record = message => {
			if (!allowedErrors.some(pattern => pattern.test(message))) {
				errors.push(message);
			}
		};
		page.on('pageerror', error => record(`Uncaught: ${ error.message }`));
		page.on('console', message => {
			if ('error' === message.type()) {
				record(`console.error: ${ message.text() }`);
			}
		});
		await run(page);
		expect(errors, 'the page logged errors').toEqual([]);
	},
});

export { expect };
