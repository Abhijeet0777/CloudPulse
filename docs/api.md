# CloudPulse API

[Back to the project](../README.md)

Express serves the interface and API from the same origin. Send JSON with `Content-Type: application/json` on every write, including logout and deletion. Requests are limited to 8 KB.

## Sessions

Register or sign in with an email and a password of 10–128 characters. Both endpoints return `email` and `board` and set the HTTP-only `sid` cookie. Sessions last eight hours. Signing in again invalidates the previous session.

| Method | Path | Body |
| --- | --- | --- |
| POST | `/api/register` | `email`, `password` |
| POST | `/api/login` | `email`, `password` |
| POST | `/api/logout` | `{}` |
| GET | `/api/board` | None |

## Resource and incident workflow

Read `board.revision` from the latest response. Each successful mutation returns the updated `board` with a new revision. Replace the sample IDs and revision numbers below with the values returned by your server.

**1. Create a resource** with `POST /api/resources`.

```json
{
  "revision": 0,
  "name": "billing-api",
  "provider": "AWS",
  "region": "ap-south-1",
  "status": "Running"
}
```

Use `PUT /api/resources/:id` with all four resource fields and the latest revision to edit it. Providers are `AWS`, `Azure` and `Google Cloud`. Statuses are `Running`, `Maintenance` and `Stopped`. Resource names must be unique within the account, ignoring case.

**2. Report an incident** with `POST /api/incidents`. Copy the ID from the new resource.

```json
{
  "revision": 1,
  "resourceId": "<resource-id>",
  "title": "Payment timeouts",
  "severity": "High"
}
```

Severity can be `Critical`, `High`, `Medium` or `Low`. An incident records the resource name at the time of reporting.

**3. Resolve the incident** with `PATCH /api/incidents/:id`. Use the incident ID for this request.

```json
{"revision": 2, "resolved": true}
```

**4. Remove the resource** with `DELETE /api/resources/:id` and a body such as `{"revision": 3}`. Resolved incidents stay in the log.

## Conflicts

An error response contains an `error` string. For example, a stale write returns HTTP 409 with the following body.

```json
{"error": "Board changed. Refresh and retry."}
```

Fetch `GET /api/board`, review the changes, and reapply the intended edit using the new revision. Automatically retrying with a fresh revision could overwrite another edit.

| HTTP status | What to check |
| --- | --- |
| 400 | Invalid fields, malformed JSON or a missing resource reference |
| 401 | Missing or expired session |
| 404 | Record unavailable in the signed-in account |
| 409 | Stale revision, duplicate name or email, open incidents preventing deletion, or repeated resolution |
| 413 | Request exceeds 8 KB |
| 415 | Missing or incorrect JSON content type |
