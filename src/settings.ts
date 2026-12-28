import {App, PluginSettingTab, Setting} from "obsidian";
import type OrbitPlugin from "./main";
import {PRIORITIES, Priority, STATUS_PROPERTY, SatelliteOptions} from "./satellites";
import {renderSatelliteRow} from "./ui/satellite-row";

export interface OrbitSettings {
	closeDate: boolean;
	priority: boolean;
	defaultPriority: Priority;
	starterChecklist: boolean;
	checklist: string;
}

export const DEFAULT_SETTINGS: OrbitSettings = {
	closeDate: true,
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
		close: settings.closeDate ? '' : undefined,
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
			.setName('Close date')
			.setDesc('Set a due date at launch.')
			.addToggle((toggle) => toggle
				.setValue(settings.closeDate)
				.onChange((value) => this.save({ closeDate: value })));

		new Setting(containerEl)
			.setName('Priority')
			.setDesc('Rank satellites as low, medium or high.')
			.addToggle((toggle) => toggle
				.setValue(settings.priority)
				.onChange(async (value) => {
					await this.save({ priority: value });
					this.display();
				}));

		if (settings.priority) {
			new Setting(containerEl)
				.setName('Default priority')
				.setDesc('Preselected at launch.')
				.addDropdown((dropdown) => dropdown
					.addOptions(priorityLabels())
					.setValue(settings.defaultPriority)
					.onChange((value) => this.save({ defaultPriority: value as Priority })));
		}

		new Setting(containerEl).setName('Starter checklist').setHeading();

		new Setting(containerEl)
			.setName('Add a starter checklist')
			.setDesc('Start every satellite with the same tasks.')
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
				.setDesc('One per line.')
				.addTextArea((area) => {
					area.inputEl.rows = 5;
					area
						.setValue(settings.checklist)
						.onChange((value) => this.save({ checklist: value }));
				});
		}

		new Setting(containerEl).setName('Preview').setHeading();
		containerEl.createEl('p', {
			text: 'How your next satellite will look. Existing ones stay as they are.',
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
		const {close, priority, tasks = []} = getLaunchDefaults(this.plugin.settings);
		this.previewEl.empty();

		const note = this.previewEl.createDiv({ cls: 'orbit-preview-card' });
		note.createDiv({ text: 'SAT-Essay', cls: 'orbit-preview-title' });
		const property = (name: string, value: string) => {
			const row = note.createDiv({ cls: 'orbit-preview-property' });
			row.createSpan({ text: name });
			row.createSpan({ text: value });
		};
		property(STATUS_PROPERTY, 'active');
		if (close !== undefined) property('close', 'chosen at launch');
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
