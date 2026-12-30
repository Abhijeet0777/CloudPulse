# CloudPulse

Track cloud resources, investigate open incidents, and see what changed across AWS, Azure, and Google Cloud. Each account has its own inventory. You enter resource status manually, so you can try the full workflow without connecting a cloud account.

**[Download the offline demo](https://github.com/Abhijeet0777/CloudPulse/raw/refs/heads/main/docs/CloudPulse-demo.zip)** · [Quick start](#quick-start) · [Architecture](#architecture) · [API guide](docs/api.md) · [Tests](#tests) · [Code0](#code0-development-log)

![CloudPulse sample workspace with six running resources, two in maintenance, one stopped and two open incidents](docs/overview.svg)

## Try it in one minute

Unzip the [demo](https://github.com/Abhijeet0777/CloudPulse/raw/refs/heads/main/docs/CloudPulse-demo.zip) and open `CloudPulse.html` in a browser. The sample workspace runs entirely in memory. Refresh to reset it.

1. In **Resources**, search for `api-gateway` and try to delete it. An open incident blocks deletion.
2. In **Incidents**, filter by **Open** and resolve **High error rate**.
3. Open **Activity** to see the resolution, then return to **Overview**. The open count drops from two to one.

The dashboard shows a seven-day incident trend and the share of resources currently marked **Running**. The percentage measures the current inventory, not uptime.

## Quick start

For persistent workspaces, install **Node.js 22.14+** and **MongoDB Community**. Start MongoDB on port 27017, then run the following commands.

```sh
git clone https://github.com/Abhijeet0777/CloudPulse.git
cd CloudPulse
npm ci
npm run build
npm start
```

Open [CloudPulse on port 4173](http://127.0.0.1:4173) and create an account. Add a resource, refresh the page, and confirm it remains in your inventory. Rebuild after frontend changes.

<details>
<summary>Configuration and local MongoDB setup</summary>

On macOS with MongoDB Community installed through Homebrew, run `brew services start mongodb/brew/mongodb-community`.

| Environment variable | Default | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/cloudpulse` | Application database |
| `HOST` | `127.0.0.1` | Network interface |
| `PORT` | `4173` | HTTP port |
| `NODE_ENV` | Unset | Setting `production` requires HTTPS for session cookies |

Pass variables through the shell. Keep database credentials out of Git.

</details>

## Architecture

| Component | Responsibility |
| --- | --- |
| [React interface](src/App.jsx) | Search, filter and sort records, edit resources, and report or resolve incidents. Tailwind CSS handles layout. |
| [Dashboard](src/Insights.jsx) | Calculate health totals and plot daily reports with Recharts. |
| [Shared rules](domain.js) | Validate changes, protect resources with open incidents, and preserve names in incident history. |
| [Express API](server/app.js) | Serve the Vite build, authenticate requests, and save one board per account through Mongoose. |
| [Authentication](server/auth.js) | Salt and hash passwords with scrypt. The server stores only a digest of each random session token. |

**What happens if two tabs edit the same board?** Each write includes the revision the user saw. MongoDB applies the change only if that revision still matches. A competing edit returns `409 Conflict`, keeping the first change intact. [See the request format and recovery steps](docs/api.md#conflicts).

## Tests

| Command | Coverage | Verified result |
| --- | --- | --- |
| `npm test` | [Domain rules](tests/unit.js), [Express routes](tests/routes.js) and [React rendering](tests/render.js) | 15 passed |
| `npm run test:db` | [HTTP and MongoDB integration](tests/integration.js) covering login, account isolation, conflicts, incident resolution and logout | 1 passed |

The integration test creates and removes a randomly named local database on port 27017. It ignores `MONGODB_URI`. A browser check also confirmed that resolving an incident updates the activity feed and dashboard count.

## Code0 development log

The following reviews used **CodeZero 2.3.9** in VS Code. Git Tree provided the diffs, and Codex assisted with implementation and tests. CodeZero chat was not connected during these reviews.

- **Account isolation.** Comparing the two sections of the integration test revealed that the second account attempted deletion after the owner had already removed the resource. I moved the check earlier and verified that the owner could still retrieve the record. Both the Express and MongoDB tests passed.
- **Concurrent updates.** The route diff showed where the existing stale-request test stopped. I added a race between the initial read and the database write, then verified one conditional write attempt, a `409` response and an unchanged original board.
- **Incident history.** Reviewing the rename and resolution steps together helped me check that both incidents referenced the same resource ID. The test confirmed that deletion remained blocked until both incidents closed and that each retained its original resource name.

[Review the test changes](https://github.com/Abhijeet0777/CloudPulse/commit/06c6599)

## Scope and limitations

CloudPulse is a manual inventory for individual accounts. It has no provider polling, shared workspaces or password recovery. Activity retains the latest 100 changes. Storing a board in one document suits small inventories. Larger deployments would need separate collections and pagination.

Before exposing the API publicly, add rate limiting, review dependencies, configure HTTPS and restrict database access.
