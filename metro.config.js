const http = require('node:http');
const https = require('node:https');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const BACKEND_ORIGIN = process.env.BACKEND_ORIGIN || 'http://127.0.0.1:4000';

config.server = {
  ...config.server,
  enhanceMiddleware: (metroMiddleware) => {
    return (req, res, next) => {
      if (req.url && (req.url === '/api' || req.url.startsWith('/api/'))) {
        const target = new URL(req.url, BACKEND_ORIGIN);
        const client = target.protocol === 'https:' ? https : http;
        const headers = {
          ...req.headers,
          host: target.host,
          'x-forwarded-host': req.headers.host || target.host,
          'x-forwarded-proto': req.headers['x-forwarded-proto'] || (req.socket.encrypted ? 'https' : 'http'),
        };
        delete headers['accept-encoding'];

        const proxyReq = client.request(
          {
            hostname: target.hostname,
            port: target.port || (target.protocol === 'https:' ? 443 : 80),
            path: target.pathname + target.search,
            method: req.method,
            headers,
          },
          (proxyRes) => {
            res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
            proxyRes.pipe(res, { end: true });
          }
        );

        proxyReq.on('error', (err) => {
          if (!res.headersSent) {
            res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
          }
          res.end(
            JSON.stringify({
              ok: false,
              code: 'BACKEND_UNREACHABLE',
              message: `Không kết nối được backend (${BACKEND_ORIGIN}). Hãy đảm bảo server backend đang chạy.`,
              details: err.message,
            })
          );
        });

        req.pipe(proxyReq, { end: true });
        return;
      }

      return metroMiddleware(req, res, next);
    };
  },
};

module.exports = config;

