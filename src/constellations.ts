import {App, TFile, TFolder} from 'obsidian';
import {getSatellites, toSafeName} from './satellites';

// Notes marked as constellations, plus any other note a satellite already links to as one.
export function getConstellations(app: App): TFile[] {
	const found = new Set(app.vault.getMarkdownFiles()
		.filter((file) => app.metadataCache.getFileCache(file)?.frontmatter?.type === 'constellation'));
	for (const {constellation} of getSatellites(app)) {
		if (constellation) found.add(constellation);
	}
	return [...found].sort((a, b) => a.basename.localeCompare(b.basename));
}

// Link a satellite to a constellation, or pass null to clear the link.
export async function setConstellation(app: App, file: TFile, constellation: TFile | null) {
	const link = constellation && `[[${app.metadataCache.fileToLinktext(constellation, file.path)}]]`;
	await app.fileManager.processFrontMatter(file, (frontmatter: Record<string, unknown>) => {
		frontmatter.constellation = link;
	});
}

export async function createConstellationNote(app: App, name: string, folder: TFolder | null): Promise<TFile> {
	if (!name.trim()) throw new Error('Enter a constellation name.');
	const fileName = `${toSafeName(name)}.md`;
	const path = folder ? `${folder.path}/${fileName}` : fileName;
	if (app.vault.getAbstractFileByPath(path)) throw new Error(`"${path}" already exists.`);
	return app.vault.create(path, '---\ntype: constellation\n---\n');
}
