import {ItemView, Menu, Notice, TFolder, ViewStateResult, WorkspaceLeaf, debounce} from 'obsidian';
import {addSatelliteMenuItems} from '../actions';
import {
	Satellite, SatelliteStatus, getCloseDate, getSatellite, getSatellites, getStatus, moveSatellite, setSatelliteStatus
} from '../satellites';
import type OrbitPlugin from '../main';
import {LaunchSatelliteModal} from './launch-modal';
import {renderCloseDate, renderCount, renderIndicator, renderProgress, toSatelliteRow} from './satellite-row';

export const VIEW_TYPE_ORBIT_BOARD = "orbit-board";
export const BOARD_ICON = "rectangle-horizontal";

const COLUMNS: { status: SatelliteStatus, name: string }[] = [
	{ status: 'inactive', name: "Preparing" },
	{ status: 'active', name: "In orbit" },
	{ status: 'decommissioned', name: "Decommissioned" }
];

// The key of the drifting row; project rows use their folder path, which is never empty.
const DRIFTING = '';

export class OrbitBoardView extends ItemView {
	private summaryEl: HTMLElement;
	private gridEl: HTMLElement;
	private collapsed = new Set<string>();
	private dragging: Satellite | null = null;

	constructor(leaf: WorkspaceLeaf, private plugin: OrbitPlugin) {
		super(leaf);
	}

	getViewType() {
		return VIEW_TYPE_ORBIT_BOARD;
	}

	getDisplayText() {
		return "Orbit board";
	}

	getIcon() {
		return BOARD_ICON;
	}

	// Collapsed rows are saved with the workspace, so they survive a restart.
	getState(): Record<string, unknown> {
		return { ...super.getState(), collapsed: [...this.collapsed] };
	}

	async setState(state: unknown, result: ViewStateResult) {
		const collapsed = (state as { collapsed?: unknown } | null)?.collapsed;
		if (Array.isArray(collapsed)) {
			this.collapsed = new Set(collapsed.filter((key): key is string => typeof key === 'string'));
			this.renderBoard();
		}
		await super.setState(state, result);
	}

	async onOpen() {
		const { contentEl } = this;
		contentEl.empty();

		const header = contentEl.createEl("div", { cls: "orbit-header" });
		const heading = header.createEl("div");
		heading.createEl("div", { text: "Orbit board", cls: "orbit-title" });
		this.summaryEl = heading.createEl("div", { cls: "orbit-summary" });
		header.createEl("button", { text: "Launch", cls: "mod-cta" })
			.addEventListener('click', () => new LaunchSatelliteModal(this.plugin).open());

		this.gridEl = contentEl.createEl("div", { cls: "orbit-board-scroll" })
			.createEl("div", { cls: "orbit-board-grid" });
		this.renderBoard();

		const refresh = debounce(() => this.renderBoard(), 200, true);
		this.registerEvent(this.app.metadataCache.on('changed', refresh));
		this.registerEvent(this.app.metadataCache.on('resolved', refresh));
		this.registerEvent(this.app.vault.on('rename', refresh));
		this.registerEvent(this.app.vault.on('delete', refresh));
	}

	private renderBoard() {
		// Replacing the card being dragged would cancel the drag; it renders again when the drag ends.
		if (!this.gridEl || this.dragging) return;
		const scrollTop = this.contentEl.scrollTop;
		const focused = this.gridEl.querySelector<HTMLElement>('.orbit-board-card:focus')?.dataset.path;
		this.gridEl.empty();

		const satellites = getSatellites(this.app).sort(byCloseDate);
		const active = satellites.filter((sat) => getStatus(sat) === 'active');
		const done = active.reduce((sum, sat) => sum + sat.progress.done, 0);
		const total = active.reduce((sum, sat) => sum + sat.progress.total, 0);
		this.summaryEl.setText(`${active.length} in orbit` + (total > 0 ? `, ${done} of ${total} tasks done` : ''));

		if (satellites.length === 0) {
			this.gridEl.createEl("p", { text: "Orbit is empty. Launch to start...", cls: "orbit-empty-state" });
			return;
		}

		const headings = this.gridEl.createEl("div", { cls: "orbit-board-columns" });
		for (const { status, name } of COLUMNS) {
			const heading = headings.createEl("div", { cls: `orbit-board-heading orbit-is-${status}` });
			renderIndicator(heading, { 'aria-hidden': "true" });
			heading.createEl("span", { text: name });
			const count = satellites.filter((sat) => getStatus(sat) === status).length;
			heading.createEl("span", { text: String(count), cls: "orbit-board-count" });
		}

		const projects = new Map<string, TFolder>();
		for (const { project } of satellites) {
			if (project) projects.set(project.path, project);
		}
		for (const project of [...projects.values()].sort((a, b) => a.path.localeCompare(b.path))) {
			this.renderRow(project, satellites.filter((sat) => sat.project?.path === project.path));
		}
		// Always shown, so a satellite can be dragged out of its project.
		this.renderRow(null, satellites.filter((sat) => !sat.project));

		this.contentEl.scrollTop = scrollTop;
		if (focused !== undefined) {
			this.gridEl.querySelectorAll<HTMLElement>('.orbit-board-card').forEach((card) => {
				if (card.dataset.path === focused) card.focus();
			});
		}
	}

