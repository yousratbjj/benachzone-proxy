// benachzone-proxy — tiny Node proxy for Northflank.
// Forwards every request to houssam's origin (149.56.215.164:80)
// with Host: benachzone.com forced, so the origin serves benachzone.com
// even though the visitor arrived on a *.code.run link.
// Same shape as the working Vercel proxy (lmimtdfhrinkjg.vercel.app),
// only the host changes. Stdlib only — no npm dependencies.
"use strict";

const http = require("http");

const ORIGIN_HOST = process.env.ORIGIN_HOST || "149.56.215.164";
const ORIGIN_PORT = parseInt(process.env.ORIGIN_PORT || "80", 10);
const ORIGIN_HOST_HEADER = process.env.ORIGIN_HOST_HEADER || "benachzone.com";
// Northflank sets PORT for the app; fall back to 8080 locally.
const PORT = parseInt(process.env.PORT || "8080", 10);

const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

const server = http.createServer((req, res) => {
  const headers = { ...req.headers };
  delete headers.host;
  headers.host = ORIGIN_HOST_HEADER;
  headers["x-forwarded-for"] =
    (req.headers["x-forwarded-for"] ? req.headers["x-forwarded-for"] + ", " : "") +
    (req.socket.remoteAddress || "");
  headers["x-forwarded-proto"] = "https";
  delete headers["x-forwarded-host"];

  const proxyReq = http.request(
    {
      host: ORIGIN_HOST,
      port: ORIGIN_PORT,
      method: req.method,
      path: req.url,
      headers,
      timeout: 15000,
    },
    (proxyRes) => {
      const outHeaders = {};
      for (const [k, v] of Object.entries(proxyRes.headers)) {
        if (!HOP_BY_HOP.has(k.toLowerCase())) outHeaders[k] = v;
      }
      res.writeHead(proxyRes.statusCode, outHeaders);
      proxyRes.pipe(res);
    }
  );

  proxyReq.on("timeout", () => {
    proxyReq.destroy(new Error("origin timeout"));
  });
  proxyReq.on("error", (err) => {
    if (!res.headersSent) {
      res.writeHead(502, { "Content-Type": "text/plain" });
    }
    res.end("Origin unreachable: " + err.message);
  });

  req.pipe(proxyReq);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`benachzone-proxy listening on ${PORT}, origin ${ORIGIN_HOST}:${ORIGIN_PORT} Host: ${ORIGIN_HOST_HEADER}`);
});
