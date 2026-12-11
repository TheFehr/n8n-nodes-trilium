import { seed } from '../../scripts/seed-trilium.mjs';

export default async function setup(): Promise<void> {
	const { url, token } = await seed();
	process.env.TRILIUM_URL = url;
	process.env.TRILIUM_TOKEN = token;
}
