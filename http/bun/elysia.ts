import { createApp } from "../apps/elysia.ts";
import { port } from "../shared.ts";

// Exported for the AOT plugin of the bundle benchmark.
export default createApp().listen(port);
