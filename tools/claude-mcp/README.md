# Claude web connector (local development)

This adapter exposes only `submit_task` and `task_status` via MCP Streamable HTTP.
It uses the Classic local webhook transport, not the vendor's paid remote service,
and does not change any model/provider usage limits. The matching `claude-mcp-adapter`
Classic branch forces **every** local-only webhook submission into the owner's
approval queue. Use that build, not the installed vendor app or an older bridge build.

## Local test and setup

Create an isolated Python environment (on D: for Windows), install `requirements.txt`,
then run `python -m unittest -v test_server.py` in this directory. The tests use a
mock office and the real MCP HTTP application, not real credentials.

Run the matching Classic app with `MD_WEBHOOK_LOCAL_ONLY=1`, choose a new office on
D:, and create a dedicated strict custom webhook with guardrails enabled. Copy the
exact loopback webhook address (no public tunnel). The following environment values
are set only in the adapter process; they must never enter chat, a repository,
command-line arguments, or logs:

- `MD_BRIDGE_URL`: exact `http://127.0.0.1:PORT/ENDPOINT` for the dedicated webhook.
- `MD_BRIDGE_SECRET`: its secret. This stays on the computer.
- `MD_CLAUDE_TOKEN`: an independent random 256-bit URL-safe credential. Use a local
  secret manager or a masked prompt; share it only with the intended Claude connector.
- `MD_CLAUDE_PORT`: optional local port (default 8765).
- `MD_CLAUDE_EXTERNAL_HOST`: optional exact approved HTTPS ingress hostname;
  leave unset for local tests. No wildcards.

Run `python server.py`. It binds exclusively to 127.0.0.1 and never creates a tunnel.
Missing, wrong, or duplicate Authorization headers are rejected before MCP handling;
each submission is rate limited, is marked as a directive, and waits for approval
in Classic. The adapter refuses to report success when an office returns auto-dispatch.
Only the requester holding a task token can query that task under the authenticated
connector. Results are bounded, credentials are not forwarded into the agent message,
and redirects and non-loopback webhook destinations are refused.

## Claude web (not deployed by this repository)

Claude's web connector runs on Anthropic's servers, so it cannot reach localhost.
Before internet access, the owner must approve a specific authenticated HTTPS tunnel
or private relay configuration and review what it exposes. Do not forward the local
webhook or expose the computer's file system, shell, or admin endpoints. The HTTPS
endpoint should route only to this adapter; set the exact ingress Host above and
keep bearer authentication and transport checks enabled. Keep the tunnel off when
not in use. No endpoint is public or deployed by default.

Once an approved, working remote endpoint exists, in Claude web use Customize →
Connectors → Add → Custom → Web. Enter the HTTPS `/mcp` URL and configure the fixed
request header `Authorization: Bearer <MD_CLAUDE_TOKEN>` privately in Claude's
connector settings (not in chat). Claude Free currently permits a single custom
connector. Review the two discovered tools, then try a harmless task and approve it
in Classic. A task result is only available while the local app and adapter run.
Disable the tunnel and revoke the dedicated token/webhook secret to disconnect.

For other local applications, the existing [local API/CLI](../../docs/local-dot-bridge.md)
continues to work without Claude or the remote MCP adapter. Remote platform plan and
regional restrictions still apply; the adapter does not bypass them.
