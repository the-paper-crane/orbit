import {Satellite, getCloseDate, getStatus} from '../satellites';

// With more tasks than this, segments get too thin to read, so show a plain bar.
const MAX_SEGMENTS = 20;

export interface SatelliteRow {
	name: string;
	state: 'active' | 'inactive' | 'drifting' | 'decommissioned';
	done: number;
	total: number;
	closeDate?: Date | null;
}

export function toSatelliteRow(sat: Satellite): SatelliteRow {
	return {
		name: String(sat.frontmatter.project ?? sat.file.basename),
		state: getStatus(sat) !== 'decommissioned' && !sat.project ? 'drifting' : getStatus(sat),
		...sat.progress,
		closeDate: getCloseDate(sat)
	};
}

export function renderSatelliteRow(container: HTMLElement, row: SatelliteRow): HTMLElement {
	const { name, state, done, total } = row;

	const item = container.createEl("div", {
		cls: `tree-item-self orbit-satellite-item orbit-is-${state}`
	});

	renderIndicator(item, { role: "img", 'aria-label': state.charAt(0).toUpperCase() + state.slice(1) });

	const body = item.createEl("div", { cls: "orbit-satellite-body" });
	const line = body.createEl("div", { cls: "orbit-satellite-line" });
	line.createEl("span", { text: name, cls: "orbit-satellite-name" });
	renderCount(line, row);
	renderCloseDate(body, row);
	if (total > 0) renderProgress(body, done, total);
	return item;
}

// The status circle. Its look comes from an orbit-is-<state> class on a parent.
export function renderIndicator(container: HTMLElement, attr: Record<string, string>) {
	container.createEl("span", { cls: "orbit-status-indicator", attr })
		.createSvg("svg", { attr: { width: "14", height: "14", viewBox: "0 0 14 14" } })
		.createSvg("circle", { attr: { cx: "7", cy: "7", r: "5.75" } });
}

export function renderCount(container: HTMLElement, row: SatelliteRow) {
	const { state, done, total } = row;
	container.createEl("span", {
		text: total === 0 ? "No tasks"
			: isComplete(row) && state !== 'decommissioned' ? "Mission complete" : `${done}/${total}`,
		cls: "orbit-satellite-count"
	});
}

export function renderCloseDate(container: HTMLElement, row: SatelliteRow) {
	if (!row.closeDate) return;
	// Finished and retired satellites are never overdue.
	const overdue = row.state !== 'decommissioned' && !isComplete(row) && isPast(row.closeDate);
	container.createEl("div", {
		text: `Close: ${formatDate(row.closeDate)}${overdue ? ', overdue' : ''}`,
		cls: overdue ? "orbit-close-date is-overdue" : "orbit-close-date"
	});
}

function isComplete({ done, total }: SatelliteRow): boolean {
	return total > 0 && done === total;
}

export function renderProgress(container: HTMLElement, done: number, total: number) {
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
