import { app } from "../apps/hono.ts";
import { port } from "../shared.ts";

Bun.serve({ fetch: app.fetch, port });
