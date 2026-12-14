import { defineFranklinAddress, FranklinAddress } from './element/FranklinAddress';

defineFranklinAddress();

export { FranklinAddress, defineFranklinAddress };

/**
 * The element's attributes, for typing it in JSX:
 * `declare module 'react' { namespace JSX { interface IntrinsicElements { 'franklin-address': … & FranklinAddressAttributes } } }`
 */
export interface FranklinAddressAttributes {
	name?: string;
	country?: string;
	locale?: string;
	section?: 'shipping' | 'billing';
	'preferred-countries'?: string;
	autodetect?: 'on' | 'off';
	/** JSON object of labels by field type. */
	labels?: string;
	/** JSON object of classes by part. */
	'class-names'?: string;
}

declare global {
	interface HTMLElementTagNameMap {
		'franklin-address': FranklinAddress;
	}
}
