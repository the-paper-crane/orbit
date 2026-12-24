import {Satellite, getSplashdown, isDecommissioned} from '../satellites';

// With more tasks than this, segments get too thin to read, so show a plain bar.
const MAX_SEGMENTS = 20;

export interface SatelliteRow {
	name: string;
	state: 'active' | 'inactive' | 'drifting' | 'decommissioned';
	done: number;
	total: number;
	splashdown?: Date | null;
}

export function toSatelliteRow(sat: Satellite): SatelliteRow {
	return {
		name: String(sat.frontmatter.project ?? sat.file.basename),
		state: isDecommissioned(sat) ? 'decommissioned'
			: !sat.project ? 'drifting'
			: sat.frontmatter.status === 'active' ? 'active' : 'inactive',
		...sat.progress,
		splashdown: getSplashdown(sat)
	};
}

export function renderSatelliteRow(container: HTMLElement, row: SatelliteRow): HTMLElement {
	const { name, state, done, total, splashdown } = row;
	const inService = state !== 'decommissioned';
	const complete = total > 0 && done === total;

	const item = container.createEl("div", {
		cls: `tree-item-self orbit-satellite-item orbit-is-${state}`
	});

	const indicator = item.createEl("span", {
		cls: "orbit-status-indicator",
		attr: { role: "img", 'aria-label': state.charAt(0).toUpperCase() + state.slice(1) }
	});
	indicator.createSvg("svg", { attr: { width: "14", height: "14", viewBox: "0 0 14 14" } })
		.createSvg("circle", { attr: { cx: "7", cy: "7", r: "5.75" } });

	const body = item.createEl("div", { cls: "orbit-satellite-body" });
	const line = body.createEl("div", { cls: "orbit-satellite-line" });
	line.createEl("span", { text: name, cls: "orbit-satellite-name" });
	line.createEl("span", {
		text: total === 0 ? "No tasks" : complete && inService ? "Mission complete" : `${done}/${total}`,
		cls: "orbit-satellite-count"
	});

	if (splashdown) {
		// Finished and retired satellites are never overdue.
		const overdue = inService && !complete && isPast(splashdown);
		body.createEl("div", {
			text: `Splashdown ${formatDate(splashdown)}${overdue ? ', overdue' : ''}`,
			cls: overdue ? "orbit-splashdown is-overdue" : "orbit-splashdown"
		});
	}
	if (total > 0) renderProgress(body, done, total);
	return item;
}

function renderProgress(container: HTMLElement, done: number, total: number) {
	const track = container.createEl("div", { cls: "orbit-progress", attr: { 'aria-hidden': "true" } });
	if (total > MAX_SEGMENTS) {
		track.addClass("is-bar");
		track.createEl("span", { cls: "is-done" })
			.setCssStyles({ width: `${100 * done / total}%` });
		return;
	}
	for (let i = 0; i < total; i++) {
		track.createEl("span", i < done ? { cls: "is-done" } : {});
	}
}

function isPast(date: Date): boolean {
	const now = new Date();
	return date < new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function formatDate(date: Date): string {
	const month = date.toLocaleDateString(undefined, { month: 'short' });
	const year = date.getFullYear() === new Date().getFullYear() ? '' : ` ${date.getFullYear()}`;
	return `${date.getDate()} ${month}${year}`;
}
