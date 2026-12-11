import type { IDataObject, IExecuteFunctions, INodeExecutionData, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import { enc, requiredString, toItems, triliumApiRequest } from '../../Common/GenericFunctions';
import type { ResourceModule } from '../../Common/GenericFunctions';
import { attributeCollection, defaultMime, MIME_REQUIRED, NOTE_TYPES } from './shared';
import type { AttributeInput } from './shared';

const R = 'note';
const show = (...operations: string[]) => ({ show: { resource: [R], operation: operations } });
const notFound = (id: string) => ({ 404: `Note "${id}" was not found` });

export const noteDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: [R] } },
		options: [
			{ name: 'Create', value: 'create', description: 'Create a note', action: 'Create a note' },
			{ name: 'Create or Update', value: 'upsert', description: 'Create a new record, or update the current one if it already exists (upsert)', action: 'Create or update a note' },
			{ name: 'Create Revision', value: 'createRevision', description: 'Snapshot the current content as a revision', action: 'Create a revision of a note' },
			{ name: 'Delete', value: 'delete', description: 'Delete a note', action: 'Delete a note' },
			{ name: 'Get', value: 'get', description: 'Get a note, optionally with its content', action: 'Get a note' },
			{ name: 'Get Content', value: 'getContent', description: 'Get only the content of a note', action: 'Get the content of a note' },
			{ name: 'Search', value: 'search', description: 'Search notes with Trilium search syntax', action: 'Search notes' },
			{ name: 'Set Content', value: 'setContent', description: 'Replace the content of a note', action: 'Set the content of a note' },
			{ name: 'Update', value: 'update', description: 'Change title, type or MIME type', action: 'Update a note' },
		],
		default: 'search',
	},

	// ID-based operations
	{
		displayName: 'Note ID',
		name: 'noteId',
		type: 'string',
		required: true,
		default: '',
		displayOptions: show('get', 'getContent', 'setContent', 'update', 'delete', 'createRevision'),
	},

	// Search
	{
		displayName: 'Search Query',
		name: 'search',
		type: 'string',
		required: true,
		default: '',
		placeholder: '#steamId = 42',
		description: 'Trilium search syntax, e.g. <code>#label</code>, <code>#label="x"</code> or <code>note.title = "x"</code>',
		displayOptions: show('search'),
	},
	{
		displayName: 'Options',
		name: 'searchOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show('search'),
		options: [
			{ displayName: 'Ancestor Note ID', name: 'ancestorNoteId', type: 'string', default: '', description: 'Only search below this note' },
			{
				displayName: 'Direct Children Only',
				name: 'directChildren',
				type: 'boolean',
				default: false,
				description: 'Whether to match only direct children of the ancestor note (ancestorDepth=eq1)',
			},
			{ displayName: 'Fast Search', name: 'fastSearch', type: 'boolean', default: false, description: 'Whether to skip searching note content' },
			{ displayName: 'Include Archived Notes', name: 'includeArchivedNotes', type: 'boolean', default: false },
			{ displayName: 'Limit', name: 'limit', type: 'number', typeOptions: { minValue: 1 }, default: 50, description: 'Max number of results to return' },
			{ displayName: 'Order By', name: 'orderBy', type: 'string', default: '', placeholder: 'title' },
			{
				displayName: 'Order Direction',
				name: 'orderDirection',
				type: 'options',
				options: [
					{ name: 'Ascending', value: 'asc' },
					{ name: 'Descending', value: 'desc' },
				],
				default: 'asc',
			},
		],
	},

	// Get
	{
		displayName: 'Include Content',
		name: 'includeContent',
		type: 'boolean',
		default: false,
		description: 'Whether to also fetch the note content into a "content" field',
		displayOptions: show('get'),
	},

	// Create
	{
		displayName: 'Parent Note ID',
		name: 'parentNoteId',
		type: 'string',
		required: true,
		default: 'root',
		displayOptions: show('create', 'upsert'),
	},
	{ displayName: 'Title', name: 'title', type: 'string', required: true, default: '', displayOptions: show('create', 'upsert') },
	{
		displayName: 'Type',
		name: 'type',
		type: 'options',
		options: NOTE_TYPES,
		default: 'text',
		displayOptions: show('create', 'upsert'),
	},
	{
		displayName: 'MIME Type',
		name: 'mime',
		type: 'string',
		default: '',
		description: 'Required by Trilium for code, file and image notes. Defaults to text/plain, application/octet-stream and image/png.',
		displayOptions: show('create', 'upsert'),
	},
	{
		displayName: 'Content',
		name: 'content',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
		description: 'HTML for text notes, plain text or source for code notes',
		displayOptions: show('create', 'setContent'),
	},
	attributeCollection(R, ['create']),

	// Update
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('update'),
		options: [
			{ displayName: 'MIME Type', name: 'mime', type: 'string', default: '' },
			{ displayName: 'Title', name: 'title', type: 'string', default: '' },
			{ displayName: 'Type', name: 'type', type: 'options', options: NOTE_TYPES, default: 'text' },
		],
	},

	// Upsert
	{
		displayName: 'Match Label',
		name: 'matchLabel',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'steamId',
		description: 'Name of the label that identifies the note, without the #',
		displayOptions: show('upsert'),
	},
	{
		displayName: 'Match Value',
		name: 'matchValue',
		type: 'string',
		required: true,
		default: '',
		description: 'Value of the label. The note is created with this label if no match is found.',
		displayOptions: show('upsert'),
	},
	attributeCollection(R, ['upsert'], 'Attributes to Sync'),
	{
		displayName: 'Options',
		name: 'upsertOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show('upsert'),
		options: [
			{
				displayName: 'Content',
				name: 'content',
				type: 'string',
				typeOptions: { rows: 4 },
				default: '',
				description: 'If set, the note content is replaced when it differs',
			},
			{
				displayName: 'Create Revision Before Overwriting',
				name: 'createRevision',
				type: 'boolean',
				default: false,
			},
			{
				displayName: 'Search Whole Subtree',
				name: 'wholeSubtree',
				type: 'boolean',
				default: false,
				description: 'Whether to match anywhere below the parent instead of only among its direct children',
			},
		],
	},
];

