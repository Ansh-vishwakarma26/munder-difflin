'use strict';

// Client for the local-only webhook. Credentials are read from the environment,
// never the command line, source file, URL or error output.
async function main() {
  const [action, message, ...extra] = process.argv.slice(2);
  if (extra.length || !['send', 'status'].includes(action) || (action === 'send' ? !message?.trim() : message !== undefined)) {
    throw new Error('Usage: node tools/dot-bridge.cjs send "message" | status');
  }
  const rawUrl = process.env.MD_BRIDGE_URL;
  const url = new URL(rawUrl || 'http://127.0.0.1:3849/');
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.username || url.password || url.search || url.hash || !/^\/[A-Za-z0-9_-]+$/.test(url.pathname)) {
    throw new Error('MD_BRIDGE_URL must be an exact http://127.0.0.1:PORT/ENDPOINT address.');
  }
  const credential = action === 'send' ? process.env.MD_BRIDGE_SECRET : process.env.MD_BRIDGE_TOKEN;
  if (!credential || /[\r\n]/.test(credential)) throw new Error('Set the appropriate local credential environment variable.');
  const options = { method: action === 'send' ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(15000), headers: {} };
  if (action === 'send') {
    options.headers['x-md-webhook-secret'] = credential;
    options.headers['content-type'] = 'application/json';
    options.headers['x-md-delivery'] = require('node:crypto').randomUUID();
    options.body = JSON.stringify({ message, title: 'Dot request', from: 'Ansh’s Dot', kind: 'directive' });
  } else {
    options.headers['x-md-webhook-token'] = credential;
  }
  let result;
  try { result = await fetch(url, options); } catch { throw new Error('Local bridge unreachable or request timed out; do not blindly retry a send.'); }
  if (!result.ok) throw new Error(`Bridge refused request (HTTP ${result.status}).`);
  const data = await result.json();
  if (!data || data.ok !== true) throw new Error('Bridge did not acknowledge the request.');
  console.log(JSON.stringify(data));
}
main().catch(err => { console.error(err.message); process.exitCode = 1; });
