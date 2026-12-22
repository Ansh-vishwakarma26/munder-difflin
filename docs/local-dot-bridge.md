# Local command-line connection (optional)

This branch adds an opt-in loopback transport to Classic's existing webhook
server. It does not use desktop screen control, a remote relay, a hosted
Munder Difflin account, or any changes to subscription entitlements. Agents
continue to use their own configured engines, with their own usage limits.
Leave the installed vendor app unchanged. This feature is for a separate
source-built copy of Classic only.

## First-time owner setup

1. Build the branch using the official Classic requirements in README.md.
   On Windows, close any test instance and start the source build from a new
   PowerShell window in the checkout. Set a new development profile and the
   local-only flag before starting:

   ```powershell
   $env:MD_USER_DATA = Join-Path $env:LOCALAPPDATA 'MunderClassic-DotTest'
   New-Item -ItemType Directory -Path $env:MD_USER_DATA -Force | Out-Null
   $env:MD_WEBHOOK_LOCAL_ONLY = '1'
   npm run dev
   ```

   Choose a separate, empty office directory during setup. Do not migrate the
   installed app's data until verified.
2. In Classic's Settings / Triggers, create a dedicated **Custom webhook** for
   Dot. Keep its default schema and **Strict** mode, enable it, and check the
   shown URL starts with `http://127.0.0.1:`. No public tunnel should appear.
   All webhooks in this process are local-only when launched with the flag.
3. In another local terminal set `MD_BRIDGE_URL` to that exact endpoint URL.
   Set `MD_BRIDGE_SECRET` privately in the local terminal or your own secret
   manager, never paste it into a chat, GitHub, or a command argument. The
   wrapper reads the environment only; it does not write a credential file.
   Example PowerShell (substitute only the non-secret URL):

   ```powershell
   $env:MD_BRIDGE_URL = 'http://127.0.0.1:3849/YOUR_ENDPOINT_ID'
   $secret = Read-Host 'Webhook secret' -AsSecureString
   $env:MD_BRIDGE_SECRET = [System.Net.NetworkCredential]::new('', $secret).Password
   node tools/dot-bridge.cjs send 'Connection check: reply only with MUNDER CONNECTED; do not use tools or delegate.'
   Remove-Item Env:MD_BRIDGE_SECRET
   ```

   The returned token is a task-specific read credential. Keep it private. In
   Strict mode the request waits for approval in the app's Inbox before any agent
   begins. Set `MD_BRIDGE_TOKEN` privately to the task token and run
   `node tools/dot-bridge.cjs status` to retrieve that one task's result. Clear it
   from the environment after use. Avoid blind send retries if the result is
   uncertain.

Dot must have authorized terminal access to the same running computer to submit
or poll tasks through this interface. It is not a cloud connection and cannot
wake an offline laptop. There are no extra API keys for model access; this
credential only authorizes submissions to the custom local endpoint. To stop
access, disable the dedicated webhook or stop the app. Keep approvals enabled;
use specific, reviewed tasks. Do not forward the port to the Internet.
