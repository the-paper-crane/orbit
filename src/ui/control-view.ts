import {ItemView, Menu, TFolder, WorkspaceLeaf, debounce} from 'obsidian';
import {addSatelliteMenuItems} from '../actions';
import {Satellite, getSatellites, isDecommissioned} from '../satellites';
import {LaunchSatelliteModal} from './launch-modal';

export const VIEW_TYPE_ORBIT_CONTROL = "orbit-control-panel";

// With more tasks than this, segments get too thin to read, so show a plain bar.
const MAX_SEGMENTS = 20;

export class OrbitControlView extends ItemView {
	private summaryEl: HTMLElement;
	private listEl: HTMLElement;
	private showDecommissioned = false;

	constructor(leaf: WorkspaceLeaf) {
		super(leaf);
	}

	getViewType() {
		return VIEW_TYPE_ORBIT_CONTROL;
	}

	getDisplayText() {
		return "Orbit";
	}

	getIcon() {
		return "satellite";
	}

	async onOpen() {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("orbit-control-panel");

		const header = contentEl.createEl("div", { cls: "orbit-header" });
		const heading = header.createEl("div", { cls: "orbit-heading" });
		heading.createEl("div", { text: "Orbit", cls: "orbit-title" });
		this.summaryEl = heading.createEl("div", { cls: "orbit-summary" });
		header.createEl("button", { text: "Launch", cls: "mod-cta" })
			.addEventListener('click', () => new LaunchSatelliteModal(this.app).open());

		this.listEl = contentEl.createEl("div", { cls: "orbit-satellite-list" });
		this.renderSatellites();

		const refresh = debounce(() => this.renderSatellites(), 200, true);
		this.registerEvent(this.app.metadataCache.on('changed', refresh));
		this.registerEvent(this.app.metadataCache.on('resolved', refresh));
		this.registerEvent(this.app.vault.on('rename', refresh));
		this.registerEvent(this.app.vault.on('delete', refresh));
		this.registerEvent(this.app.workspace.on('file-open', refresh));
	}

	private renderSatellites() {
		const container = this.listEl;
		const scrollTop = this.contentEl.scrollTop;
		container.empty();
		this.renderList(container);
		this.contentEl.scrollTop = scrollTop;
	}

	private renderList(container: HTMLElement) {
		const satellites = getSatellites(this.app)
			.sort((a, b) => a.file.basename.localeCompare(b.file.basename));

		const inService = satellites.filter((sat) => !isDecommissioned(sat));
		const active = inService.filter((sat) => sat.frontmatter.status === 'active');
		const done = inService.reduce((sum, sat) => sum + sat.progress.done, 0);
		const total = inService.reduce((sum, sat) => sum + sat.progress.total, 0);
		this.summaryEl.setText(`${active.length} active` + (total > 0 ? `, ${done} of ${total} tasks done` : ''));

		if (satellites.length === 0) {
			container.createEl("p", {
				text: "Orbit is empty. Launch to start...",
				cls: "orbit-empty-state"
			});
			return;
		}

		const drifting: Satellite[] = [];
		const projects = new Map<string, { folder: TFolder, satellites: Satellite[] }>();
		for (const sat of inService) {
			if (!sat.project) {
				drifting.push(sat);
				continue;
			}
			const group = projects.get(sat.project.path) ?? { folder: sat.project, satellites: [] };
			group.satellites.push(sat);
			projects.set(sat.project.path, group);
		}

		const groups = [...projects.values()]
			.sort((a, b) => a.folder.path.localeCompare(b.folder.path));
		for (const group of groups) {
			this.renderGroup(container, group.folder.name, group.satellites, group.folder.path);
		}
		if (drifting.length > 0) {
			this.renderGroup(container, "Drifting", drifting);
		}
		this.renderDecommissioned(container, satellites.filter(isDecommissioned));
	}

	private renderDecommissioned(container: HTMLElement, satellites: Satellite[]) {
		if (satellites.length === 0) return;
		const details = container.createEl("details", { cls: "orbit-group" });
		details.open = this.showDecommissioned;
		// remember the choice, because the list is rebuilt on every refresh
		details.addEventListener('toggle', () => {
			this.showDecommissioned = details.open;
		});
		details.createEl("summary", {
			text: `Decommissioned (${satellites.length})`,
			cls: "orbit-group-name"
		});
		for (const sat of satellites) this.renderSatellite(details, sat);
	}

	private renderGroup(container: HTMLElement, name: string, satellites: Satellite[], path?: string) {
		const group = container.createEl("div", { cls: "orbit-group" });
		const heading = group.createEl("div", { text: name, cls: "orbit-group-name" });
		if (path) heading.setAttr('aria-label', path);
		for (const sat of satellites) this.renderSatellite(group, sat);
	}

	private renderSatellite(container: HTMLElement, sat: Satellite) {
		const { done, total } = sat.progress;
		const decommissioned = isDecommissioned(sat);
		const state = decommissioned ? 'decommissioned'
			: !sat.project ? 'drifting'
			: sat.frontmatter.status === 'active' ? 'active' : 'inactive';

		const item = container.createEl("div", {
			cls: `tree-item-self is-clickable orbit-satellite-item orbit-is-${state}`,
			attr: { role: "button", tabindex: "0" }
		});
		item.toggleClass('is-active', this.app.workspace.getActiveFile() === sat.file);

		const indicator = item.createEl("span", {
			cls: "orbit-status-indicator",
			attr: { role: "img", 'aria-label': state.charAt(0).toUpperCase() + state.slice(1) }
		});
		indicator.createSvg("svg", { attr: { width: "14", height: "14", viewBox: "0 0 14 14" } })
			.createSvg("circle", { attr: { cx: "7", cy: "7", r: "5.75" } });

		const body = item.createEl("div", { cls: "orbit-satellite-body" });
		const line = body.createEl("div", { cls: "orbit-satellite-line" });
		line.createEl("span", {
			text: String(sat.frontmatter.project ?? sat.file.basename),
			cls: "orbit-satellite-name"
		});
		line.createEl("span", {
			text: total === 0 ? "No tasks"
				: done === total && !decommissioned ? "Mission complete"
				: `${done}/${total}`,
			cls: "orbit-satellite-count"
		});
		if (total > 0) this.renderProgress(body, done, total);

		const open = () => void this.app.workspace.getLeaf().openFile(sat.file);
		item.addEventListener('click', open);
		item.addEventListener('contextmenu', (event) => {
			event.preventDefault();
			const menu = new Menu();
			addSatelliteMenuItems(this.app, menu, sat.file);
			menu.showAtMouseEvent(event);
		});
		item.addEventListener('keydown', (event) => {
			if (event.key !== 'Enter' && event.key !== ' ') return;
			event.preventDefault();
			open();
		});
	}

	private renderProgress(container: HTMLElement, done: number, total: number) {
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
}
