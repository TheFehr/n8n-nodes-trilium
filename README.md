# n8n-nodes-triliumnext

n8n community node for [Trilium Notes](https://github.com/TriliumNext/Trilium), using ETAPI.

## Credentials

Create an ETAPI token in Trilium under **Options > ETAPI**. Enter the server URL (a trailing `/etapi` is accepted) and the token.

## Compatibility

<!-- n8n-node-tooling:compatibility -->
Last tested with n8n 2.50.18 and Trilium 0.108.1.
<!-- /n8n-node-tooling:compatibility -->

## Versioning

The package version mirrors the Trilium it was last tested with: `major.minor` is Trilium's, so `0.108.x` goes with Trilium `0.108`. The patch number is this package's own counter.

- Every change to the node, **including breaking ones**, only bumps the patch. Breaking changes are called out in the release notes, not in the version number. Read the notes before updating.
- When Trilium's major or minor version changes, the next release is `<major>.<minor>.0`, after the nightly compatibility check has passed against the new Trilium.

## Operations

| Resource  | Operations |
|-----------|------------|
| Note      | Search, Get (optionally with content), Get Content, Set Content, Create, Update, Delete, Create Revision, Create or Update |
| Attribute | Create, Get, Get Many (per note), Update, Delete |
| Branch    | Clone, Get, Update, Delete (addressed by parent and note ID) |
| Calendar  | Get Day, Week, Month, Year and Inbox note (created on demand) |

**Create or Update** finds a note below a parent by `#label = value`, creates it if missing, and otherwise updates title, type, content and attributes, changing only what differs. The output lists what changed.

Content is handled as text. Binary file and image content is not supported yet.

## Development

```
npm install
npm run build
npm run test:run
```

## Integration tests

Run against a real Trilium in Docker (needs port 18080):

```
npm run test:up
npm run test:integration
npm run test:down
```

The test setup initialises the fresh instance and creates an ETAPI token itself. `npm run test:run` runs only the offline unit tests.
