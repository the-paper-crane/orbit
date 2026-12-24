import {ItemView, TFolder, WorkspaceLeaf, debounce} from 'obsidian';
import {Satellite, getSatellites, isDecommissioned} from '../satellites';

export const VIEW_TYPE_ORBIT_CONTROL = "orbit-control-panel";

export class OrbitControlView extends ItemView {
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
		contentEl.createEl("h4", { text: "Satellite control panel" });
		this.listEl = contentEl.createEl("div", { cls: "orbit-satellite-list" });
		this.renderSatellites();

		const refresh = debounce(() => this.renderSatellites(), 200, true);
		this.registerEvent(this.app.metadataCache.on('changed', refresh));
		this.registerEvent(this.app.metadataCache.on('resolved', refresh));
		this.registerEvent(this.app.vault.on('rename', refresh));
		this.registerEvent(this.app.vault.on('delete', refresh));
	}

	private renderSatellites() {
		const container = this.listEl;
		container.empty();

		const satellites = getSatellites(this.app)
			.sort((a, b) => a.file.basename.localeCompare(b.file.basename));

		if (satellites.length === 0) {
			container.createEl("p", {
				text: "Orbit is empty. Launch to start...",
				cls: "orbit-empty-state"
			});
			return;
		}

		const active = satellites.filter((sat) => sat.frontmatter.status === 'active');
		container.createEl("div", {
			text: `Active satellites: ${active.length}`,
			cls: "orbit-header"
		});

		const drifting: Satellite[] = [];
		const projects = new Map<string, { folder: TFolder, satellites: Satellite[] }>();
		for (const sat of satellites) {
			if (isDecommissioned(sat)) continue;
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
		const item = container.createEl("div", { cls: "tree-item-self is-clickable orbit-satellite-item" });
		const inner = item.createEl("div", { cls: "tree-item-inner" });
		inner.createEl("span", {
			text: String(sat.frontmatter.project ?? sat.file.basename),
			cls: "tree-item-inner-text"
		});

		const isActive = sat.frontmatter.status === 'active';
		const state = isDecommissioned(sat) ? 'decommissioned' : !sat.project ? 'drifting' : isActive ? 'active' : 'inactive';
		const flair = item.createEl("div", { cls: "tree-item-flair-outer" });
		const indicator = flair.createEl("span", {
			cls: `orbit-status-indicator is-${state}`,
			attr: { 'aria-label': state.charAt(0).toUpperCase() + state.slice(1) }
		});
		const svg = indicator.createSvg("svg", {
			attr: { width: "12", height: "12", viewBox: "0 0 12 12" }
		});
		svg.createSvg("circle", { attr: { cx: "6", cy: "6", r: "5" } });

		item.addEventListener('click', () => {
			void this.app.workspace.getLeaf().openFile(sat.file);
		});
	}
}
