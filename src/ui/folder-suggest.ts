import {AbstractInputSuggest, TFolder} from 'obsidian';
import {getProjectFolders} from '../satellites';

export class FolderSuggest extends AbstractInputSuggest<TFolder> {
	protected getSuggestions(query: string): TFolder[] {
		const search = query.trim().toLowerCase();
		return getProjectFolders(this.app)
			.filter((folder) => folder.path.toLowerCase().includes(search));
	}

	renderSuggestion(folder: TFolder, el: HTMLElement) {
		el.setText(folder.path);
	}

	selectSuggestion(folder: TFolder) {
		this.setValue(folder.path);
		this.close();
	}
}
