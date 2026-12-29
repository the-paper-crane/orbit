import {App, FrontMatterCache, ListItemCache, TFile, TFolder, normalizePath} from 'obsidian';

export const ORBIT_FOLDER = 'orbit';

export const PRIORITIES = ['low', 'medium', 'high'] as const;
export type Priority = typeof PRIORITIES[number];

// Not plain "status", which vaults often use for something else, such as a checkbox.
export const STATUS_PROPERTY = 'satellite-status';
export type SatelliteStatus = 'inactive' | 'active' | 'decommissioned';

// Properties left undefined are not written to the note; an empty close date is written blank.
export interface SatelliteOptions {
	close?: string;
	priority?: Priority;
	tasks?: string[];
}

export interface Satellite {
	file: TFile;
	frontmatter: FrontMatterCache;
	// The folder this satellite orbits, or null when it is drifting.
	project: TFolder | null;
	// The note this satellite links to as its constellation, if any.
	constellation: TFile | null;
	progress: Progress;
}

export interface Progress {
	done: number;
	total: number;
}

// A satellite's location is its link: <project>/orbit/<satellite>.md
export function getProjectFolder(file: TFile): TFolder | null {
	const parent = file.parent;
	if (!parent || parent.name !== ORBIT_FOLDER) return null;
	const project = parent.parent;
	return project && !project.isRoot() ? project : null;
}

export function getSatellite(app: App, file: TFile): Satellite | null {
	const cache = app.metadataCache.getFileCache(file);
	const frontmatter = cache?.frontmatter;
	if (frontmatter?.type !== 'satellite') return null;
	return {
		file,
		frontmatter,
		project: getProjectFolder(file),
		constellation: getConstellation(app, file, frontmatter.constellation),
		progress: getProgress(cache?.listItems)
	};
}

// Accepts "[[Career]]" and plain Career. Without quotes, YAML reads [[Career]] as nested lists,
// so take the first value inside them.
function getConstellation(app: App, file: TFile, value: unknown): TFile | null {
	const first: unknown = [value].flat(3)[0];
	const text = typeof first === 'string' ? first : '';
	const link = (/\[\[(.+?)\]\]/.exec(text)?.[1] ?? text).split(/[|#]/)[0]?.trim();
	return link ? app.metadataCache.getFirstLinkpathDest(link, file.path) : null;
}

// Progress comes from the note's own checkboxes; only "[x]" counts as done.
function getProgress(items: ListItemCache[] = []): Progress {
	const tasks = items.filter((item) => item.task !== undefined);
	const done = tasks.filter((item) => item.task?.toLowerCase() === 'x');
	return {done: done.length, total: tasks.length};
}

export function getSatellites(app: App): Satellite[] {
	return app.vault.getMarkdownFiles()
		.map((file) => getSatellite(app, file))
		.filter((satellite): satellite is Satellite => satellite !== null);
}

// The date a satellite is due back, or null when it is blank or not a real date.
export function getCloseDate({frontmatter}: Satellite): Date | null {
	const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(frontmatter.close ?? ''));
	if (!match) return null;
	const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
	const date = new Date(year, month, day);
	return date.getMonth() === month && date.getDate() === day ? date : null;
}

// Anything that is not active or decommissioned counts as inactive.
export function getStatus({frontmatter}: Satellite): SatelliteStatus {
	const status: unknown = frontmatter[STATUS_PROPERTY];
	return status === 'active' || status === 'decommissioned' ? status : 'inactive';
}

export function isDecommissioned(satellite: Satellite): boolean {
	return getStatus(satellite) === 'decommissioned';
}

export async function setSatelliteStatus(app: App, file: TFile, status: SatelliteStatus) {
	await app.fileManager.processFrontMatter(file, (frontmatter: Record<string, unknown>) => {
		frontmatter[STATUS_PROPERTY] = status;
	});
}

export function getProjectFolders(app: App): TFolder[] {
	return app.vault.getAllFolders()
		.filter((folder) => !folder.path.split('/').includes(ORBIT_FOLDER))
		.sort((a, b) => a.path.localeCompare(b.path));
}

function nextSatelliteId(app: App): string {
	// Older satellites have IDs like SAT-001, so match either case and ignore leading zeros.
	let highest = 0;
	for (const {frontmatter} of getSatellites(app)) {
		const match = /^sat-(\d+)$/i.exec(String(frontmatter['satellite-id']));
		if (match) highest = Math.max(highest, Number(match[1]));
	}
	return `sat-${highest + 1}`;
}

// Drop characters that file systems or Obsidian links cannot handle.
// The full title is still kept in the note's properties.
export function toSafeName(title: string): string {
	const safe = title
		.replace(/[\\/:*?"<>|#^[\]]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.replace(/[. ]+$/, '');
	if (!safe) throw new Error('Enter a name containing letters or numbers.');
	return safe;
}

// Find a free path for a satellite, creating the project's orbit folder if needed.
export async function prepareSatellitePath(app: App, fileName: string, project: TFolder | null): Promise<string> {
	const folderPath = project ? normalizePath(`${project.path}/${ORBIT_FOLDER}`) : '';
	const path = folderPath ? `${folderPath}/${fileName}` : fileName;
	if (app.vault.getAbstractFileByPath(path)) {
		throw new Error(`"${path}" already exists.`);
	}
	if (folderPath && !app.vault.getFolderByPath(folderPath)) {
		await app.vault.createFolder(folderPath);
	}
	return path;
}

// Move a satellite into a project's orbit, or to the vault root to let it drift.
export async function moveSatellite(app: App, file: TFile, project: TFolder | null) {
	const path = await prepareSatellitePath(app, file.name, project);
	// renameFile also updates links to the note.
	await app.fileManager.renameFile(file, path);
}

export async function createSatelliteNote(app: App, title: string, project: TFolder | null, options: SatelliteOptions = {}): Promise<TFile> {
	const cleanTitle = title.trim();
	if (!cleanTitle) throw new Error('Enter a satellite name.');
	const path = await prepareSatellitePath(app, `sat-${toSafeName(cleanTitle)}.md`, project);
	const today = new Date().toISOString().split('T')[0];

	const content = [
		'---',
		'type: satellite',
		`satellite-id: ${nextSatelliteId(app)}`,
		// A JSON string is also valid YAML, so any title is safe here.
		`project: ${JSON.stringify(cleanTitle)}`,
		`${STATUS_PROPERTY}: active`,
		'constellation:',
		`launched: ${today}`,
		...(options.close === undefined ? [] : [`close: ${options.close}`.trim()]),
		...(options.priority === undefined ? [] : [`priority: ${options.priority}`]),
		'---',
		...(options.tasks ?? []).map((task) => `- [ ] ${task}`),
		''
	].join('\n');

	return app.vault.create(path, content);
}
