import type { IExecuteFunctions, INodeExecutionData, INodeType, INodeTypeDescription } from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import type { ResourceModule } from '../Common/GenericFunctions';
import { attributeDescription, attributeModule } from './resources/attribute';
import { branchDescription, branchModule } from './resources/branch';
import { calendarDescription, calendarModule } from './resources/calendar';
import { noteDescription, noteModule } from './resources/note';

const modules: Record<string, ResourceModule> = {
	note: noteModule,
	attribute: attributeModule,
	branch: branchModule,
	calendar: calendarModule,
};

export class Trilium implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Trilium',
		name: 'trilium',
		icon: 'file:trilium.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Work with the notes in your Trilium instance through ETAPI',
		usableAsTool: true,
		defaults: {
			name: 'Trilium',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'triliumApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Attribute', value: 'attribute' },
					{ name: 'Branch', value: 'branch' },
					{ name: 'Calendar', value: 'calendar' },
					{ name: 'Note', value: 'note' },
				],
				default: 'note',
			},
			...noteDescription,
			...attributeDescription,
			...branchDescription,
			...calendarDescription,
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const inputItems = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let itemIndex = 0; itemIndex < inputItems.length; itemIndex++) {
			try {
				const resource = this.getNodeParameter('resource', itemIndex) as string;
				const operation = this.getNodeParameter('operation', itemIndex) as string;
				const run = modules[resource]?.operations[operation];
				if (!run) {
					throw new NodeOperationError(this.getNode(), `Unsupported operation: ${resource}/${operation}`, { itemIndex });
				}
				returnData.push(...(await run(this, itemIndex)));
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: itemIndex } });
					continue;
				}
				if (error instanceof NodeApiError || error instanceof NodeOperationError) {
					// Already a node error: rewrapping it would lose the HTTP status.
					error.context.itemIndex = itemIndex;
					// eslint-disable-next-line @n8n/community-nodes/require-node-api-error
					throw error;
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex });
			}
		}

		return [returnData];
	}
}
