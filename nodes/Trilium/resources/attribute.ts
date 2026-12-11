import type { IDataObject, IExecuteFunctions, INodeExecutionData, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import { enc, requiredString, toItems, triliumApiRequest } from '../../Common/GenericFunctions';
import type { ResourceModule } from '../../Common/GenericFunctions';

const R = 'attribute';
const show = (...operations: string[]) => ({ show: { resource: [R], operation: operations } });
const notFound = (id: string) => ({ 404: `Attribute "${id}" was not found` });

export const attributeDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: [R] } },
		options: [
			{ name: 'Create', value: 'create', description: 'Add a label or relation to a note', action: 'Create an attribute' },
			{ name: 'Delete', value: 'delete', description: 'Delete an attribute', action: 'Delete an attribute' },
			{ name: 'Get', value: 'get', description: 'Get an attribute by its ID', action: 'Get an attribute' },
			{ name: 'Get Many', value: 'getAll', description: 'List the attributes owned by a note', action: 'Get many attributes' },
			{ name: 'Update', value: 'update', description: 'Change the value or position of an attribute', action: 'Update an attribute' },
		],
		default: 'create',
	},
	{
		displayName: 'Note ID',
		name: 'noteId',
		type: 'string',
		required: true,
		default: '',
		displayOptions: show('create', 'getAll'),
	},
	{
		displayName: 'Attribute ID',
		name: 'attributeId',
		type: 'string',
		required: true,
		default: '',
		displayOptions: show('get', 'update', 'delete'),
	},
	{
		displayName: 'Type',
		name: 'type',
		type: 'options',
		options: [
			{ name: 'Label', value: 'label' },
			{ name: 'Relation', value: 'relation' },
		],
		default: 'label',
		displayOptions: show('create'),
	},
	{ displayName: 'Name', name: 'name', type: 'string', required: true, default: '', displayOptions: show('create') },
	{
		displayName: 'Value',
		name: 'value',
		type: 'string',
		default: '',
		description: 'For a relation, the ID of the target note',
		displayOptions: show('create'),
	},
	{
		displayName: 'Options',
		name: 'createOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show('create'),
		options: [
			{ displayName: 'Inheritable', name: 'isInheritable', type: 'boolean', default: false },
			{ displayName: 'Position', name: 'position', type: 'number', default: 10 },
		],
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		description: 'Trilium only allows changing the value of labels. A relation can only be moved.',
		displayOptions: show('update'),
		options: [
			{ displayName: 'Position', name: 'position', type: 'number', default: 10 },
			{ displayName: 'Value', name: 'value', type: 'string', default: '' },
		],
	},
	{
		displayName: 'Filter by Name',
		name: 'filterName',
		type: 'string',
		default: '',
		description: 'Only return attributes with this name',
		displayOptions: show('getAll'),
	},
];

async function create(context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const options = context.getNodeParameter('createOptions', itemIndex, {}) as IDataObject;
	const body: IDataObject = {
		noteId: requiredString(context, 'noteId', itemIndex, 'The Note ID'),
		type: context.getNodeParameter('type', itemIndex),
		name: requiredString(context, 'name', itemIndex, 'The Name'),
		value: String(context.getNodeParameter('value', itemIndex, '')),
		...options,
	};
	return toItems(context, itemIndex, await triliumApiRequest(context, { method: 'POST', endpoint: '/attributes', body }));
}

async function get(context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const id = requiredString(context, 'attributeId', itemIndex, 'The Attribute ID');
	return toItems(context, itemIndex, await triliumApiRequest(context, { method: 'GET', endpoint: `/attributes/${enc(id)}` }, notFound(id)));
}

async function getAll(context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const noteId = requiredString(context, 'noteId', itemIndex, 'The Note ID');
	const name = String(context.getNodeParameter('filterName', itemIndex, '')).trim();
	const note = (await triliumApiRequest(context, { method: 'GET', endpoint: `/notes/${enc(noteId)}` }, { 404: `Note "${noteId}" was not found` })) as {
		attributes?: IDataObject[];
	};
	return toItems(context, itemIndex, (note.attributes ?? []).filter((a) => !name || a.name === name));
}

async function update(context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const id = requiredString(context, 'attributeId', itemIndex, 'The Attribute ID');
	const fields = context.getNodeParameter('updateFields', itemIndex, {}) as IDataObject;
	if (Object.keys(fields).length === 0) {
		throw new NodeOperationError(context.getNode(), 'No update fields were given', { itemIndex });
	}
	return toItems(
		context,
		itemIndex,
		await triliumApiRequest(context, { method: 'PATCH', endpoint: `/attributes/${enc(id)}`, body: fields }, notFound(id)),
	);
}

async function remove(context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const id = requiredString(context, 'attributeId', itemIndex, 'The Attribute ID');
	await triliumApiRequest(context, { method: 'DELETE', endpoint: `/attributes/${enc(id)}` }, notFound(id));
	return toItems(context, itemIndex, { attributeId: id, deleted: true });
}

export const attributeModule: ResourceModule = {
	operations: { create, get, getAll, update, delete: remove },
};
