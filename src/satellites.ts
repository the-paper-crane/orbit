import {App, FrontMatterCache, Notice, TFile} from 'obsidian';

export interface Satellite {
	file: TFile;
	frontmatter: FrontMatterCache;
}

export function getSatellites(app: App): Satellite[] {
	const satellites: Satellite[] = [];
	for (const file of app.vault.getMarkdownFiles()) {
		const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
		if (frontmatter && frontmatter.type === 'satellite') {
			satellites.push({file, frontmatter});
		}
	}
	return satellites;
}

export async function createSatelliteNote(app: App, projectTitle: string) {
	//
	const fileName = `SAT-${projectTitle}.md`;
	const today = new Date().toISOString().split('T')[0];

	//
	const frontmatter = [
		'---',
		'type: satellite',
		'satellite-id: SAT-001',
		`project: ${projectTitle}`,
		'status: active',
		'constellation:',
		`launched: ${today}`,
		'---',
		''
	].join('\n');
	const content = `${frontmatter}`

	//
	try {
		await app.vault.create(fileName, content);
		new Notice(`Launching SAT-${projectTitle}...`);
	} catch(error) {
		new Notice(`Satellite already in orbit. \n ${String(error)}`);
	}
}
