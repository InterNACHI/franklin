// Franklin's corrections on top of the commerceguys/addressing data.
//
// Keep these to labels and ordering. Adding or removing fields, or changing
// subdivision codes, would make Franklin disagree with servers that validate
// with commerceguys/addressing (such as galahad/laravel-addressing), so those
// fixes belong upstream instead.
//
// `types` sets the label type of a field (see the labels in
// packages/franklin/src/core/labels.ts). `order` lists subdivision codes in
// the order people expect; codes it leaves out follow in the data's order.

export default {
	// Chile writes regions north to south, and the locality field holds the
	// comuna (https://github.com/InterNACHI/franklin/issues/5). Order from
	// Shopify's worldwide data.
	CL: {
		types: { locality: 'commune' },
		order: {
			administrative_area: ['AP', 'TA', 'AN', 'AT', 'CO', 'VS', 'RM', 'LI', 'ML', 'NB', 'BI', 'AR', 'LR', 'LL', 'AI', 'MA'],
		},
	},

	// British and Crown Dependency addresses use a "postcode"
	// (https://github.com/InterNACHI/franklin/issues/7).
	GB: { types: { postal_code: 'postcode' } },
	GG: { types: { postal_code: 'postcode' } },
	IM: { types: { postal_code: 'postcode' } },

	// Jersey has parishes, not cities
	// (https://github.com/InterNACHI/franklin/issues/6).
	JE: { types: { locality: 'parish', postal_code: 'postcode' } },
};
