import { describe, expect, it } from 'vitest';

import { run } from './realContext';

const unique = () => `it${Date.now()}${Math.floor(Math.random() * 1e6)}`;

async function makeNote(parentNoteId = 'root', title = 'Test note', extra: Record<string, unknown> = {}) {
	const [item] = await run('note', 'create', { parentNoteId, title, type: 'text', content: '<p>x</p>', ...extra });
	return (item.json.note as { noteId: string }).noteId;
}

describe('Note against a real Trilium', () => {
	it('creates, reads, updates and deletes a note', async () => {
		const noteId = await makeNote('root', 'Created');

		const [got] = await run('note', 'get', { noteId, includeContent: true });
		expect(got.json).toMatchObject({ noteId, title: 'Created', type: 'text', content: '<p>x</p>' });

		await run('note', 'update', { noteId, updateFields: { title: 'Renamed' } });
		expect((await run('note', 'get', { noteId }))[0].json.title).toBe('Renamed');

		await run('note', 'setContent', { noteId, content: '<p>new</p>' });
		expect((await run('note', 'getContent', { noteId }))[0].json.content).toBe('<p>new</p>');

		await run('note', 'createRevision', { noteId });

		await run('note', 'delete', { noteId });
		await expect(run('note', 'get', { noteId })).rejects.toThrow(/not found/i);
	});

	it('creates a code note with the default mime type and attributes', async () => {
		const label = unique();
		const [created] = await run('note', 'create', {
			parentNoteId: 'root',
			title: 'Log',
			type: 'code',
			mime: '',
			content: '',
			attributes: { values: [{ type: 'label', name: label, value: 'v' }] },
		});
		const note = created.json.note as { mime: string; attributes: Array<{ name: string }> };
		expect(note.mime).toBe('text/plain');
		expect(note.attributes.map((a) => a.name)).toContain(label);
	});

	it('searches by label below an ancestor', async () => {
		const label = unique();
		const parent = await makeNote();
		await makeNote(parent, 'A', { attributes: { values: [{ type: 'label', name: label, value: '1' }] } });
		await makeNote(parent, 'B', { attributes: { values: [{ type: 'label', name: label, value: '2' }] } });

		const items = await run('note', 'search', {
			search: `#${label}`,
			searchOptions: { ancestorNoteId: parent, directChildren: true, orderBy: 'title' },
		});
		expect(items.map((i) => i.json.title)).toEqual(['A', 'B']);
	});

	it('Create or Update creates once, then updates in place', async () => {
		const label = unique();
		const parent = await makeNote();
		const params = {
			parentNoteId: parent,
			matchLabel: label,
			matchValue: "it's 1",
			title: 'First',
			type: 'text',
			mime: '',
			attributes: { values: [{ type: 'label', name: 'hours', value: '1' }] },
			upsertOptions: { content: '<p>one</p>' },
		};

		const [first] = await run('note', 'upsert', params);
		expect(first.json).toMatchObject({ created: true });
		const noteId = first.json.noteId as string;

		const [again] = await run('note', 'upsert', params);
		expect(again.json).toMatchObject({ created: false, noteId, changed: [], matches: 1 });

		const [changed] = await run('note', 'upsert', {
			...params,
			title: 'Second',
			attributes: { values: [{ type: 'label', name: 'hours', value: '2' }] },
			upsertOptions: { content: '<p>two</p>', createRevision: true },
		});
		expect(changed.json).toMatchObject({ created: false, noteId });
		expect(changed.json.changed).toEqual(expect.arrayContaining(['title', 'content', 'attribute:hours']));

		const [note] = await run('note', 'get', { noteId, includeContent: true });
		expect(note.json).toMatchObject({ title: 'Second', content: '<p>two</p>' });
		const hours = (note.json.attributes as Array<{ name: string; value: string }>).find((a) => a.name === 'hours');
		expect(hours?.value).toBe('2');
	});

	it('reports a missing note readably', async () => {
		await expect(run('note', 'get', { noteId: 'doesnotexist' })).rejects.toThrow(/was not found/);
	});

	it('returns the error as an item with Continue On Fail', async () => {
		const [item] = await run('note', 'get', { noteId: 'doesnotexist' }, true);
		expect(item.json.error).toMatch(/not found/i);
	});
});

