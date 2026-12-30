# CloudPulse

A small operations dashboard for keeping a manual inventory of cloud services and tracking incidents against them. Each account owns an independent workspace. No cloud credentials are required.

## Try it

Use Node.js 22.14+ or 24 LTS, npm and MongoDB Community on the same machine. From the repository root run

```sh
npm ci
npm test
npm run build
```

Open **dist/CloudPulse.html** in a modern browser for an interactive, offline demonstration. All changes in this mode are temporary.

For the full application, start MongoDB on 127.0.0.1 port 27017. On macOS with the Homebrew MongoDB Community formula installed, run

```sh
brew services start mongodb/brew/mongodb-community
npm run test:db
npm start
```

Visit http://127.0.0.1:4173 and create an account with an email and a password of 10–128 characters. Refresh after adding a resource to verify persistence. Use **Explore sample data** on the sign-in screen for a temporary workspace. Rebuild after frontend changes.

The server reads MONGODB_URI (default mongodb://127.0.0.1:27017/cloudpulse), HOST (127.0.0.1) and PORT (4173) from the environment. Keep credentials out of Git. For production use HTTPS and NODE_ENV=production for secure cookies. The integration test always uses a randomly named local test database and removes that database on completion.

## One-minute demo

1. Open the sample workspace. Nine resources across three providers appear in the inventory, with six running and two incidents open. Hover over the chart to inspect daily report counts.
2. Add a resource named billing-api with provider AWS, region ap-south-1 and status Running. Search for it under Resources and edit the status to Maintenance.
3. Under Incidents, report a High severity incident titled Payment timeouts for billing-api. Try deleting billing-api. The app blocks deletion while an incident is open.
4. Resolve the incident, delete the resource and open Activity. The resolved incident retains the original resource name. Refresh to reset the sample.

## Design

- React and Tailwind CSS render the forms, inventory, searchable incident log and activity feed. Recharts plots the last seven local calendar days. The ring shows the fraction currently marked Running, not measured uptime.
- Express serves the Vite build and JSON endpoints from the same origin. The browser sends a random session cookie. The server stores its SHA-256 digest and an eight-hour expiry. Passwords use scrypt with a fresh random salt. Signing in replaces the previous session.
- Mongoose stores each user's board in one MongoDB document. A unique email index prevents duplicate accounts. Reads use the authenticated owner. Writes also require the current board revision. Simultaneous edits cannot silently overwrite each other.
- domain.js validates commands and returns a new board with its activity entry. A failed command leaves the original untouched. The demo runs this code in memory. The server always repeats validation for real requests.

| Method | API path | Purpose |
| --- | --- | --- |
| POST | /api/register, /api/login | Establish a session |
| POST | /api/logout | Invalidate the session |
| GET | /api/board | Fetch the current workspace |
| POST | /api/resources | Create a resource |
| PUT, DELETE | /api/resources/:id | Replace or remove a resource |
| POST | /api/incidents | Link an incident to a resource |
| PATCH | /api/incidents/:id | Resolve an incident |

Send application/json for all writes. Board mutations require revision. An incident resolution also requires resolved set to true. A stale revision returns HTTP 409. Refresh before retrying.

## Verification and limitations

- npm test covers validation, lifecycle rules, password verification, React server rendering and Express requests with a stub store. All 15 checks passed locally.
- npm run test:db exercises the HTTP API against MongoDB, including registration, login, stale updates, resolution, deletion, logout and account separation. The integration test passed against local MongoDB on 30 December 2026.
- Browser smoke test on the running app passed. Resolving the sample High error rate incident updated Activity and reduced the open count from two to one.
- Status changes are manual. There is no live provider integration, team sharing, password recovery or automatic polling. Only the latest 100 activity entries are kept. A single document suits small inventories. Large workloads would need separate collections and pagination.
- Before public hosting add rate limiting, review dependency updates and configure HTTPS, secrets and database access controls.

## Code0 development log

CodeZero 2.3.9 in VS Code was used for local Git Tree diff reviews. Codex assisted with implementation and tests. CodeZero chat had no connected provider, and the local repository had no remote for graph indexing. The following work used CodeZero's review tools without AI-generated suggestions from CodeZero.

| Development activity | How Git Tree helped | Independent verification and outcome |
| --- | --- | --- |
| Account isolation | Comparing both changed sections in tests/integration.js showed when the second account attempted deletion relative to the owner's deletion. The previous ordering allowed a missing resource to give a misleading 404. | Moved the check before deletion, restored the owner's cookie and checked that the resource still exists. Reproduced the sequence in a separate Express test using an in-memory store. It passed. The live MongoDB test also passed. |
| Concurrent updates | The tests/routes.js diff placed the existing stale-request assertion beside the simulated race. This made it possible to distinguish rejection before a write from a failed conditional write. | Checked that updateOne was called once with revision 4 and attempted revision 5. Simulating zero modified documents returned HTTP 409 and left the snapshot intact. The regression test passed. |
| Incident history | The tests/unit.js diff showed both resolution steps and the rename in sequence. This helped check that the test used one resource ID despite the two names. | Ran the test with two incidents. After one resolution deletion returned 409. After both resolutions it succeeded and retained the two names recorded at report time. |
