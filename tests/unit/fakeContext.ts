import type { IExecuteFunctions } from 'n8n-workflow';

export interface Call {
	method: string;
	url: string;
	qs?: Record<string, unknown>;
	body?: unknown;
}

type Handler = (call: Call) => unknown;

// A minimal execute context: parameters come from a map, requests go to `handler`.
export function fakeContext(params: Record<string, unknown>, handler: Handler) {
	const calls: Call[] = [];
	const context = {
		getNode: () => ({ name: 'Trilium', type: 'trilium', typeVersion: 1, position: [0, 0], parameters: {}, id: 'x' }),
		getCredentials: async () => ({ url: 'https://trilium.example.com/', token: 't' }),
		getNodeParameter: (name: string, _i: number, fallback?: unknown) => {
			if (name.includes('.')) {
				const [head, ...rest] = name.split('.');
				let value: unknown = params[head];
				for (const key of rest) value = (value as Record<string, unknown> | undefined)?.[key];
				return value ?? fallback;
			}
			return name in params ? params[name] : fallback;
		},
		helpers: {
			httpRequestWithAuthentication: async (_cred: string, o: { method: string; baseURL: string; url: string; qs?: Record<string, unknown>; body?: unknown }) => {
				const call = { method: o.method, url: o.baseURL + o.url, qs: o.qs, body: o.body };
				calls.push(call);
				return handler(call);
			},
			returnJsonArray: (rows: object[]) => rows.map((json) => ({ json })),
			constructExecutionMetaData: (items: object[]) => items,
		},
	} as unknown as IExecuteFunctions;
	return { context, calls };
}
