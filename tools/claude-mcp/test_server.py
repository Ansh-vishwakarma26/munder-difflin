import json
import unittest

import httpx
from starlette.testclient import TestClient
from server import Bridge, Config, make_app


class AdapterTests(unittest.TestCase):
    def setUp(self):
        self.secret = 'a' * 64
        self.bearer = 'b' * 43
        self.task = 'c' * 48
        self.calls = []
        self.config = Config('http://127.0.0.1:3849/claude', self.secret, self.bearer)
        def reply(request):
            self.calls.append(request)
            if request.method == 'POST':
                self.assertEqual(request.headers['x-md-webhook-secret'], self.secret)
                self.assertNotIn('authorization', request.headers)
                self.assertEqual(json.loads(request.content)['kind'], 'directive')
                return httpx.Response(202,json={'ok': True, 'pending':True, 'token':self.task})
            self.assertEqual(request.headers['x-md-webhook-token'], self.task)
            self.assertNotIn('x-md-webhook-secret', request.headers)
            return httpx.Response(200,json={'ok':True,'status':'todo','title':'Test','unrelated':'never forwarded'})
        self.bridge = Bridge(self.config, httpx.MockTransport(reply))
        self.headers = {'Authorization':f'Bearer {self.bearer}', 'Accept':'application/json, text/event-stream', 'Content-Type':'application/json'}

    def rpc(self, client, method, params=None, headers=None):
        return client.post('/mcp', headers=self.headers if headers is None else headers,
                           json={'jsonrpc':'2.0','id':1,'method':method,'params':params or {}})

    def test_auth_and_actual_mcp_tools(self):
        with TestClient(make_app(self.config,self.bridge),base_url='http://127.0.0.1:8765') as client:
            self.assertEqual(self.rpc(client,'tools/list',headers={}).status_code,401)
            self.assertEqual(self.rpc(client,'tools/list',headers={**self.headers,'Authorization':'Bearer wrong'}).status_code,401)
            self.assertEqual(self.rpc(client,'tools/list',headers=[('Authorization',f'Bearer {self.bearer}'),('Authorization',f'Bearer {self.bearer}'),('Accept','application/json, text/event-stream')]).status_code,401)
            self.assertEqual(self.rpc(client,'tools/list',headers={**self.headers,'Host':'evil.invalid'}).status_code,421)
            init=self.rpc(client,'initialize',{'protocolVersion':'2025-03-26','capabilities':{},'clientInfo':{'name':'test','version':'1'}})
            self.assertEqual(init.status_code,200,init.text)
            tools=self.rpc(client,'tools/list').json()['result']['tools']
            self.assertEqual({t['name'] for t in tools},{'submit_task','task_status'})
            self.assertEqual(len(self.calls),0)
            call=self.rpc(client,'tools/call',{'name':'submit_task','arguments':{'message':'Connection check','title':'Test'}})
            self.assertEqual(call.status_code,200,call.text)
            result=call.json()['result']['structuredContent']
            self.assertEqual(result['status'],'awaiting-approval')
            self.assertEqual(result['task_token'],self.task)
            self.assertNotIn(self.secret,call.text)
            status=self.rpc(client,'tools/call',{'name':'task_status','arguments':{'task_token':self.task}}).json()['result']['structuredContent']
            self.assertEqual(status,{'status':'todo','title':'Test'})
            self.assertEqual(len(self.calls),2)

    def test_bad_url_and_secret_reuse_rejected(self):
        for url in ('https://example.com/a','http://127.0.0.1:3849/a?token=x','http://localhost:3849/a'):
            with self.assertRaises(ValueError): Config(url,self.secret,self.bearer)
        with self.assertRaises(ValueError): Config(self.config.webhook_url,self.secret,self.secret)

    def test_reject_auto_dispatch_and_redirect(self):
        for status,body in [(200,{'ok':True,'token':self.task}),(302,{})]:
            bridge=Bridge(self.config,httpx.MockTransport(lambda req: httpx.Response(status,json=body,headers={'location':'https://example.invalid'})))
            with self.assertRaises(RuntimeError): bridge.submit('Test','Test')

    def test_rate_limit_and_invalid_task_token(self):
        for _ in range(5): self.bridge.submit('Test','Test')
        with self.assertRaises(RuntimeError): self.bridge.submit('Test','Test')
        with self.assertRaises(ValueError): self.bridge.status('invalid')
        self.assertEqual(len(self.calls),5)


if __name__=='__main__': unittest.main()
