const URL_ = process.env.TRILIUM_URL ?? 'http://localhost:18080';
const PASSWORD = 'integration-test-password';

async function waitFor(path: string): Promise<void> {
	for (let attempt = 0; attempt < 60; attempt++) {
		try {
			if ((await fetch(`${URL_}${path}`)).ok) return;
		} catch {
			// not up yet
		}
		await new Promise((resolve) => setTimeout(resolve, 1000));
	}
	throw new Error(`Trilium did not come up at ${URL_}. Run "npm run test:up" first.`);
}

// Initialises a fresh Trilium, sets a password and trades it for an ETAPI token.
export default async function setup(): Promise<void> {
	await waitFor('/api/setup/status');

	const status = (await (await fetch(`${URL_}/api/setup/status`)).json()) as { isInitialized: boolean };
	if (!status.isInitialized) {
		const created = await fetch(`${URL_}/api/setup/new-document`, { method: 'POST' });
		if (!created.ok) throw new Error(`new-document failed: ${created.status}`);
		for (let attempt = 0; attempt < 30; attempt++) {
			const s = (await (await fetch(`${URL_}/api/setup/status`)).json()) as { isInitialized: boolean };
			if (s.isInitialized) break;
			await new Promise((resolve) => setTimeout(resolve, 500));
		}
		await fetch(`${URL_}/set-password`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({ password1: PASSWORD, password2: PASSWORD }),
			redirect: 'manual',
		});
	}

	const login = await fetch(`${URL_}/etapi/auth/login`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ password: PASSWORD }),
	});
	if (!login.ok) {
		throw new Error(`ETAPI login failed (${login.status}). Use a fresh container: npm run test:down && npm run test:up`);
	}
	process.env.TRILIUM_URL = URL_;
	process.env.TRILIUM_TOKEN = ((await login.json()) as { authToken: string }).authToken;
}
