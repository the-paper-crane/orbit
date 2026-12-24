import {App, FuzzySuggestModal, Notice, TFolder} from 'obsidian';
import {Satellite, getProjectFolders, prepareSatellitePath} from '../satellites';

export class AttachSatelliteModal extends FuzzySuggestModal<TFolder> {
	constructor(app: App, private satellite: Satellite) {
		super(app);
		this.setPlaceholder("Choose a project to orbit");
	}

	getItems(): TFolder[] {
		return getProjectFolders(this.app);
	}

	getItemText(folder: TFolder): string {
		return folder.path;
	}

	onChooseItem(folder: TFolder) {
		void this.attach(folder);
	}

	private async attach(folder: TFolder) {
		const { file } = this.satellite;
		try {
			const path = await prepareSatellitePath(this.app, file.name, folder);
			// renameFile also updates links to the note.
			await this.app.fileManager.renameFile(file, path);
			new Notice(`${file.basename} is now orbiting ${folder.name}`);
		} catch (error) {
			new Notice(`Could not attach satellite. ${error instanceof Error ? error.message : String(error)}`);
		}
	}
}