interface TriliumAttribute extends IDataObject {
	attributeId: string;
	type: string;
	name: string;
	value: string;
}

interface TriliumNote extends IDataObject {
	noteId: string;
	title: string;
	type: string;
	mime: string;
	attributes?: TriliumAttribute[];
}

function readAttributes(context: IExecuteFunctions, itemIndex: number): AttributeInput[] {
	const raw = context.getNodeParameter('attributes.values', itemIndex, []) as AttributeInput[];
	return raw.map((a) => ({ ...a, name: String(a.name).trim() })).filter((a) => a.name !== '');
}

function resolveMime(type: string, mime: string): string | undefined {
	return mime.trim() || (MIME_REQUIRED.includes(type) ? defaultMime(type) : undefined);
}

async function getNote(context: IExecuteFunctions, noteId: string): Promise<TriliumNote> {
	return (await triliumApiRequest(context, { method: 'GET', endpoint: `/notes/${enc(noteId)}` }, notFound(noteId))) as TriliumNote;
}

async function getContent(context: IExecuteFunctions, noteId: string): Promise<string> {
	return String(
		(await triliumApiRequest(context, { method: 'GET', endpoint: `/notes/${enc(noteId)}/content`, text: true }, notFound(noteId))) ?? '',
	);
}

async function createAttribute(context: IExecuteFunctions, noteId: string, a: AttributeInput): Promise<TriliumAttribute> {
	return (await triliumApiRequest(context, {
		method: 'POST',
		endpoint: '/attributes',
		body: { noteId, type: a.type, name: a.name, value: String(a.value ?? '') },
	})) as TriliumAttribute;
}

// Quotes a label value for Trilium search. Search strings have no escape syntax for a quote, so the
// quote character is picked to differ from the ones inside the value.
function quoteSearchValue(context: IExecuteFunctions, value: string, itemIndex: number): string {
	if (!value.includes("'")) return `'${value}'`;
	if (!value.includes('"')) return `"${value}"`;
	throw new NodeOperationError(context.getNode(), 'The match value contains both kinds of quotes', { itemIndex });
}

