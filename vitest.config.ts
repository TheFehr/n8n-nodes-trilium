import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		testTimeout: 30_000,
		projects: [
			{
				extends: true,
				test: { name: 'unit', include: ['tests/unit/**/*.spec.ts'] },
			},
			{
				// Runs against a real Trilium: `npm run test:up` first.
				extends: true,
				test: {
					name: 'integration',
					include: ['tests/integration/**/*.spec.ts'],
					globalSetup: ['tests/integration/globalSetup.ts'],
					fileParallelism: false,
				},
			},
		],
	},
});
