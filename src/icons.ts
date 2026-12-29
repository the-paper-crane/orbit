import {addIcon} from 'obsidian';

// Obsidian does not include these two yet, so Orbit brings its own copies.
// From Lucide (https://lucide.dev), ISC License, Copyright (c) 2026 Lucide Icons and Contributors.
const ICONS = {
	'orbit-star-plus': '<path d="M11.013 18.582 6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16l2.309-4.679a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904L20 11.5"/><path d="M15 18h6"/><path d="M18 15v6"/>',
	'orbit-star-minus': '<path d="M15 18h6"/><path d="M17.688 14a2.1 2.1 0 0 1 .416-.568l3.736-3.638a.53.53 0 0 0-.294-.905l-5.166-.755a2.1 2.1 0 0 1-1.595-1.16l-2.31-4.68a.53.53 0 0 0-.95.001L9.216 6.974a2.1 2.1 0 0 1-1.597 1.16l-5.165.755a.53.53 0 0 0-.294.906l3.736 3.637a2.1 2.1 0 0 1 .611 1.879l-.88 5.139a.53.53 0 0 0 .769.56l4.617-2.428.027-.014"/>'
};

export function registerIcons() {
	for (const [name, paths] of Object.entries(ICONS)) {
		// Obsidian draws added icons on a 100-unit grid, and Lucide on a 24-unit one.
		addIcon(name, `<g transform="scale(${100 / 24})" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${paths}</g>`);
	}
}
