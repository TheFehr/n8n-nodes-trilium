import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';

export interface TriliumRequest {
	method: IHttpRequestMethods;
	endpoint: string;
	body?: IHttpRequestOptions['body'];
	qs?: IDataObject;
	/** Send `body` as text/plain, or read the response as text. */
	text?: boolean;
}

// Replaces n8n's generic wording for statuses where ETAPI's meaning is known.
export type StatusMessages = Partial<Record<number, string>>;

export function etapiBaseUrl(url: string): string {
	return `${url.replace(/\/+$/, '').replace(/\/etapi$/, '')}/etapi`;
}

export async function triliumApiRequest(
	context: IExecuteFunctions | ILoadOptionsFunctions,
	{ method, endpoint, body, qs, text }: TriliumRequest,
	statusMessages: StatusMessages = {},
): Promise<unknown> {
	const { url } = await context.getCredentials('triliumApi');

	const options: IHttpRequestOptions = {
		method,
		baseURL: etapiBaseUrl(String(url)),
		url: endpoint,
		body,
		qs,
		json: !text,
	};
	if (text) {
		options.encoding = 'text';
		if (body !== undefined) options.headers = { 'Content-Type': 'text/plain' };
	}

	try {
		return await context.helpers.httpRequestWithAuthentication.call(context, 'triliumApi', options);
	} catch (error) {
		const status = Number(
			(error as { httpCode?: string }).httpCode ?? (error as { response?: { status?: number } }).response?.status,
		);
		throw new NodeApiError(context.getNode(), error as JsonObject, {
			message: statusMessages[status],
		});
	}
}

/** Reads a required, non-empty string parameter. */
export function requiredString(context: IExecuteFunctions, name: string, itemIndex: number, label: string): string {
	const value = String(context.getNodeParameter(name, itemIndex, '') ?? '').trim();
	if (!value) {
		throw new NodeOperationError(context.getNode(), `${label} is empty`, { itemIndex });
	}
	return value;
}

/** Wraps one object or an array of objects as execution items paired to the input item. */
export function toItems(context: IExecuteFunctions, itemIndex: number, data: unknown): INodeExecutionData[] {
	const rows = (Array.isArray(data) ? data : [data ?? {}]) as IDataObject[];
	return context.helpers.constructExecutionMetaData(context.helpers.returnJsonArray(rows), {
		itemData: { item: itemIndex },
	});
}

export const enc = encodeURIComponent;

export interface ResourceModule {
	/** Execute functions keyed by operation value. */
	operations: Record<string, (context: IExecuteFunctions, itemIndex: number) => Promise<INodeExecutionData[]>>;
}
