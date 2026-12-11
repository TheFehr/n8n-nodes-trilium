import type { IExecuteFunctions, INodeExecutionData, INodeProperties } from 'n8n-workflow';

import { enc, requiredString, toItems, triliumApiRequest } from '../../Common/GenericFunctions';
import type { ResourceModule } from '../../Common/GenericFunctions';

const R = 'calendar';
const show = (...operations: string[]) => ({ show: { resource: [R], operation: operations } });

export const calendarDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: [R] } },
		options: [
			{ name: 'Get Day Note', value: 'day', description: 'Get the day note for a date, creating it if needed', action: 'Get a day note' },
			{ name: 'Get Inbox Note', value: 'inbox', description: 'Get the inbox note for a date, creating it if needed', action: 'Get an inbox note' },
			{ name: 'Get Month Note', value: 'month', description: 'Get the month note, creating it if needed', action: 'Get a month note' },
			{ name: 'Get Week Note', value: 'week', description: 'Get the week note, creating it if needed', action: 'Get a week note' },
			{ name: 'Get Year Note', value: 'year', description: 'Get the year note, creating it if needed', action: 'Get a year note' },
		],
		default: 'day',
	},
	{
		displayName: 'Date',
		name: 'date',
		type: 'string',
		required: true,
		default: '={{ $now.toFormat("yyyy-MM-dd") }}',
		placeholder: '2026-12-11',
		description: 'Date as YYYY-MM-DD',
		displayOptions: show('day', 'inbox'),
	},
	{
		displayName: 'Week',
		name: 'week',
		type: 'string',
		required: true,
		default: '={{ $now.toFormat("kkkk-\'W\'WW") }}',
		placeholder: '2026-W50',
		description: 'ISO week as YYYY-Www',
		displayOptions: show('week'),
	},
	{
		displayName: 'Month',
		name: 'month',
		type: 'string',
		required: true,
		default: '={{ $now.toFormat("yyyy-MM") }}',
		placeholder: '2026-12',
		description: 'Month as YYYY-MM',
		displayOptions: show('month'),
	},
	{
		displayName: 'Year',
		name: 'year',
		type: 'string',
		required: true,
		default: '={{ $now.toFormat("yyyy") }}',
		placeholder: '2026',
		description: 'Year as YYYY',
		displayOptions: show('year'),
	},
];

function lookup(path: string, param: string, label: string, notFound?: string) {
	return async (context: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> => {
		const value = requiredString(context, param, itemIndex, `The ${label}`);
		return toItems(context, itemIndex, await triliumApiRequest(context, { method: 'GET', endpoint: `${path}/${enc(value)}` }, notFound ? { 404: notFound } : {}));
	};
}

export const calendarModule: ResourceModule = {
	operations: {
		day: lookup('/calendar/days', 'date', 'Date'),
		week: lookup('/calendar/weeks', 'week', 'Week', 'Week notes are disabled. Add the label #enableWeekNote to the calendar root note.'),
		month: lookup('/calendar/months', 'month', 'Month'),
		year: lookup('/calendar/years', 'year', 'Year'),
		inbox: lookup('/inbox', 'date', 'Date'),
	},
};
