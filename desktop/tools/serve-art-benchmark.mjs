import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const folder = path.resolve(process.argv[2] || "output/art-benchmark-2026-10-18");
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, "http://localhost").pathname).replace(/^\//, "") || "gallery.html";
  if (path.basename(name) !== name || !/\.(html|png)$/.test(name)) { res.writeHead(404).end(); return; }
  const file = path.join(folder, name);
  if (!fs.existsSync(file)) { res.writeHead(404).end(); return; }
  res.setHeader("Content-Type", name.endsWith(".png") ? "image/png" : "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store"); fs.createReadStream(file).pipe(res);
});
server.listen(0, "127.0.0.1", () => process.stdout.write(`Art comparison gallery: http://127.0.0.1:${server.address().port}/\n`));
