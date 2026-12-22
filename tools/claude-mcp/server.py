"""Authenticated, loopback-only MCP adapter for a strict-mode Classic webhook."""
from __future__ import annotations

import hmac
import os
import re
import threading
import time
import uuid
from dataclasses import dataclass, field
from urllib.parse import urlsplit

import httpx
import uvicorn
from mcp.server.fastmcp import FastMCP
from mcp.server.transport_security import TransportSecuritySettings
from mcp.types import ToolAnnotations
from starlette.responses import PlainTextResponse


@dataclass(frozen=True)
class Config:
    webhook_url: str
    webhook_secret: str = field(repr=False)
    claude_token: str = field(repr=False)
    port: int = 8765
    external_host: str = ''

    def __post_init__(self):
        url = urlsplit(self.webhook_url)
        if (url.scheme != 'http' or url.hostname != '127.0.0.1' or not url.port
                or url.username or url.password or url.query or url.fragment
                or not re.fullmatch(r'/[A-Za-z0-9_-]+', url.path)):
            raise ValueError('Expected an exact loopback webhook URL.')
        if not re.fullmatch(r'[A-Za-z0-9_-]{43,128}', self.claude_token):
            raise ValueError('Use an independent, randomly generated 256-bit Claude token.')
        if not re.fullmatch(r'[A-Za-z0-9_-]{32,128}', self.webhook_secret):
            raise ValueError('Expected a dedicated local webhook secret.')
        if hmac.compare_digest(self.webhook_secret, self.claude_token):
            raise ValueError('The two credentials must be different.')
        if not 1024 <= self.port <= 65535:
            raise ValueError('Invalid local MCP port.')
        if self.external_host and not re.fullmatch(r'[a-zA-Z0-9.-]+(?::443)?', self.external_host):
            raise ValueError('Specify only the exact approved HTTPS hostname, not a URL or wildcard.')

    @classmethod
    def from_env(cls):
        return cls(os.environ['MD_BRIDGE_URL'], os.environ['MD_BRIDGE_SECRET'],
                   os.environ['MD_CLAUDE_TOKEN'], int(os.environ.get('MD_CLAUDE_PORT', '8765')),
                   os.environ.get('MD_CLAUDE_EXTERNAL_HOST', ''))


class RequireBearer:
    """Reject every unauthenticated HTTP request before it reaches the MCP SDK."""
    def __init__(self, app, token: str):
        self.app = app
        self.expected = b'Bearer ' + token.encode('ascii')

    async def __call__(self, scope, receive, send):
        if scope['type'] == 'http':
            auth = [v for k, v in scope['headers'] if k.lower() == b'authorization']
            if len(auth) != 1 or not hmac.compare_digest(auth[0], self.expected):
                await PlainTextResponse('Unauthorized', 401, headers={'WWW-Authenticate': 'Bearer'})(scope, receive, send)
                return
        await self.app(scope, receive, send)


class Bridge:
    def __init__(self, config: Config, transport=None):
        self.config = config
        self.transport = transport
        self.times: list[float] = []
        self.lock = threading.Lock()

    def _request(self, method, headers, payload=None):
        try:
            with httpx.Client(timeout=10, follow_redirects=False, trust_env=False, transport=self.transport) as client:
                with client.stream(method, self.config.webhook_url, headers=headers, json=payload) as response:
                    status = response.status_code
                    if status not in (200, 202):
                        raise RuntimeError(f'Local office refused the request (HTTP {status}).')
                    data = bytearray()
                    for chunk in response.iter_bytes():
                        data.extend(chunk)
                        if len(data) > 65_536:
                            raise RuntimeError('Office response exceeded the allowed size.')
            import json
            item = json.loads(data)
        except (httpx.HTTPError, ValueError):
            raise RuntimeError('Local office unreachable or response invalid. Do not automatically retry a submission.') from None
        if not isinstance(item, dict) or item.get('ok') is not True:
            raise RuntimeError('Local office did not acknowledge this request.')
        return status, item

    def submit(self, message: str, title: str):
        if not isinstance(message, str) or not 1 <= len(message.strip()) <= 4000:
            raise ValueError('Use a nonempty task description of at most 4000 characters.')
        if not isinstance(title, str) or not 1 <= len(title.strip()) <= 80:
            raise ValueError('Use a short title of at most 80 characters.')
        with self.lock:
            now = time.monotonic()
            self.times = [t for t in self.times if now - t < 60]
            if len(self.times) >= 5:
                raise RuntimeError('Submission limit reached. Wait a minute.')
            self.times.append(now)
        status, result = self._request('POST', {'x-md-webhook-secret': self.config.webhook_secret,
                                                 'x-md-delivery': str(uuid.uuid4())},
                                       {'message': message, 'title': title, 'kind': 'directive', 'from': 'Claude'})
        # Only the compatible strict-local build should be used; never falsely claim an auto-start was held.
        if status != 202 or result.get('pending') is not True:
            raise RuntimeError('Office did not hold the request for approval. Disable the connector and inspect its configuration; do not resubmit.')
        token = result.get('token')
        if not isinstance(token, str) or not re.fullmatch(r'[a-f0-9]{48}', token):
            raise RuntimeError('Office did not return a valid task token.')
        return {'status': 'awaiting-approval', 'task_token': token, 'note': 'Approve this task in Munder Difflin before it starts.'}

    def status(self, task_token: str):
        if not isinstance(task_token, str) or not re.fullmatch(r'[a-f0-9]{48}', task_token):
            raise ValueError('Invalid task token.')
        _, result = self._request('GET', {'x-md-webhook-token': task_token})
        return {key: result[key][:16000] for key in ('status', 'title', 'result') if isinstance(result.get(key), str)}


def make_app(config: Config, bridge=None):
    bridge = bridge or Bridge(config)
    hosts = [f'127.0.0.1:{config.port}', f'localhost:{config.port}', '127.0.0.1', 'localhost']
    if config.external_host:
        hosts.append(config.external_host)
    mcp = FastMCP('Munder Classic - Claude bridge',
                  instructions='Submit a specific task for the owner to review. Use task_status only with the returned token. Do not automatically retry submissions.',
                  stateless_http=True, json_response=True, host='127.0.0.1', port=config.port,
                  max_request_body_size=32768,
                  transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=True, allowed_hosts=hosts, allowed_origins=['https://claude.ai']))

    @mcp.tool(structured_output=True, annotations=ToolAnnotations(readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=False))
    def submit_task(message: str, title: str) -> dict[str, str]:
        """Queue a task for the owner's approval in Munder Difflin. It does not run until approved."""
        return bridge.submit(message, title)

    @mcp.tool(structured_output=True, annotations=ToolAnnotations(readOnlyHint=True, destructiveHint=False, idempotentHint=True, openWorldHint=False))
    def task_status(task_token: str) -> dict[str, str]:
        """Read the status and result of only the task identified by its private task token."""
        return bridge.status(task_token)

    return RequireBearer(mcp.streamable_http_app(), config.claude_token)


def main():
    config = Config.from_env()
    # A remote HTTPS ingress is a separate, optional deployment. Never bind publicly.
    uvicorn.run(make_app(config), host='127.0.0.1', port=config.port, proxy_headers=False,
                access_log=False, log_level='warning')


if __name__ == '__main__':
    main()