async function search(context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const query = requiredString(context, 'search', itemIndex, 'The search query');
	const o = context.getNodeParameter('searchOptions', itemIndex, {}) as IDataObject;
	const qs: IDataObject = { search: query };
	if (o.ancestorNoteId) qs.ancestorNoteId = o.ancestorNoteId;
	if (o.directChildren) qs.ancestorDepth = 'eq1';
	if (o.fastSearch) qs.fastSearch = true;
	if (o.includeArchivedNotes) qs.includeArchivedNotes = true;
	if (o.limit) qs.limit = o.limit;
	if (o.orderBy) {
		qs.orderBy = o.orderBy;
		qs.orderDirection = o.orderDirection ?? 'asc';
	}
	const response = (await triliumApiRequest(context, { method: 'GET', endpoint: '/notes', qs })) as { results?: IDataObject[] };
	return toItems(context, itemIndex, response.results ?? []);
}

async function get(context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const noteId = requiredString(context, 'noteId', itemIndex, 'The Note ID');
	const note = await getNote(context, noteId);
	if (context.getNodeParameter('includeContent', itemIndex, false)) {
		note.content = await getContent(context, noteId);
	}
	return toItems(context, itemIndex, note);
}

async function getContentOp(context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const noteId = requiredString(context, 'noteId', itemIndex, 'The Note ID');
	return toItems(context, itemIndex, { noteId, content: await getContent(context, noteId) });
}

async function setContent(context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const noteId = requiredString(context, 'noteId', itemIndex, 'The Note ID');
	const content = String(context.getNodeParameter('content', itemIndex, ''));
	await triliumApiRequest(context, { method: 'PUT', endpoint: `/notes/${enc(noteId)}/content`, body: content, text: true }, notFound(noteId));
	return toItems(context, itemIndex, { noteId, success: true });
}

async function createRevision(context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const noteId = requiredString(context, 'noteId', itemIndex, 'The Note ID');
	await triliumApiRequest(context, { method: 'POST', endpoint: `/notes/${enc(noteId)}/revision` }, notFound(noteId));
	return toItems(context, itemIndex, { noteId, success: true });
}

async function remove(context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const noteId = requiredString(context, 'noteId', itemIndex, 'The Note ID');
	await triliumApiRequest(context, { method: 'DELETE', endpoint: `/notes/${enc(noteId)}` }, notFound(noteId));
	return toItems(context, itemIndex, { noteId, deleted: true });
}

async function update(context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const noteId = requiredString(context, 'noteId', itemIndex, 'The Note ID');
	const fields = context.getNodeParameter('updateFields', itemIndex, {}) as IDataObject;
	if (Object.keys(fields).length === 0) {
		throw new NodeOperationError(context.getNode(), 'No update fields were given', { itemIndex });
	}
	const note = (await triliumApiRequest(
		context,
		{ method: 'PATCH', endpoint: `/notes/${enc(noteId)}`, body: fields },
		notFound(noteId),
	)) as IDataObject;
	return toItems(context, itemIndex, note);
}

async function create(context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const type = context.getNodeParameter('type', itemIndex) as string;
	const body: IDataObject = {
		parentNoteId: requiredString(context, 'parentNoteId', itemIndex, 'The Parent Note ID'),
		title: String(context.getNodeParameter('title', itemIndex, '')),
		type,
		content: String(context.getNodeParameter('content', itemIndex, '')),
	};
	const mime = resolveMime(type, String(context.getNodeParameter('mime', itemIndex, '')));
	if (mime) body.mime = mime;

	const created = (await triliumApiRequest(context, { method: 'POST', endpoint: '/create-note', body })) as {
		note: TriliumNote;
		branch: IDataObject;
	};
	const attributes: TriliumAttribute[] = [];
	for (const a of readAttributes(context, itemIndex)) {
		attributes.push(await createAttribute(context, created.note.noteId, a));
	}
	return toItems(context, itemIndex, { ...created, note: { ...created.note, attributes: [...(created.note.attributes ?? []), ...attributes] } });
}

