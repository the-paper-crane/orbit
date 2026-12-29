import {ItemView, Menu, Notice, TFile, ViewStateResult, WorkspaceLeaf, debounce} from 'obsidian';
import {addSatelliteMenuItems} from '../actions';
import {getConstellations, setConstellation} from '../constellations';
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

type Grouping = 'project' | 'constellation';

interface BoardRow {
	// Remembers whether the row is collapsed: the path of its folder or note, or a constant below.
	key: string;
	name: string;
	path?: string;
	satellites: Satellite[];
	// Put a satellite in this row, and return what to tell the user.
	place: (file: TFile) => Promise<string>;
}

// Rows for satellites outside every group. No folder or note can have these paths.
const DRIFTING = '';
const NO_CONSTELLATION = '/';

export class OrbitBoardView extends ItemView {
	private summaryEl: HTMLElement;
	private gridEl: HTMLElement;
	private groupingEl: HTMLSelectElement;
	private grouping: Grouping = 'project';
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

	// The grouping and collapsed rows are saved with the workspace, so they survive a restart.
	getState(): Record<string, unknown> {
		return { ...super.getState(), grouping: this.grouping, collapsed: [...this.collapsed] };
	}

	async setState(state: unknown, result: ViewStateResult) {
		const { grouping, collapsed } = (state ?? {}) as { grouping?: unknown, collapsed?: unknown };
		if (grouping === 'project' || grouping === 'constellation') this.grouping = grouping;
		if (Array.isArray(collapsed)) {
			this.collapsed = new Set(collapsed.filter((key): key is string => typeof key === 'string'));
		}
		this.renderBoard();
		await super.setState(state, result);
	}

	async onOpen() {
		const { contentEl } = this;
		contentEl.empty();

		const header = contentEl.createEl("div", { cls: "orbit-header" });
		const heading = header.createEl("div");
		heading.createEl("div", { text: "Orbit board", cls: "orbit-title" });
		this.summaryEl = heading.createEl("div", { cls: "orbit-summary" });
		const controls = header.createEl("div", { cls: "orbit-board-controls" });
		this.groupingEl = controls.createEl("select", { cls: "dropdown", attr: { 'aria-label': "Group satellites by" } });
		this.groupingEl.createEl("option", { text: "By project", attr: { value: "project" } });
		this.groupingEl.createEl("option", { text: "By constellation", attr: { value: "constellation" } });
		this.groupingEl.addEventListener('change', () => {
			this.grouping = this.groupingEl.value as Grouping;
			this.renderBoard();
			this.app.workspace.requestSaveLayout();
		});
		controls.createEl("button", { text: "Launch", cls: "mod-cta" })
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
		this.groupingEl.value = this.grouping;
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

		const rows = this.grouping === 'project' ? this.getProjectRows(satellites) : this.getConstellationRows(satellites);
		for (const row of rows) this.renderRow(row);

		this.contentEl.scrollTop = scrollTop;
		if (focused !== undefined) {
			this.gridEl.querySelectorAll<HTMLElement>('.orbit-board-card').forEach((card) => {
				if (card.dataset.path === focused) card.focus();
			});
		}
	}

	private getProjectRows(satellites: Satellite[]): BoardRow[] {
		const projects = new Map(satellites.flatMap(({ project }) => project ? [[project.path, project] as const] : []));
		const rows: BoardRow[] = [...projects.values()]
			.sort((a, b) => a.path.localeCompare(b.path))
			.map((project) => ({
				key: project.path,
				name: project.name,
				path: project.path,
				satellites: satellites.filter((sat) => sat.project?.path === project.path),
				place: async (file) => {
					await moveSatellite(this.app, file, project);
					return `${file.basename} is now orbiting ${project.name}`;
				}
			}));
		// Always shown, so a satellite can be dragged out of its project.
		rows.push({
			key: DRIFTING,
			name: "Drifting",
			satellites: satellites.filter((sat) => !sat.project),
			place: async (file) => {
				await moveSatellite(this.app, file, null);
				return `${file.basename} is now drifting`;
			}
		});
		return rows;
	}

	// Constellations without satellites are shown too, so the first one can be dragged in.
	private getConstellationRows(satellites: Satellite[]): BoardRow[] {
		const rows: BoardRow[] = getConstellations(this.app).map((constellation) => ({
			key: constellation.path,
			name: constellation.basename,
			path: constellation.path,
			satellites: satellites.filter((sat) => sat.constellation?.path === constellation.path),
			place: async (file) => {
				await setConstellation(this.app, file, constellation);
				return `${file.basename} joined ${constellation.basename}`;
			}
		}));
		rows.push({
			key: NO_CONSTELLATION,
			name: "No constellation",
			satellites: satellites.filter((sat) => !sat.constellation),
			place: async (file) => {
				await setConstellation(this.app, file, null);
				return `${file.basename} left its constellation`;
			}
		});
		return rows;
	}

	private renderRow(group: BoardRow) {
		const { key, name, path, satellites } = group;
		const row = this.gridEl.createEl("details", { cls: "orbit-board-row" });
		row.open = !this.collapsed.has(key);
		row.addEventListener('toggle', () => {
			if (row.open !== this.collapsed.has(key)) return;
			if (row.open) this.collapsed.delete(key);
			else this.collapsed.add(key);
			this.app.workspace.requestSaveLayout();
		});

		const summary = row.createEl("summary", { cls: key === DRIFTING ? "orbit-is-drifting" : "" });
		if (path) summary.setAttr('aria-label', path);
		if (key === DRIFTING) renderIndicator(summary, { 'aria-hidden': "true" });
		summary.createEl("span", { text: name });
		summary.createEl("span", { text: String(satellites.length), cls: "orbit-board-count" });

		const cells = row.createEl("div", { cls: "orbit-board-columns" });
		for (const { status } of COLUMNS) {
			const cell = cells.createEl("div", { cls: "orbit-board-cell" });
			this.acceptDrops(cell, group, status);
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
		// The row no longer says which project this is, so the card does.
		if (this.grouping === 'constellation' && sat.project && sat.project.name !== row.name) {
			card.createEl("div", { text: sat.project.name, cls: "orbit-board-project" });
		}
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
			void this.place(sat, null, next.status);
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

	private acceptDrops(cell: HTMLElement, group: BoardRow, status: SatelliteStatus) {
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
			void this.place(sat, group.satellites.includes(sat) ? null : group, status);
		});
	}

	// Pass a row only when it changes. The row goes first: if a project already has a note
	// with this name, nothing is changed.
	private async place({ file }: Satellite, row: BoardRow | null, status: SatelliteStatus) {
		try {
			const sat = getSatellite(this.app, file);
			if (!sat) return;
			if (row) new Notice(await row.place(file));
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
