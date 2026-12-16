import { node } from "@elysia/node";
import { createApp } from "../apps/elysia.ts";
import { port } from "../shared.ts";

createApp({ adapter: node() }).listen(port);
