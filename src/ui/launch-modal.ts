import {App, Modal, Notice, Setting, TFolder, normalizePath} from 'obsidian';
import {createSatelliteNote} from '../satellites';
import {FolderSuggest} from './folder-suggest';

export class LaunchSatelliteModal extends Modal {
	private titleInput: HTMLInputElement;
	private folderInput: HTMLInputElement;
	private errorEl: HTMLElement;
	private launching = false;

	constructor(app: App, private project?: TFolder) {
		super(app);
	}

	onOpen() {
		const { contentEl } = this;
		this.setTitle("Launch new satellite");

		new Setting(contentEl)
			.setName("Satellite name")
			.addText((text) => {
				this.titleInput = text.inputEl;
				text.inputEl.addEventListener('keydown', (event) => {
					if (event.key === 'Enter' && !event.isComposing) {
						event.preventDefault();
						void this.launch();
					}
				});
			});

		new Setting(contentEl)
			.setName("Project folder")
			.setDesc("Optional. Leave empty to let the satellite drift.")
			.addText((text) => {
				this.folderInput = text.inputEl;
				if (this.project) text.setValue(this.project.path);
				new FolderSuggest(this.app, text.inputEl);
			});

		this.errorEl = contentEl.createEl("p", { cls: "orbit-error", attr: { role: "alert" } });

		new Setting(contentEl)
			.addButton((btn) =>
				btn
					.setButtonText("Launch")
					.setCta()
					.onClick(() => void this.launch())
			);

		this.titleInput.focus();
	}

	onClose() {
		this.contentEl.empty();
	}

	private getProject(): TFolder | null {
		const value = this.folderInput.value.trim();
		if (!value) return null;
		const folder = this.app.vault.getFolderByPath(normalizePath(value));
		if (!folder) throw new Error(`There is no folder called "${value}".`);
		return folder.isRoot() ? null : folder;
	}

	private async launch() {
		if (this.launching) return;
		this.launching = true;
		this.errorEl.empty();
		try {
			const file = await createSatelliteNote(this.app, this.titleInput.value, this.getProject());
			new Notice(`Launched ${file.basename}`);
			this.close();
		} catch (error) {
			this.errorEl.setText(error instanceof Error ? error.message : String(error));
		} finally {
			this.launching = false;
		}
	}
}
