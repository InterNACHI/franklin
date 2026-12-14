import type { ClassNames, ClassPart } from './types';

/** Franklin's class for a part, plus the site's. */
export function classFor(part: ClassPart, classNames: ClassNames = {}, required = false): string {
	return [`franklin__${ part }`, required && 'label' === part ? 'franklin__label--required' : '', classNames[part] ?? '']
		.filter(Boolean)
		.join(' ');
}

/** Whether a divider goes after this choice: it ends the preferred countries. */
export function dividerAfter(choices: { preferred?: boolean }[], index: number): boolean {
	return true === choices[index].preferred && !choices[index + 1]?.preferred;
}
