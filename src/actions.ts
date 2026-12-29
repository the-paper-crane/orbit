import {App, Menu, Notice, TAbstractFile, TFile, TFolder} from 'obsidian';
import type OrbitPlugin from './main';
import {Satellite, getProjectFolders, getSatellite, isDecommissioned, setSatelliteStatus} from './satellites';
import {AttachSatelliteModal} from './ui/attach-modal';
import {ChooseConstellationModal, joinConstellation} from './ui/constellation-modals';
import {LaunchSatelliteModal} from './ui/launch-modal';

interface SatelliteAction {
	commandId: string;
	commandName: string;
	menuTitle: string;
	icon: string;
	isAvailable: (satellite: Satellite) => boolean;
	run: (app: App, satellite: Satellite) => void;
}

// Shared by the command palette and every right-click menu.
export const SATELLITE_ACTIONS: SatelliteAction[] = [
	{
		commandId: 'attach-satellite',
		commandName: 'Attach satellite to project',
		menuTitle: 'Attach to project',
		// Plain "folder" is Obsidian's old name for the open folder icon.
		icon: 'lucide-folder',
		isAvailable: (satellite) => !satellite.project,
		run: (app, satellite) => new AttachSatelliteModal(app, satellite).open()
	},
	{
		commandId: 'add-to-constellation',
		commandName: 'Add satellite to constellation',
		menuTitle: 'Add to constellation',
		icon: 'orbit-star-plus',
		isAvailable: (satellite) => !satellite.constellation,
		run: (app, satellite) => new ChooseConstellationModal(app, satellite).open()
	},
	{
		commandId: 'leave-constellation',
		commandName: 'Remove satellite from constellation',
		menuTitle: 'Remove from constellation',
		icon: 'orbit-star-minus',
		isAvailable: (satellite) => satellite.constellation !== null,
		run: (app, satellite) => void joinConstellation(app, satellite, null)
	},
	{
		commandId: 'decommission-satellite',
		commandName: 'Decommission satellite',
		menuTitle: 'Decommission satellite',
		icon: 'package',
		isAvailable: (satellite) => !isDecommissioned(satellite),
		run: (app, satellite) => void changeStatus(app, satellite, 'decommissioned')
	},
	{
		commandId: 'reactivate-satellite',
		commandName: 'Reactivate satellite',
		menuTitle: 'Reactivate satellite',
		icon: 'undo-2',
		isAvailable: isDecommissioned,
		run: (app, satellite) => void changeStatus(app, satellite, 'active')
	}
];

// Adds nothing unless the file is a satellite.
export function addSatelliteMenuItems(app: App, menu: Menu, file: TAbstractFile | null) {
	const satellite = file instanceof TFile ? getSatellite(app, file) : null;
	if (!satellite) return;
	for (const action of SATELLITE_ACTIONS) {
		if (!action.isAvailable(satellite)) continue;
		menu.addItem((item) => item
			.setSection('orbit')
			.setTitle(action.menuTitle)
			.setIcon(action.icon)
			.onClick(() => action.run(app, satellite)));
	}
}

// Adds nothing unless the file is a folder that satellites can orbit.
export function addFolderMenuItems(plugin: OrbitPlugin, menu: Menu, file: TAbstractFile) {
	if (!(file instanceof TFolder) || file.isRoot() || !getProjectFolders(plugin.app).includes(file)) return;
	menu.addItem((item) => item
		.setSection('orbit')
		.setTitle('Launch satellite here')
		.setIcon('satellite')
		.onClick(() => new LaunchSatelliteModal(plugin, file).open()));
}

async function changeStatus(app: App, { file }: Satellite, status: 'active' | 'decommissioned') {
	try {
		await setSatelliteStatus(app, file, status);
		new Notice(`${file.basename} ${status === 'active' ? 'reactivated' : 'decommissioned'}`);
	} catch (error) {
		new Notice(`Could not update satellite. ${String(error)}`);
	}
}
