// Netlify Server entry point.
// Loads the existing Express app (server.js), which listens on process.env.PORT.
// server.js is required at runtime instead of imported so it is not bundled into
// this file: it resolves data/, uploads/, public/ and the admin files relative to
// its own location (__dirname), so it has to stay at the repository root.
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const serverPath = join(import.meta.dirname, "..", "..", "server.js");
require(serverPath);
