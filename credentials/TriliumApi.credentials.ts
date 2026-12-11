import type {
	IAuthenticateGeneric,
	IconFile,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class TriliumApi implements ICredentialType {
	name = 'triliumApi';
	displayName = 'Trilium API';
	icon = 'file:trilium.svg' as IconFile;
	documentationUrl = 'https://docs.triliumnotes.org/user-guide/advanced-usage/etapi';
	properties: INodeProperties[] = [
		{
			displayName: 'URL',
			name: 'url',
			type: 'string',
			default: '',
			placeholder: 'https://trilium.example.com',
			description: 'Base URL of your Trilium server. A trailing /etapi is accepted and ignored.',
			required: true,
		},
		{
			displayName: 'ETAPI Token',
			name: 'token',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			description: 'Create one in Trilium under Options > ETAPI',
			required: true,
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: { Authorization: '={{$credentials.token}}' },
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: "={{$credentials.url.replace(/\\/+$/, '').replace(/\\/etapi$/, '')}}/etapi",
			url: '/app-info',
			method: 'GET',
		},
	};
}