	private renderRow(project: TFolder | null, satellites: Satellite[]) {
		const key = project?.path ?? DRIFTING;
		const row = this.gridEl.createEl("details", { cls: "orbit-board-row" });
		row.open = !this.collapsed.has(key);
		row.addEventListener('toggle', () => {
			if (row.open !== this.collapsed.has(key)) return;
			if (row.open) this.collapsed.delete(key);
			else this.collapsed.add(key);
			this.app.workspace.requestSaveLayout();
		});

		const summary = row.createEl("summary", { cls: project ? "" : "orbit-is-drifting" });
		if (project) summary.setAttr('aria-label', project.path);
		else renderIndicator(summary, { 'aria-hidden': "true" });
		summary.createEl("span", { text: project?.name ?? "Drifting" });
		summary.createEl("span", { text: String(satellites.length), cls: "orbit-board-count" });

		const cells = row.createEl("div", { cls: "orbit-board-columns" });
		for (const { status } of COLUMNS) {
			const cell = cells.createEl("div", { cls: "orbit-board-cell" });
			this.acceptDrops(cell, project, status);
			for (const sat of satellites) {
				if (getStatus(sat) === status) this.renderCard(cell, sat);
			}
		}
	}

	private renderCard(container: HTMLElement, sat: Satellite) {
		const row = toSatelliteRow(sat);
		const card = container.createEl("div", {
			cls: `orbit-board-card orbit-is-${row.state}`,
			attr: { role: "button", tabindex: "0", draggable: "true", 'data-path': sat.file.path }
		});
		card.createEl("div", { text: row.name, cls: "orbit-satellite-name" });
		if (row.total > 0) renderProgress(card, row.done, row.total);
		const line = card.createEl("div", { cls: "orbit-satellite-line" });
		if (row.closeDate) renderCloseDate(line, row);
		else line.createEl("span", { text: this.plugin.settings.closeDate ? "No close date" : "", cls: "orbit-close-date" });
		renderCount(line, row);

		// A new tab, so the note does not replace the board.
		const open = () => void this.app.workspace.getLeaf('tab').openFile(sat.file);
		card.addEventListener('click', open);
		card.addEventListener('contextmenu', (event) => {
			event.preventDefault();
			const menu = new Menu();
			addSatelliteMenuItems(this.app, menu, sat.file);
			menu.showAtMouseEvent(event);
		});
		card.addEventListener('keydown', (event) => {
			if (event.key === 'Enter' || event.key === ' ') {
				event.preventDefault();
				open();
				return;
			}
			const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
			const next = COLUMNS[COLUMNS.findIndex(({ status }) => status === getStatus(sat)) + step];
			if (step === 0 || !next) return;
			event.preventDefault();
			void this.place(sat, sat.project, next.status);
		});
		card.addEventListener('dragstart', (event) => {
			this.dragging = sat;
			event.dataTransfer?.setData('text/plain', sat.file.basename);
			card.addClass('is-dragging');
		});
		card.addEventListener('dragend', () => {
			this.dragging = null;
			this.renderBoard();
		});
	}

	private acceptDrops(cell: HTMLElement, project: TFolder | null, status: SatelliteStatus) {
		cell.addEventListener('dragover', (event) => {
			if (!this.dragging) return;
			event.preventDefault();
			event.stopPropagation();
			cell.addClass('is-drop-target');
		});
		cell.addEventListener('dragleave', (event) => {
			if (!cell.contains(event.relatedTarget as Node | null)) cell.removeClass('is-drop-target');
		});
		cell.addEventListener('drop', (event) => {
			const sat = this.dragging;
			if (!sat) return;
			event.preventDefault();
			event.stopPropagation();
			cell.removeClass('is-drop-target');
			this.dragging = null;
			void this.place(sat, project, status);
		});
	}

	// Move first: if the project already has a note with this name, nothing is changed.
	private async place({ file }: Satellite, project: TFolder | null, status: SatelliteStatus) {
		try {
			const sat = getSatellite(this.app, file);
			if (!sat) return;
			if (sat.project?.path !== project?.path) {
				await moveSatellite(this.app, file, project);
				new Notice(project ? `${file.basename} is now orbiting ${project.name}` : `${file.basename} is now drifting`);
			}
			if (getStatus(sat) !== status) await setSatelliteStatus(this.app, file, status);
		} catch (error) {
			new Notice(`Could not move satellite. ${error instanceof Error ? error.message : String(error)}`);
		}
	}
}

// Earliest close date first, then satellites without one, by name.
function byCloseDate(a: Satellite, b: Satellite): number {
	const [first, second] = [a, b].map((sat) => getCloseDate(sat)?.getTime() ?? Number.MAX_SAFE_INTEGER) as [number, number];
	return first - second || a.file.basename.localeCompare(b.file.basename);
}
