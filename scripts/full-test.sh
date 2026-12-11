#!/bin/bash
# Full pipeline: build the node, start Trilium, run the vitest suite against it, then run a
# real workflow in a real n8n process with this package installed.
set -euo pipefail

# Load fnm so `node` and `npm` are on PATH (non-interactive bash skips .bashrc).
if command -v fnm &>/dev/null; then
	eval "$(fnm env --shell bash)"
fi

COMPOSE="docker compose -f docker-compose.test.yml"
OUTPUT_FILES="workflow_output.txt"
CREDENTIALS=tests/workflows/credentials.json

on_exit() {
	EXIT_CODE=$?
	if [ $EXIT_CODE -ne 0 ]; then
		echo "Full pipeline failed with exit code $EXIT_CODE"
		for f in $OUTPUT_FILES; do
			if [ -f "$f" ]; then
				echo "--- $f (without sourcemap noise) ---"
				# grep exits 1 on an empty file; that must not stop the cleanup below.
				grep -v "Sourcemap" "$f" | tail -30 || true
			fi
		done
		echo "--- trilium logs (tail) ---"
		$COMPOSE logs --tail 40 trilium || true
	fi
	echo "Cleaning up..."
	$COMPOSE down -v --remove-orphans || true
	rm -f $OUTPUT_FILES $CREDENTIALS
	exit $EXIT_CODE
}
trap on_exit EXIT

PACKAGE_NAME=$(node -p "require('./package.json').name")

echo "Building the node..."
npm run build

# A previous run killed before its trap could clean up would leave stale data behind.
$COMPOSE down -v --remove-orphans 2>/dev/null || true
$COMPOSE up -d --wait trilium

echo "Running the vitest suite against Trilium..."
npx vitest run --project integration

echo "Preparing the n8n credential..."
TOKEN=$(node scripts/seed-trilium.mjs | node -p "JSON.parse(require('fs').readFileSync(0,'utf8')).token")
node -e "
const fs = require('fs');
fs.writeFileSync('$CREDENTIALS', JSON.stringify([{
  id: 'trilium-cred-id',
  name: 'Trilium Integration Test Credential',
  type: 'triliumApi',
  data: { url: 'http://trilium:8080', token: process.argv[1] },
}]));
" "$TOKEN"

# Each n8n process is a fresh one-off container: the package is linked into n8n's
# community-nodes folder exactly the way a real install would find it.
LINK_PACKAGE="
  mkdir -p /home/node/.n8n/nodes/node_modules && \
  rm -f \"/home/node/.n8n/nodes/node_modules/$PACKAGE_NAME\" && \
  ln -sf /home/node/custom-nodes \"/home/node/.n8n/nodes/node_modules/$PACKAGE_NAME\""

run_in_n8n() {
	$COMPOSE run --rm --entrypoint /bin/sh n8n -c "$LINK_PACKAGE && $1"
}

echo "Running the Note Roundtrip workflow..."
run_in_n8n "
  n8n import:credentials --input=/home/node/custom-nodes/$CREDENTIALS && \
  n8n import:workflow --input=/home/node/custom-nodes/tests/workflows/note_roundtrip.json && \
  n8n execute --id=1
" > workflow_output.txt 2>&1 || {
	echo "❌ The Note Roundtrip workflow did not run to completion"
	exit 1
}
if ! grep -q '"status": *"success"' workflow_output.txt; then
	echo "❌ The Note Roundtrip workflow did not finish with status success"
	exit 1
fi
# n8n skips a Code node whose input is empty and still reports success, so the
# assertion must have left its marker in the output.
if ! grep -q '"verified": *"note roundtrip"' workflow_output.txt; then
	echo "❌ The assertion \"note roundtrip\" never ran"
	exit 1
fi
echo "✅ Note Roundtrip workflow succeeded (Create -> Get -> assert -> Delete)"
