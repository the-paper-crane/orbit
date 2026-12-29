import {App, TFile, View} from 'obsidian';

// The icon's name in Iconize: "Li" is its Lucide pack.
const SATELLITE_ICON = 'LiSatellite';

// The parts of the Iconize plugin that Orbit uses. Iconize does not publish types.
interface Iconize {
	addFolderIcon(path: string, icon: string): void;
	api: {
		util: {
			dom: {
				createIconNode(plugin: Iconize, path: string, icon: string, options?: {container?: HTMLElement}): void;
			};
		};
	};
}

interface AppWithPlugins extends App {
	plugins?: {plugins: Record<string, unknown>};
}

interface FileExplorerView extends View {
	fileItems?: Record<string, {selfEl?: HTMLElement}>;
}

// Give a satellite its icon in the file list, if Iconize is turned on.
// Iconize keeps the icon with the note when it is moved or renamed.
export function addSatelliteIcon(app: App, file: TFile) {
	const iconize = (app as AppWithPlugins).plugins?.plugins['obsidian-icon-folder'] as Iconize | undefined;
	if (!iconize) return;
	try {
		iconize.addFolderIcon(file.path, SATELLITE_ICON);
		// Saving the icon does not draw it, so add it to each open file list too.
		for (const leaf of app.workspace.getLeavesOfType('file-explorer')) {
			const container = (leaf.view as FileExplorerView).fileItems?.[file.path]?.selfEl;
			if (container) iconize.api.util.dom.createIconNode(iconize, file.path, SATELLITE_ICON, {container});
		}
	} catch (error) {
		// The satellite has launched either way; a missing icon should not look like a failure.
		console.warn('Orbit could not set the satellite icon', error);
	}
}
