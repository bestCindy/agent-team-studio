// Local development adapter for the existing Fetch-compatible runtime.
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import app from './dist/server/index.js';

const port = Number(process.env.PORT || 4173);
const host = '127.0.0.1';
const origin = 'http://' + host + ':' + port;

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, origin);
    if (url.origin !== origin) {
      res.writeHead(400).end('Invalid request URL');
      return;
    }
    const method = req.method || 'GET';
    const init = { method, headers: req.headers };
    if (method !== 'GET' && method !== 'HEAD') {
      // Bound local request bodies before forwarding them to the runtime.
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 60000) {
          res.writeHead(413).end('Request too large');
          return;
        }
        chunks.push(chunk);
      }
      init.body = Buffer.concat(chunks);
    }
    const response = await app.fetch(new Request(url, init));
    res.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body && method !== 'HEAD') Readable.fromWeb(response.body).pipe(res);
    else res.end();
  } catch {
    if (!res.headersSent) res.writeHead(500);
    res.end('Internal server error');
  }
}).listen(port, host, () => console.log('Agent Team Studio running at ' + origin));
