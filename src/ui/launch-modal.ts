import {App, Modal, Setting} from 'obsidian';

export class LaunchSatelliteModal extends Modal {
	result: string;
	onSubmit: (result: string) => void;

	// set up the modal
	constructor(app: App, onSubmit: (result: string) => void) {
		super(app);
		this.onSubmit = onSubmit;
	}

	// build UI here
	onOpen() {
		const { contentEl } = this;

		contentEl.createEl("h2", { text: "Launch new satellite" });

		new Setting(contentEl)
			.setName("Project name")
			.addText((text) =>
				text.onChange((value) => {
					this.result = value;
				})
			);

		new Setting(contentEl)
			.addButton((btn) =>
				btn
					.setButtonText("Launch")
					.setCta()
					.onClick(() => {
						this.close();
						this.onSubmit(this.result);
					})
			);
	}

	onClose() {
		const { contentEl } = this;
		contentEl.empty();
	}
}
