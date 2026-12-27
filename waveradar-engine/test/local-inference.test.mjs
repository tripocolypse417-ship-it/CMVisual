import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { describe, it } from 'node:test';
import { callLocalModel } from '../src/local-inference.mjs';

describe('WaveRadar local inference adapter', () => {
  it('rejects non-loopback endpoints before sending data', async () => {
    await assert.rejects(
      callLocalModel({ baseUrl: 'https://example.com', model: 'test-model', messages: [{ role: 'user', content: 'x' }] }),
      /LOCAL_MODEL_ENDPOINT_MUST_BE_LOOPBACK_HTTP/
    );
  });

  it('uses only the local OpenAI-compatible endpoint and returns proposal text', async t => {
    let received;
    const server = createServer(async (req, res) => {
      let body = '';
      for await (const chunk of req) body += chunk;
      received = { url: req.url, body: JSON.parse(body) };
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: 'Proposed test plan; no code changed.' } }] }));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
    const address = server.address();
    const result = await callLocalModel({
      baseUrl: 'http://127.0.0.1:' + address.port,
      model: 'local-test',
      messages: [{ role: 'user', content: 'Plan only' }]
    });
    assert.equal(received.url, '/v1/chat/completions');
    assert.equal(received.body.stream, false);
    assert.equal(result.content, 'Proposed test plan; no code changed.');
    assert.match(result.endpoint, /^http:\/\/127\.0\.0\.1:/);
  });
  it('rejects oversized local model responses while streaming', async t => {
    const server = createServer((req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('x'.repeat(2_000_001));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
    await assert.rejects(
      callLocalModel({
        baseUrl: 'http://127.0.0.1:' + server.address().port,
        model: 'local-test',
        messages: [{ role: 'user', content: 'bounded response test' }]
      }),
      /LOCAL_MODEL_RESPONSE_TOO_LARGE/
    );
  });

});
