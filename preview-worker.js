importScripts(
  "./vendor/marked.umd.js",
  "./vendor/wavereact.js?v=27",
  "./markdown-renderer.js?v=28"
);

self.onmessage = ({ data: { id, source, preview } }) => {
  try {
    self.postMessage({ id, html: DocMarkdown.render(source, preview) });
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
