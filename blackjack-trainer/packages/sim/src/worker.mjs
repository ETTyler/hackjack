// Worker threads in Node 20 don't inherit tsx's TypeScript loader, so load the worker through tsx's API.
import { tsImport } from 'tsx/esm/api';

await tsImport('./worker.ts', import.meta.url);
