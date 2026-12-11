# n8n-nodes-trilium

n8n community node for [Trilium Notes](https://github.com/TriliumNext/Trilium), using ETAPI.

## Credentials

Create an ETAPI token in Trilium under **Options > ETAPI**. Enter the server URL (a trailing `/etapi` is accepted) and the token.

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
