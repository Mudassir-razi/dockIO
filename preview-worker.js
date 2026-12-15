importScripts(
  "./vendor/marked.umd.js",
  "./vendor/wavereact.js?v=35",
  "./markdown-renderer.js?v=37"
);

self.onmessage = ({ data: { id, source, preview } }) => {
  try {
    self.postMessage({ id, html: DocMarkdown.render(source, preview) });
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
