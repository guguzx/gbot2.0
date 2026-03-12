import http from 'node:http';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const HOST = process.env.LOCAL_API_HOST || '0.0.0.0';
const PORT = Number(process.env.LOCAL_API_PORT || 3000);
const rootDir = process.cwd();

const readJsonBody = async (req) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('Invalid JSON body');
  }
};

const createRes = (nodeRes) => {
  let statusCode = 200;
  const headers = {};
  let sent = false;

  const flush = (body = '') => {
    if (sent) return;
    sent = true;
    nodeRes.writeHead(statusCode, headers);
    nodeRes.end(body);
  };

  return {
    setHeader(key, value) {
      headers[key] = value;
      return this;
    },
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      headers['Content-Type'] = 'application/json; charset=utf-8';
      flush(JSON.stringify(payload ?? {}));
      return this;
    },
    end(payload = '') {
      flush(payload);
      return this;
    }
  };
};

const getHandlerPath = (pathname) => {
  if (!pathname.startsWith('/api/')) return null;
  const safePath = pathname.replace(/\/+$/, '');
  const filePath = resolve(rootDir, `.${safePath}.js`);
  return existsSync(filePath) ? filePath : null;
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || `${HOST}:${PORT}`}`);
  const handlerPath = getHandlerPath(url.pathname);

  if (!handlerPath) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'API route not found' }));
    return;
  }

  try {
    const body = await readJsonBody(req);
    const reqObj = {
      method: req.method || 'GET',
      headers: req.headers,
      body,
      query: Object.fromEntries(url.searchParams.entries()),
      url: req.url
    };
    const resObj = createRes(res);

    const mod = await import(`${pathToFileURL(handlerPath).href}?t=${Date.now()}`);
    if (typeof mod.default !== 'function') {
      throw new Error('Handler default export is not a function');
    }

    await mod.default(reqObj, resObj);
    if (!res.writableEnded) {
      resObj.status(204).end();
    }
  } catch (error) {
    if (!res.writableEnded) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: error.message || 'Internal server error' }));
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Local API server running at http://${HOST}:${PORT}`);
});

