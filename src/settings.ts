import {App, PluginSettingTab, Setting} from "obsidian";
import type OrbitPlugin from "./main";
import {PRIORITIES, Priority, SatelliteOptions} from "./satellites";
import {renderSatelliteRow} from "./ui/satellite-row";

export interface OrbitSettings {
	splashdown: boolean;
	priority: boolean;
	defaultPriority: Priority;
	starterChecklist: boolean;
	checklist: string;
}

export const DEFAULT_SETTINGS: OrbitSettings = {
	splashdown: true,
	priority: false,
	defaultPriority: 'medium',
	starterChecklist: true,
	checklist: 'Read the brief\nPlan the work\nFinal check'
}

// One task per line; list markers are dropped in case someone pastes a real checklist.
export function getStarterTasks(settings: OrbitSettings): string[] {
	if (!settings.starterChecklist) return [];
	return settings.checklist.split('\n')
		.map((line) => line.trim().replace(/^[-*+]\s+(\[.\]\s*)?/, ''))
		.filter((task) => task !== '');
}

// What a new satellite gets before anything is chosen in the launch window.
export function getLaunchDefaults(settings: OrbitSettings): SatelliteOptions {
	return {
		splashdown: settings.splashdown ? '' : undefined,
		priority: settings.priority ? settings.defaultPriority : undefined,
		tasks: getStarterTasks(settings)
	};
}

export function priorityLabels(): Record<string, string> {
	return Object.fromEntries(PRIORITIES.map((value) => [value, value.charAt(0).toUpperCase() + value.slice(1)]));
}

export class OrbitSettingTab extends PluginSettingTab {
	plugin: OrbitPlugin;
	private previewEl: HTMLElement;

	constructor(app: App, plugin: OrbitPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const {containerEl} = this;
		const {settings} = this.plugin;
		containerEl.empty();

		new Setting(containerEl).setName('New satellites').setHeading();

		new Setting(containerEl)
			.setName('Splashdown')
			.setDesc('The date a satellite is due back. Pick it when you launch, or leave it blank.')
			.addToggle((toggle) => toggle
				.setValue(settings.splashdown)
				.onChange((value) => this.save({ splashdown: value })));

		new Setting(containerEl)
			.setName('Priority')
			.setDesc('Mark how important each satellite is.')
			.addToggle((toggle) => toggle
				.setValue(settings.priority)
				.onChange(async (value) => {
					await this.save({ priority: value });
					this.display();
				}));

		if (settings.priority) {
			new Setting(containerEl)
				.setName('Default priority')
				.setDesc('You can change it when you launch.')
				.addDropdown((dropdown) => dropdown
					.addOptions(priorityLabels())
					.setValue(settings.defaultPriority)
					.onChange((value) => this.save({ defaultPriority: value as Priority })));
		}

		new Setting(containerEl).setName('Starter checklist').setHeading();

		new Setting(containerEl)
			.setName('Add a starter checklist')
			.setDesc('Every new satellite launches with these tasks, ready to tick.')
			.addToggle((toggle) => toggle
				.setValue(settings.starterChecklist)
				.onChange(async (value) => {
					await this.save({ starterChecklist: value });
					this.display();
				}));

		if (settings.starterChecklist) {
			new Setting(containerEl)
				.setClass('orbit-checklist-setting')
				.setName('Tasks')
				.setDesc('One task per line.')
				.addTextArea((area) => {
					area.inputEl.rows = 5;
					area
						.setValue(settings.checklist)
						.onChange((value) => this.save({ checklist: value }));
				});
		}

		new Setting(containerEl).setName('Preview').setHeading();
		containerEl.createEl('p', {
			text: 'The next satellite you launch, as a note and in the control panel. Existing satellites stay as they are.',
			cls: 'setting-item-description orbit-preview-intro'
		});
		this.previewEl = containerEl.createDiv({ cls: 'orbit-preview' });
		this.renderPreview();
	}

	private async save(changes: Partial<OrbitSettings>) {
		Object.assign(this.plugin.settings, changes);
		this.renderPreview();
		await this.plugin.saveSettings();
	}

	private renderPreview() {
		const {splashdown, priority, tasks = []} = getLaunchDefaults(this.plugin.settings);
		this.previewEl.empty();

		const note = this.previewEl.createDiv({ cls: 'orbit-preview-card' });
		note.createDiv({ text: 'SAT-Essay', cls: 'orbit-preview-title' });
		const property = (name: string, value: string) => {
			const row = note.createDiv({ cls: 'orbit-preview-property' });
			row.createSpan({ text: name });
			row.createSpan({ text: value });
		};
		property('status', 'active');
		if (splashdown !== undefined) property('splashdown', 'chosen at launch');
		if (priority !== undefined) property('priority', priority);
		for (const task of tasks) {
			const row = note.createDiv({ cls: 'orbit-preview-task' });
			row.createSpan({ cls: 'orbit-preview-checkbox' });
			row.createSpan({ text: task });
		}

		const panel = this.previewEl.createDiv({ cls: 'orbit-preview-card' });
		panel.createDiv({ text: 'COM1011', cls: 'orbit-group-name' });
		renderSatelliteRow(panel, { name: 'Essay', state: 'active', done: 0, total: tasks.length });
	}
}
