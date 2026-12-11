import { describe, expect, it } from 'vitest';

import { etapiBaseUrl } from '../../nodes/Common/GenericFunctions';
import { attributeModule } from '../../nodes/Trilium/resources/attribute';
import { branchModule } from '../../nodes/Trilium/resources/branch';
import { calendarModule } from '../../nodes/Trilium/resources/calendar';
import { noteModule } from '../../nodes/Trilium/resources/note';
import { fakeContext } from './fakeContext';

const BASE = 'https://trilium.example.com/etapi';

describe('etapiBaseUrl', () => {
	it('accepts the URL with or without /etapi', () => {
		expect(etapiBaseUrl('https://a.b/')).toBe('https://a.b/etapi');
		expect(etapiBaseUrl('https://a.b/etapi/')).toBe('https://a.b/etapi');
	});
});

describe('note', () => {
	it('searches with options and returns one item per result', async () => {
		const { context, calls } = fakeContext(
			{ search: '#steamId', searchOptions: { ancestorNoteId: 'abc', directChildren: true, limit: 5 } },
			() => ({ results: [{ noteId: 'a' }, { noteId: 'b' }] }),
		);
		const out = await noteModule.operations.search(context, 0);
		expect(out.map((i) => i.json.noteId)).toEqual(['a', 'b']);
		expect(calls[0]).toMatchObject({
			method: 'GET',
			url: `${BASE}/notes`,
			qs: { search: '#steamId', ancestorNoteId: 'abc', ancestorDepth: 'eq1', limit: 5 },
		});
	});

	it('gets a note with content', async () => {
		const { context, calls } = fakeContext({ noteId: 'n1', includeContent: true }, (c) =>
			c.url.endsWith('/content') ? '<p>hi</p>' : { noteId: 'n1', title: 'T' },
		);
		const out = await noteModule.operations.get(context, 0);
		expect(out[0].json).toEqual({ noteId: 'n1', title: 'T', content: '<p>hi</p>' });
		expect(calls).toHaveLength(2);
	});

	it('creates a code note with a default mime and attributes', async () => {
		const { context, calls } = fakeContext(
			{ parentNoteId: 'p', title: 'Log', type: 'code', mime: '', content: '', attributes: { values: [{ type: 'label', name: 'x', value: '1' }] } },
			(c) => (c.url.endsWith('/create-note') ? { note: { noteId: 'new' }, branch: {} } : { attributeId: 'at' }),
		);
		await noteModule.operations.create(context, 0);
		expect(calls[0].body).toMatchObject({ parentNoteId: 'p', type: 'code', mime: 'text/plain' });
		expect(calls[1]).toMatchObject({ url: `${BASE}/attributes`, body: { noteId: 'new', type: 'label', name: 'x', value: '1' } });
	});

	it('upsert creates a note carrying the match label when nothing matches', async () => {
		const { context, calls } = fakeContext(
			{ parentNoteId: 'p', matchLabel: '#steamId', matchValue: "it's", title: 'Game', type: 'text', mime: '', upsertOptions: {} },
			(c) => {
				if (c.method === 'GET' && c.url === `${BASE}/notes`) return { results: [] };
				if (c.url.endsWith('/create-note')) return { note: { noteId: 'new' } };
				if (c.method === 'GET') return { noteId: 'new' };
				return {};
			},
		);
		const out = await noteModule.operations.upsert(context, 0);
		expect(calls[0].qs).toMatchObject({ search: `#steamId = "it's"`, ancestorNoteId: 'p', ancestorDepth: 'eq1' });
		expect(calls.find((c) => c.url.endsWith('/attributes'))?.body).toMatchObject({ name: 'steamId', value: "it's" });
		expect(out[0].json).toMatchObject({ created: true, noteId: 'new' });
	});

	it('upsert only changes what differs', async () => {
		const existing = {
			noteId: 'n1',
			title: 'Old',
			type: 'text',
			mime: 'text/html',
			attributes: [
				{ attributeId: 'a1', type: 'label', name: 'steamId', value: '42' },
				{ attributeId: 'a2', type: 'label', name: 'hours', value: '1' },
				{ attributeId: 'a3', type: 'relation', name: 'owner', value: 'old' },
			],
		};
		const { context, calls } = fakeContext(
			{
				parentNoteId: 'p',
				matchLabel: 'steamId',
				matchValue: '42',
				title: 'New',
				type: 'text',
				mime: '',
				attributes: {
					values: [
						{ type: 'label', name: 'hours', value: '2' },
						{ type: 'relation', name: 'owner', value: 'me' },
						{ type: 'label', name: 'fresh', value: 'y' },
					],
				},
				upsertOptions: {},
			},
			(c) => (c.method === 'GET' && c.url === `${BASE}/notes` ? { results: [existing] } : existing),
		);
		const out = await noteModule.operations.upsert(context, 0);
		const writes = calls.filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.url.replace(BASE, '')}`);
		expect(writes).toEqual(['PATCH /notes/n1', 'PATCH /attributes/a2', 'DELETE /attributes/a3', 'POST /attributes', 'POST /attributes']);
		expect(out[0].json).toMatchObject({ created: false, matches: 1 });
	});

	it('upsert rejects a bad label name', async () => {
		const { context } = fakeContext({ parentNoteId: 'p', matchLabel: "a' OR 1", matchValue: 'x' }, () => ({}));
		await expect(noteModule.operations.upsert(context, 0)).rejects.toThrow('not a valid label name');
	});

	it('writes content as text', async () => {
		const { context, calls } = fakeContext({ noteId: 'n1', content: 'hello' }, () => undefined);
		await noteModule.operations.setContent(context, 0);
		expect(calls[0]).toMatchObject({ method: 'PUT', url: `${BASE}/notes/n1/content`, body: 'hello' });
	});

	it('rejects an empty update', async () => {
		const { context } = fakeContext({ noteId: 'n1', updateFields: {} }, () => ({}));
		await expect(noteModule.operations.update(context, 0)).rejects.toThrow('No update fields');
	});
});

describe('attribute', () => {
	it('filters the attributes of a note by name', async () => {
		const { context } = fakeContext({ noteId: 'n', filterName: 'a' }, () => ({
			attributes: [{ name: 'a' }, { name: 'b' }],
		}));
		expect((await attributeModule.operations.getAll(context, 0)).map((i) => i.json.name)).toEqual(['a']);
	});

	it('creates a relation', async () => {
		const { context, calls } = fakeContext(
			{ noteId: 'n', type: 'relation', name: 'watched', value: 't', createOptions: { isInheritable: true } },
			() => ({}),
		);
		await attributeModule.operations.create(context, 0);
		expect(calls[0].body).toEqual({ noteId: 'n', type: 'relation', name: 'watched', value: 't', isInheritable: true });
	});
});

describe('branch', () => {
	it('addresses a branch as parent_note', async () => {
		const { context, calls } = fakeContext({ noteId: 'n', parentNoteId: 'p' }, () => undefined);
		await branchModule.operations.delete(context, 0);
		expect(calls[0]).toMatchObject({ method: 'DELETE', url: `${BASE}/branches/p_n` });
	});

	it('clones a note under a parent', async () => {
		const { context, calls } = fakeContext({ noteId: 'n', parentNoteId: 'p', options: { prefix: 'x' } }, () => ({}));
		await branchModule.operations.create(context, 0);
		expect(calls[0]).toMatchObject({ method: 'POST', url: `${BASE}/branches`, body: { noteId: 'n', parentNoteId: 'p', prefix: 'x' } });
	});
});

describe('calendar', () => {
	it.each([
		['day', { date: '2026-12-11' }, '/calendar/days/2026-12-11'],
		['week', { week: '2026-W50' }, '/calendar/weeks/2026-W50'],
		['month', { month: '2026-12' }, '/calendar/months/2026-12'],
		['year', { year: '2026' }, '/calendar/years/2026'],
		['inbox', { date: '2026-12-11' }, '/inbox/2026-12-11'],
	])('%s note', async (op, params, path) => {
		const { context, calls } = fakeContext(params, () => ({ noteId: 'd' }));
		await calendarModule.operations[op](context, 0);
		expect(calls[0].url).toBe(BASE + path);
	});
});
