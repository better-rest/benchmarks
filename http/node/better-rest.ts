import { createServer } from "node:http";
import { createApp } from "@better-rest/server/node";
import { router } from "../apps/better-rest.ts";
import { port } from "../shared.ts";

createServer(createApp(router)).listen(port);
