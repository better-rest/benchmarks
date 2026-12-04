import { serve } from "@hono/node-server";
import { app } from "../apps/hono.ts";
import { port } from "../shared.ts";

serve({ fetch: app.fetch, port });
