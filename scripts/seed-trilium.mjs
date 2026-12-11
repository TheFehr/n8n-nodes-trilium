// Initialises a fresh Trilium, sets a password and trades it for an ETAPI token.
// Used by the vitest global setup and by scripts/full-test.sh (run directly, it prints
// the token as JSON).
export const PASSWORD = 'integration-test-password';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function status(url) {
	return (await (await fetch(`${url}/api/setup/status`)).json());
}

async function waitFor(url) {
	for (let attempt = 0; attempt < 60; attempt++) {
		try {
			if ((await fetch(`${url}/api/setup/status`)).ok) return;
		} catch {
			// not up yet
		}
		await sleep(1000);
	}
	throw new Error(`Trilium did not come up at ${url}. Run "npm run test:up" first.`);
}

export async function seed(url = process.env.TRILIUM_URL ?? 'http://localhost:18080') {
	await waitFor(url);

	if (!(await status(url)).isInitialized) {
		const created = await fetch(`${url}/api/setup/new-document`, { method: 'POST' });
		if (!created.ok) throw new Error(`new-document failed: ${created.status}`);
		for (let attempt = 0; attempt < 30 && !(await status(url)).isInitialized; attempt++) await sleep(500);
		await fetch(`${url}/set-password`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({ password1: PASSWORD, password2: PASSWORD }),
			redirect: 'manual',
		});
	}

	const login = await fetch(`${url}/etapi/auth/login`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ password: PASSWORD }),
	});
	if (!login.ok) {
		throw new Error(`ETAPI login failed (${login.status}). Use a fresh container: npm run test:down && npm run test:up`);
	}
	return { url, token: (await login.json()).authToken };
}

if (import.meta.url === `file://${process.argv[1]}`) {
	console.log(JSON.stringify(await seed()));
}
