import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';

export const NOTE_TYPES: INodePropertyOptions[] = [
	{ name: 'Book (Collection)', value: 'book' },
	{ name: 'Canvas', value: 'canvas' },
	{ name: 'Code', value: 'code' },
	{ name: 'File', value: 'file' },
	{ name: 'Image', value: 'image' },
	{ name: 'Mermaid Diagram', value: 'mermaid' },
	{ name: 'Mind Map', value: 'mindMap' },
	{ name: 'Note Map', value: 'noteMap' },
	{ name: 'Relation Map', value: 'relationMap' },
	{ name: 'Render', value: 'render' },
	{ name: 'Saved Search', value: 'search' },
	{ name: 'Text', value: 'text' },
	{ name: 'Web View', value: 'webView' },
];

// Types for which ETAPI requires a MIME type.
export const MIME_REQUIRED = ['code', 'file', 'image'];

export function defaultMime(type: string): string | undefined {
	if (type === 'code') return 'text/plain';
	if (type === 'file') return 'application/octet-stream';
	if (type === 'image') return 'image/png';
	return undefined;
}

export const attributeCollection = (
	resource: string,
	operations: string[],
	displayName = 'Attributes',
): INodeProperties => ({
	displayName,
	name: 'attributes',
	type: 'fixedCollection',
	typeOptions: { multipleValues: true },
	default: {},
	placeholder: 'Add Attribute',
	displayOptions: { show: { resource: [resource], operation: operations } },
	options: [
		{
			displayName: 'Attribute',
			name: 'values',
			values: [
				{
					displayName: 'Type',
					name: 'type',
					type: 'options',
					options: [
						{ name: 'Label', value: 'label' },
						{ name: 'Relation', value: 'relation' },
					],
					default: 'label',
				},
				{ displayName: 'Name', name: 'name', type: 'string', default: '' },
				{
					displayName: 'Value',
					name: 'value',
					type: 'string',
					default: '',
					description: 'For a relation, the ID of the target note',
				},
			],
		},
	],
});

export interface AttributeInput {
	type: 'label' | 'relation';
	name: string;
	value: string;
}
