import { createApp } from "@better-rest/server";
import { router } from "../apps/better-rest.ts";
import { port } from "../shared.ts";

// The routes go on Bun's router.
Bun.serve({ ...createApp(router), port });
