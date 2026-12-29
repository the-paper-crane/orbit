import {Plugin} from 'obsidian';
import {DEFAULT_SETTINGS, OrbitSettings, OrbitSettingTab} from "./settings";
import {SATELLITE_ACTIONS, addFolderMenuItems, addSatelliteMenuItems} from "./actions";
import {registerIcons} from "./icons";
import {getSatellite} from "./satellites";
import {BOARD_ICON, OrbitBoardView, VIEW_TYPE_ORBIT_BOARD} from "./ui/board-view";
import {CreateConstellationModal} from "./ui/constellation-modals";
import {OrbitControlView, VIEW_TYPE_ORBIT_CONTROL} from "./ui/control-view";
import {LaunchSatelliteModal} from "./ui/launch-modal";

export default class OrbitPlugin extends Plugin {
	settings: OrbitSettings;

	//
	async onload() {
		await this.loadSettings();
		registerIcons();

		//
		this.registerView(
			VIEW_TYPE_ORBIT_CONTROL,
			(leaf) => new OrbitControlView(leaf, this)
		);
		this.registerView(
			VIEW_TYPE_ORBIT_BOARD,
			(leaf) => new OrbitBoardView(leaf, this)
		);
		
		// 
		this.addRibbonIcon('square', 'Open satellite control panel', () => {
			void this.activateView();
		});
		this.addRibbonIcon(BOARD_ICON, 'Open satellite board', () => {
			void this.openBoard();
		});

		// 
		const statusBarItemEl = this.addStatusBarItem();
		statusBarItemEl.setText('Satellite');

		//
		this.addCommand({
			id: 'launch-satellite',
			name: 'Launch satellite',
			callback: () => {
				new LaunchSatelliteModal(this).open();
			}
		});

		this.addCommand({
			id: 'create-constellation',
			name: 'Create constellation',
			callback: () => {
				new CreateConstellationModal(this.app).open();
			}
		});

		// each command is only offered while a satellite it applies to is open
		for (const action of SATELLITE_ACTIONS) {
			this.addCommand({
				id: action.commandId,
				name: action.commandName,
				checkCallback: (checking) => {
					const file = this.app.workspace.getActiveFile();
					const satellite = file && getSatellite(this.app, file);
					if (!satellite || !action.isAvailable(satellite)) return false;
					if (!checking) action.run(this.app, satellite);
					return true;
				}
			});
		}

		// right-click on a note in the file list or its tab, and inside an open note
		this.registerEvent(this.app.workspace.on('file-menu', (menu, file) => {
			addSatelliteMenuItems(this.app, menu, file);
			addFolderMenuItems(this, menu, file);
		}));
		this.registerEvent(this.app.workspace.on('editor-menu', (menu, _editor, info) => {
			addSatelliteMenuItems(this.app, menu, info.file);
		}));
		
		//
		this.addCommand({
			id: 'open-orbit-control',
			name: 'Open control panel',
			callback: () => {
				void this.activateView();
			}
		});

		this.addCommand({
			id: 'open-orbit-board',
			name: 'Open board',
			callback: () => {
				void this.openBoard();
			}
		});

		// 
		this.addSettingTab(new OrbitSettingTab(this.app, this));

	}

	// open the control panel leaf
	async activateView() {
		const { workspace } = this.app;
		// find the first instance of the control panel, if this exists
		let leaf = workspace.getLeavesOfType(VIEW_TYPE_ORBIT_CONTROL)[0];
		// otherwise, open to satellites
		if (!leaf) {
			// initialise in right sidebar
			const rightLeaf = workspace.getRightLeaf(false);
			if (rightLeaf) {
				leaf = rightLeaf;
				// create panel of type orbit control
				await leaf.setViewState({
					type: VIEW_TYPE_ORBIT_CONTROL,
					active: true,
				});
			}
		}
		// switch to orbit control panel leaf
		if (leaf) {
			void workspace.revealLeaf(leaf);
		}
	}

	// show the board in a main tab, reusing one that is already open
	async openBoard() {
		const { workspace } = this.app;
		let leaf = workspace.getLeavesOfType(VIEW_TYPE_ORBIT_BOARD)[0];
		if (!leaf) {
			leaf = workspace.getLeaf('tab');
			await leaf.setViewState({ type: VIEW_TYPE_ORBIT_BOARD, active: true });
		}
		void workspace.revealLeaf(leaf);
	}

	//
	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData() as Partial<OrbitSettings>);
	}

	//
	async saveSettings() {
		await this.saveData(this.settings);
	}
}
