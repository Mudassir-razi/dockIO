const { readFile } = require("node:fs/promises");
const { createServer } = require("node:http");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const host = "127.0.0.1";
const port = Number(process.argv[2] ?? 8000);
const pages = new Set([
  "index.html", "dockIO.html", "SystemVerilog_Production_Notes.html", "app.js",
  "styles.css", "manifest.webmanifest", "service-worker.js",
  "markdown-renderer.js", "preview-worker.js",
]);
const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".webmanifest": "application/manifest+json",
};

const server = createServer(async (request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, `http://${host}`).pathname);
  } catch {
    response.writeHead(400).end("Invalid request path");
    return;
  }

  const file = path.resolve(root, pathname === "/" ? "dockIO.html" : "." + pathname);
  const relative = path.relative(root, file);
  const [directory] = relative.split(path.sep);
  if (!pages.has(relative) && directory !== "icons" && directory !== "vendor") {
    response.writeHead(404).end("File not found");
    return;
  }

  try {
    const contents = await readFile(file);
    response.writeHead(200, {
      "Content-Type": contentTypes[path.extname(file)] ?? "application/octet-stream",
      "Content-Length": contents.length,
      "Cache-Control": "no-cache",
    }).end(request.method === "HEAD" ? undefined : contents);
  } catch (error) {
    const missing = ["ENOENT", "EISDIR", "ENOTDIR"].includes(error.code);
    response.writeHead(missing ? 404 : 500).end(missing ? "File not found" : "Could not read file");
  }
});

server.listen(port, host, () => {
  console.log(`docIO is running at http://${host}:${server.address().port}/`);
});
