import {Notice, Plugin} from 'obsidian';
import {DEFAULT_SETTINGS, OrbitSettings, OrbitSettingTab} from "./settings";
import {getSatellite} from "./satellites";
import {AttachSatelliteModal} from "./ui/attach-modal";
import {OrbitControlView, VIEW_TYPE_ORBIT_CONTROL} from "./ui/control-view";
import {LaunchSatelliteModal} from "./ui/launch-modal";

export default class OrbitPlugin extends Plugin {
	settings: OrbitSettings;

	//
	async onload() {
		await this.loadSettings();

		//
		this.registerView(
			VIEW_TYPE_ORBIT_CONTROL,
			(leaf) => new OrbitControlView(leaf)
		);
		
		// 
		this.addRibbonIcon('satellite', 'Orbit', () => {
			// 
			new Notice('Orbit');
		});

		// 
		const statusBarItemEl = this.addStatusBarItem();
		statusBarItemEl.setText('Satellite');

		//
		this.addCommand({
			id: 'launch-satellite',
			name: 'Launch satellite',
			callback: () => {
				new LaunchSatelliteModal(this.app).open();
			}
		});

		// only offered while a drifting satellite is open
		this.addCommand({
			id: 'attach-satellite',
			name: 'Attach satellite to project',
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				const satellite = file && getSatellite(this.app, file);
				if (!satellite || satellite.project) return false;
				if (!checking) new AttachSatelliteModal(this.app, satellite).open();
				return true;
			}
		});
		
		//
		this.addCommand({
			id: 'open-orbit-control',
			name: 'Open control panel',
			callback: () => {
				void this.activateView();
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

	//
	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData() as Partial<OrbitSettings>);
	}

	//
	async saveSettings() {
		await this.saveData(this.settings);
	}
}
