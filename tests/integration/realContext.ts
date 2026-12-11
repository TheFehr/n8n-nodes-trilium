import type { IDataObject, IExecuteFunctions, INode } from 'n8n-workflow';

import { Trilium } from '../../nodes/Trilium/Trilium.node';

const node = new Trilium();

interface RequestOptions {
	method: string;
	baseURL: string;
	url: string;
	qs?: Record<string, unknown>;
	body?: unknown;
	json?: boolean;
	encoding?: string;
	headers?: Record<string, string>;
}

// Looks up "a.b.c" in the parameter map, as n8n does for nested parameters.
function lookup(params: IDataObject, name: string): unknown {
	let value: unknown = params;
	for (const key of name.split('.')) value = (value as IDataObject | undefined)?.[key];
	return value;
}

async function send(token: string, o: RequestOptions): Promise<unknown> {
	const url = new URL(o.baseURL + o.url);
	for (const [key, value] of Object.entries(o.qs ?? {})) url.searchParams.set(key, String(value));
	const asText = o.encoding === 'text';
	const response = await fetch(url, {
		method: o.method,
		headers: {
			Authorization: token,
			...(o.json && o.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
			...o.headers,
		},
		body: o.body === undefined ? undefined : o.json ? JSON.stringify(o.body) : String(o.body),
	});
	const text = await response.text();
	if (!response.ok) {
		throw Object.assign(new Error(`${response.status} ${text}`), {
			httpCode: String(response.status),
			description: text,
		});
	}
	if (asText) return text;
	return text ? JSON.parse(text) : undefined;
}

/** Runs the real node against the live Trilium with one input item. */
export async function run(resource: string, operation: string, parameters: IDataObject, continueOnFail = false) {
	const params: IDataObject = { resource, operation, ...parameters };
	const token = process.env.TRILIUM_TOKEN as string;
	const context = {
		getInputData: () => [{ json: {} }],
		getNode: () => ({ name: 'Trilium', type: 'trilium', typeVersion: 1, position: [0, 0], parameters: {}, id: 'x' }) as INode,
		continueOnFail: () => continueOnFail,
		getCredentials: async () => ({ url: process.env.TRILIUM_URL, token }),
		getNodeParameter: (name: string, _i: number, fallback?: unknown) => lookup(params, name) ?? fallback,
		helpers: {
			httpRequestWithAuthentication: async (_name: string, options: RequestOptions) => send(token, options),
			returnJsonArray: (rows: object[]) => rows.map((json) => ({ json })),
			constructExecutionMetaData: (items: object[], { itemData }: { itemData: unknown }) =>
				items.map((item) => ({ ...item, pairedItem: itemData })),
		},
	} as unknown as IExecuteFunctions;

	const [items] = await node.execute.call(context);
	return items;
}
