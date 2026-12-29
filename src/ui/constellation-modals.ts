import {App, FuzzySuggestModal, Modal, Notice, Setting, TFile, normalizePath} from 'obsidian';
import {createConstellationNote, getConstellations, setConstellation} from '../constellations';
import {Satellite} from '../satellites';
import {FolderSuggest} from './folder-suggest';

// Creates a constellation note, and adds a satellite to it when one is given.
export class CreateConstellationModal extends Modal {
	private nameInput: HTMLInputElement;
	private folderInput: HTMLInputElement;
	private errorEl: HTMLElement;
	private creating = false;

	constructor(app: App, private satellite?: Satellite) {
		super(app);
	}

	onOpen() {
		const { contentEl } = this;
		this.setTitle("Create constellation");

		new Setting(contentEl)
			.setName("Constellation name")
			.setDesc("The goal its satellites work towards.")
			.addText((text) => {
				this.nameInput = text.inputEl;
				text.inputEl.addEventListener('keydown', (event) => {
					if (event.key === 'Enter' && !event.isComposing) {
						event.preventDefault();
						void this.create();
					}
				});
			});

		new Setting(contentEl)
			.setName("Folder")
			.setDesc("Optional. Where to keep its note.")
			.addText((text) => {
				this.folderInput = text.inputEl;
				new FolderSuggest(this.app, text.inputEl);
			});

		this.errorEl = contentEl.createEl("p", { cls: "orbit-error", attr: { role: "alert" } });

		new Setting(contentEl)
			.addButton((btn) => btn
				.setButtonText("Create")
				.setCta()
				.onClick(() => void this.create()));

		this.nameInput.focus();
	}

	onClose() {
		this.contentEl.empty();
	}

	private async create() {
		if (this.creating) return;
		this.creating = true;
		this.errorEl.empty();
		try {
			const value = this.folderInput.value.trim();
			const folder = value ? this.app.vault.getFolderByPath(normalizePath(value)) : null;
			if (value && !folder) throw new Error(`There is no folder called "${value}".`);
			const file = await createConstellationNote(this.app, this.nameInput.value, folder?.isRoot() ? null : folder);
			this.close();
			new Notice(`Created ${file.basename}`);
			if (this.satellite) await joinConstellation(this.app, this.satellite, file);
		} catch (error) {
			this.errorEl.setText(error instanceof Error ? error.message : String(error));
		} finally {
			this.creating = false;
		}
	}
}

const CREATE_NEW = 'create-new';

export class ChooseConstellationModal extends FuzzySuggestModal<TFile | typeof CREATE_NEW> {
	constructor(app: App, private satellite: Satellite) {
		super(app);
		this.setPlaceholder("Choose a constellation to join");
	}

	getItems() {
		return [...getConstellations(this.app), CREATE_NEW] as (TFile | typeof CREATE_NEW)[];
	}

	getItemText(item: TFile | typeof CREATE_NEW): string {
		return item === CREATE_NEW ? "Create new constellation..." : item.basename;
	}

	onChooseItem(item: TFile | typeof CREATE_NEW) {
		if (item === CREATE_NEW) new CreateConstellationModal(this.app, this.satellite).open();
		else void joinConstellation(this.app, this.satellite, item);
	}
}

// Join a constellation, or pass null to leave the current one.
export async function joinConstellation(app: App, { file }: Satellite, constellation: TFile | null) {
	try {
		await setConstellation(app, file, constellation);
		new Notice(constellation ? `${file.basename} joined ${constellation.basename}` : `${file.basename} left its constellation`);
	} catch (error) {
		new Notice(`Could not update satellite. ${error instanceof Error ? error.message : String(error)}`);
	}
}