describe('Attribute against a real Trilium', () => {
	it('creates, lists, updates and deletes a label', async () => {
		const noteId = await makeNote();
		const [created] = await run('attribute', 'create', { noteId, type: 'label', name: 'color', value: 'red', createOptions: {} });
		const attributeId = created.json.attributeId as string;

		expect((await run('attribute', 'getAll', { noteId, filterName: 'color' })).map((i) => i.json.value)).toEqual(['red']);
		expect((await run('attribute', 'get', { attributeId }))[0].json.value).toBe('red');

		await run('attribute', 'update', { attributeId, updateFields: { value: 'blue' } });
		expect((await run('attribute', 'get', { attributeId }))[0].json.value).toBe('blue');

		await run('attribute', 'delete', { attributeId });
		await expect(run('attribute', 'get', { attributeId })).rejects.toThrow(/was not found/);
	});

	it('creates a relation to another note', async () => {
		const noteId = await makeNote();
		const target = await makeNote();
		const [rel] = await run('attribute', 'create', { noteId, type: 'relation', name: 'watched', value: target, createOptions: {} });
		expect(rel.json).toMatchObject({ type: 'relation', value: target });
	});
});

describe('Branch against a real Trilium', () => {
	it('clones a note under a second parent, then removes the clone', async () => {
		const a = await makeNote();
		const b = await makeNote();
		const noteId = await makeNote(a, 'Cloned');

		const [branch] = await run('branch', 'create', { noteId, parentNoteId: b, options: { prefix: 'p' } });
		expect(branch.json).toMatchObject({ noteId, parentNoteId: b, prefix: 'p' });

		await run('branch', 'update', { noteId, parentNoteId: b, options: { prefix: 'q' } });
		expect((await run('branch', 'get', { noteId, parentNoteId: b }))[0].json.prefix).toBe('q');

		const [note] = await run('note', 'get', { noteId });
		expect(note.json.parentNoteIds).toEqual(expect.arrayContaining([a, b]));

		await run('branch', 'delete', { noteId, parentNoteId: b });
		await expect(run('branch', 'get', { noteId, parentNoteId: b })).rejects.toThrow(/no placement/);
		expect((await run('note', 'get', { noteId }))[0].json.parentNoteIds).toEqual([a]);
	});
});

describe('Calendar against a real Trilium', () => {
	it('returns the same day note each time and creates the other levels', async () => {
		const first = (await run('calendar', 'day', { date: '2026-12-11' }))[0].json;
		const second = (await run('calendar', 'day', { date: '2026-12-11' }))[0].json;
		expect(first.noteId).toBe(second.noteId);
		expect(first.title).toMatch(/11/);

		expect((await run('calendar', 'month', { month: '2026-12' }))[0].json.noteId).toBeTruthy();
		expect((await run('calendar', 'year', { year: '2026' }))[0].json.noteId).toBeTruthy();
		await expect(run('calendar', 'week', { week: '2026-W50' })).rejects.toThrow(/#enableWeekNote/);
		const [root] = await run('note', 'search', { search: '#calendarRoot', searchOptions: {} });
		await run('attribute', 'create', { noteId: root.json.noteId, type: 'label', name: 'enableWeekNote', value: '', createOptions: {} });
		expect((await run('calendar', 'week', { week: '2026-W50' }))[0].json.noteId).toBeTruthy();
		expect((await run('calendar', 'inbox', { date: '2026-12-11' }))[0].json.noteId).toBeTruthy();
	});
});
