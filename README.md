# rest-rpc benchmarks

Compares [rest-rpc](https://github.com/simoalanne/rest-rpc) with oRPC, Hono
and Elysia: HTTP throughput on Bun, and type-checking time as the number of
routes grows. Every framework is installed from npm at a pinned version.

```sh
npm install
npm run bench:http        # every case on every framework
npm run bench:typecheck   # 150, 600 and 3,000 routes
```

Results are from one machine and differ between machines. Compare frameworks
measured in the same run only.

## Versions

| Framework | Version |
| --- | --- |
| rest-rpc | 0.9.2 |
| oRPC | 2.0.0-beta.54 |
| Hono | 4.13.23 (`@hono/standard-validator` 0.4.1) |
| Elysia | 2.0.0-rc.6 (`@elysia/eden` 2.0.0-rc.1) |
| TypeScript | 7.0.2 |

## HTTP Throughput

`http/` has one Bun server per framework, and `bun`: Bun's own routes doing
each case's reading and writing with no framework and no validation, the
floor for the frameworks' overhead. `http/run.ts` starts a fresh server for
each case and framework, warms it up for 2 seconds and loads it with
[bombardier](https://github.com/codesenberg/bombardier) for 5 seconds (set
`BENCH_DURATION`). `--check` sends each request once and prints the
response instead. Requires `bun` and `bombardier` on `PATH`.

| Case | Request |
| --- | --- |
| `hello` | `GET /`, a JSON object |
| `params + query` | `GET /id/1?name=bun`, a path param and a validated query, answered as JSON |
| `json body` | `POST /json`, echoes a validated JSON body |
| `error` | `GET /posts/1`, a 404 error with validated data |

Every framework serves every case in its own style:

- **Routing.** rest-rpc and the baseline are matched by Bun's own router.
  oRPC, Hono and Elysia match routes themselves.
- **Validation.** Every input a case reads goes through a schema. The schema
  is a Standard Schema that accepts any value, so the numbers measure each
  framework's validation plumbing rather than a schema library.
- **Errors.** rest-rpc and oRPC throw their typed errors. Hono and Elysia
  throw an error class that their error handler turns into a 404.
- **oRPC** is served with its OpenAPI (REST) handler.

## Type-Checking

`typecheck/run.ts` generates a project per framework with blog post
resources of five routes each (list, get, create, update and remove), every
input a Standard Schema, and a typed client call for every route: rest-rpc's
client, oRPC's `RouterClient`, Hono's `hc` and Elysia's Eden `treaty`.
It runs `tsc --singleThreaded --extendedDiagnostics` on each and reports
instantiations per route and check time. Instantiations are the same in every
run; check time varies between runs and machines.

Each project has lines that must be type errors, so inference falling back to
`any` fails the check.
