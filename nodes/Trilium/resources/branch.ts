import type { IDataObject, IExecuteFunctions, INodeExecutionData, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import { enc, requiredString, toItems, triliumApiRequest } from '../../Common/GenericFunctions';
import type { ResourceModule } from '../../Common/GenericFunctions';

const R = 'branch';
const show = (...operations: string[]) => ({ show: { resource: [R], operation: operations } });

export const branchDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: [R] } },
		options: [
			{ name: 'Clone', value: 'create', description: 'Place a note under another parent, or update that placement', action: 'Clone a note under a parent' },
			{ name: 'Delete', value: 'delete', description: 'Remove a note from a parent. Deletes the note if it was its last parent.', action: 'Remove a note from a parent' },
			{ name: 'Get', value: 'get', description: 'Get the placement of a note under a parent', action: 'Get a branch' },
			{ name: 'Update', value: 'update', description: 'Change prefix or position', action: 'Update a branch' },
		],
		default: 'create',
	},
	{ displayName: 'Note ID', name: 'noteId', type: 'string', required: true, default: '', displayOptions: show('create', 'get', 'update', 'delete') },
	{
		displayName: 'Parent Note ID',
		name: 'parentNoteId',
		type: 'string',
		required: true,
		default: '',
		displayOptions: show('create', 'get', 'update', 'delete'),
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show('create', 'update'),
		options: [
			{ displayName: 'Expanded', name: 'isExpanded', type: 'boolean', default: false, description: 'Whether the note is expanded in the tree (create only)' },
			{ displayName: 'Position', name: 'notePosition', type: 'number', default: 10 },
			{ displayName: 'Prefix', name: 'prefix', type: 'string', default: '' },
		],
	},
];

// ETAPI addresses a branch as "<parentNoteId>_<noteId>".
function branchPath(context: IExecuteFunctions, itemIndex: number): { id: string; message: Record<number, string> } {
	const noteId = requiredString(context, 'noteId', itemIndex, 'The Note ID');
	const parentNoteId = requiredString(context, 'parentNoteId', itemIndex, 'The Parent Note ID');
	return {
		id: `${enc(parentNoteId)}_${enc(noteId)}`,
		message: { 404: `Note "${noteId}" has no placement under "${parentNoteId}"` },
	};
}

async function create(context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const body: IDataObject = {
		noteId: requiredString(context, 'noteId', itemIndex, 'The Note ID'),
		parentNoteId: requiredString(context, 'parentNoteId', itemIndex, 'The Parent Note ID'),
		...(context.getNodeParameter('options', itemIndex, {}) as IDataObject),
	};
	return toItems(context, itemIndex, await triliumApiRequest(context, { method: 'POST', endpoint: '/branches', body }));
}

async function get(context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const { id, message } = branchPath(context, itemIndex);
	return toItems(context, itemIndex, await triliumApiRequest(context, { method: 'GET', endpoint: `/branches/${id}` }, message));
}

async function update(context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const { id, message } = branchPath(context, itemIndex);
	const { prefix, notePosition } = context.getNodeParameter('options', itemIndex, {}) as IDataObject;
	const body: IDataObject = {};
	if (prefix !== undefined) body.prefix = prefix;
	if (notePosition !== undefined) body.notePosition = notePosition;
	if (Object.keys(body).length === 0) {
		throw new NodeOperationError(context.getNode(), 'Set a prefix or a position to update', { itemIndex });
	}
	return toItems(context, itemIndex, await triliumApiRequest(context, { method: 'PATCH', endpoint: `/branches/${id}`, body }, message));
}

async function remove(context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const { id, message } = branchPath(context, itemIndex);
	await triliumApiRequest(context, { method: 'DELETE', endpoint: `/branches/${id}` }, message);
	return toItems(context, itemIndex, {
		noteId: context.getNodeParameter('noteId', itemIndex),
		parentNoteId: context.getNodeParameter('parentNoteId', itemIndex),
		deleted: true,
	});
}

export const branchModule: ResourceModule = {
	operations: { create, get, update, delete: remove },
};
