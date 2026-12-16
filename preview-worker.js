importScripts(
  "./vendor/marked.umd.js",
  "./vendor/wavereact.js?v=36",
  "./markdown-renderer.js?v=38"
);

self.onmessage = ({ data: { id, source, preview } }) => {
  try {
    self.postMessage({ id, html: DocMarkdown.render(source, preview) });
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