async function upsert(context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const parentNoteId = requiredString(context, 'parentNoteId', itemIndex, 'The Parent Note ID');
	const matchLabel = requiredString(context, 'matchLabel', itemIndex, 'The Match Label').replace(/^#/, '');
	if (!/^[\w:]+$/.test(matchLabel)) {
		throw new NodeOperationError(context.getNode(), `"${matchLabel}" is not a valid label name`, { itemIndex });
	}
	const matchValue = String(context.getNodeParameter('matchValue', itemIndex, ''));
	if (!matchValue) throw new NodeOperationError(context.getNode(), 'The Match Value is empty', { itemIndex });

	const title = String(context.getNodeParameter('title', itemIndex, ''));
	const type = context.getNodeParameter('type', itemIndex) as string;
	const mime = resolveMime(type, String(context.getNodeParameter('mime', itemIndex, '')));
	const options = context.getNodeParameter('upsertOptions', itemIndex, {}) as IDataObject;
	const content = options.content === undefined || options.content === '' ? undefined : String(options.content);
	// The match label always belongs on the note, so a later run finds it again.
	const wanted: AttributeInput[] = [
		{ type: 'label', name: matchLabel, value: matchValue },
		...readAttributes(context, itemIndex).filter((a) => !(a.type === 'label' && a.name === matchLabel)),
	];

	const qs: IDataObject = {
		search: `#${matchLabel} = ${quoteSearchValue(context, matchValue, itemIndex)}`,
		ancestorNoteId: parentNoteId,
	};
	if (!options.wholeSubtree) qs.ancestorDepth = 'eq1';
	const found = ((await triliumApiRequest(context, { method: 'GET', endpoint: '/notes', qs })) as { results?: TriliumNote[] }).results ?? [];

	if (found.length === 0) {
		const body: IDataObject = { parentNoteId, title, type, content: content ?? '' };
		if (mime) body.mime = mime;
		const created = (await triliumApiRequest(context, { method: 'POST', endpoint: '/create-note', body })) as { note: TriliumNote };
		for (const a of wanted) await createAttribute(context, created.note.noteId, a);
		const note = await getNote(context, created.note.noteId);
		return toItems(context, itemIndex, { noteId: note.noteId, created: true, matches: 0, changed: ['created'], note });
	}

	const existing = found[0];
	const changed: string[] = [];

	const patch: IDataObject = {};
	if (existing.title !== title) patch.title = title;
	if (existing.type !== type) patch.type = type;
	if (mime && existing.mime !== mime) patch.mime = mime;
	if (Object.keys(patch).length > 0) {
		await triliumApiRequest(context, { method: 'PATCH', endpoint: `/notes/${enc(existing.noteId)}`, body: patch });
		changed.push(...Object.keys(patch));
	}

	if (content !== undefined && content !== (await getContent(context, existing.noteId))) {
		if (options.createRevision) {
			await triliumApiRequest(context, { method: 'POST', endpoint: `/notes/${enc(existing.noteId)}/revision` });
		}
		await triliumApiRequest(context, { method: 'PUT', endpoint: `/notes/${enc(existing.noteId)}/content`, body: content, text: true });
		changed.push('content');
	}

	for (const a of wanted) {
		const value = String(a.value ?? '');
		const current = (existing.attributes ?? []).find((c) => c.type === a.type && c.name === a.name);
		if (!current) {
			await createAttribute(context, existing.noteId, a);
			changed.push(`attribute:${a.name}`);
		} else if (current.value !== value) {
			if (a.type === 'label') {
				await triliumApiRequest(context, { method: 'PATCH', endpoint: `/attributes/${enc(current.attributeId)}`, body: { value } });
			} else {
				// ETAPI cannot change the target of a relation, so it is replaced.
				await triliumApiRequest(context, { method: 'DELETE', endpoint: `/attributes/${enc(current.attributeId)}` });
				await createAttribute(context, existing.noteId, a);
			}
			changed.push(`attribute:${a.name}`);
		}
	}

	const note = changed.length > 0 ? await getNote(context, existing.noteId) : existing;
	return toItems(context, itemIndex, { noteId: existing.noteId, created: false, matches: found.length, changed, note });
}

export const noteModule: ResourceModule = {
	operations: {
		search,
		get,
		getContent: getContentOp,
		setContent,
		createRevision,
		delete: remove,
		update,
		create,
		upsert,
	},
};
