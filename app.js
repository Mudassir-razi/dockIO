(() => {
  "use strict";

  const THEME_KEY = "portable-docs:theme";
  const SIDEBAR_KEY = "portable-docs:sidebar";
  const PREVIEW_INTERVAL = 250;

  const blankDocumentTemplate = `# My Documentation

**A short description of this document**

Explain what this documentation covers and who it is for.

---

# First Topic

Start writing here. Mention signals such as [[valid]] and [[ready]].

## Example

\`\`\`systemverilog
module example (
  input logic clk
);
  // Add your example here.
endmodule
\`\`\`
`;

  const diagramTemplate = [
    "",
    '<div class="diagram">',
    '<svg viewBox="0 0 700 180" role="img" aria-label="Describe this diagram">',
    '  <rect x="40" y="45" width="180" height="90" rx="8" class="box accent"/>',
    '  <text x="130" y="96" text-anchor="middle" class="title">Input block</text>',
    '  <line x1="220" y1="90" x2="470" y2="90" class="arrow"/>',
    '  <rect x="470" y="45" width="180" height="90" rx="8" class="box"/>',
    '  <text x="560" y="96" text-anchor="middle" class="title">Output block</text>',
    "</svg>",
    "</div>",
    ""
  ].join("\n");

  const waveTemplate = [
    "",
    "```wave",
    "[",
    '  { name: "clk_p,clk_n", wave: "P(.,9)", phase: 5 },',
    '  { name: "count", wave: "(=,10)", data: "ud(1,10)" },',
    "],",
    "[",
    '  { text: "t_VALID", start: 2, end: 5, head: 20, foot: 66 },',
    "]",
    "```",
    ""
  ].join("\n");

  const newDocumentButton = document.getElementById("new-document-button");
  const openDocumentButton = document.getElementById("open-document-button");
  const saveDocumentButton = document.getElementById("save-document-button");
  const modeToggle = document.getElementById("mode-toggle");
  const themeSelect = document.getElementById("theme-select");
  const sidebarToggle = document.getElementById("sidebar-toggle");
  const helperBanner = document.getElementById("helper-banner");
  const blockioDialog = document.getElementById("blockio-dialog");
  let diagramFrame = document.getElementById("blockio-frame");
  const diagramNameInput = document.getElementById("diagram-name");
  const diagramStatus = document.getElementById("diagram-status");
  const DRAW_ORIGIN = "https://embed.diagrams.net";
  let diagramEdit = null;
  const viewShell = document.getElementById("view-shell");
  const editorShell = document.getElementById("editor-shell");
  const documentView = document.getElementById("document-view");
  const sourceEditorHost = document.getElementById("source-editor");
  const editorFindButton = document.getElementById("editor-find-button");
  const editorReplaceButton = document.getElementById("editor-replace-button");
  const editorPreview = document.getElementById("editor-preview");
  const toc = document.getElementById("toc");
  const sidebarBrand = document.getElementById("sidebar-brand");
  const docStatus = document.getElementById("doc-status");
  const fileInput = document.getElementById("markdown-file-input");
  const pictureFolderInput = document.getElementById("picture-folder-input");
  const tableHelperButton = document.getElementById("table-helper-button");
  const tablePicker = document.getElementById("table-picker");
  const figureManager = document.getElementById("figure-manager");
  const figuresToggle = document.getElementById("figures-toggle");
  const figurePicker = document.getElementById("figure-picker");
  const tableGrid = document.getElementById("table-grid");
  const tableSizeLabel = document.getElementById("table-size-label");
  const launchNew = document.getElementById("launch-new");
  const launchOpen = document.getElementById("launch-open");
  const launchDialog = document.getElementById("launch-dialog");
  const app = document.getElementById("app");

  const state = {
    mode: "launch",
    markdown: "",
    savedMarkdown: "",
    diagrams: new Map(),
    savedDiagrams: null,
    fileName: "untitled.md",
    fileHandle: null,
    dirty: false,
    scrollObserver: null,
    previewTimer: null,
    previewPending: false,
    previewAnchors: [],
    renderSerial: 0,
    rendered: {},
    renderRequest: null,
    scrollFrame: null,
    scrollDirection: null,
    scrollMap: null,
    ignoredEditorTop: null,
    ignoredPreviewTop: null,
    tableRows: 1,
    tableCols: 1,
    monacoReady: false,
    applyingEditorValue: false
  };

  let monacoEditor = null;
  let renderWorker;
  let workerBusy = false;
  let pictures = { documentText: null, readFile: null, images: new Map() };
  let pendingPictureFolder;


  function slugify(text, used) {
    const base =
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, "")
        .trim()
        .replace(/\s+/g, "-") || "section";
    let slug = base;
    let suffix = 2;
    while (used.has(slug)) slug = `${base}-${suffix++}`;
    used.add(slug);
    return slug;
  }

  function assignHeadingIds(root, prefix = "") {
    const used = new Set();
    root.querySelectorAll("h1, h2, h3").forEach((heading) => {
      heading.id = prefix + slugify(heading.textContent, used);
    });
  }

  function updateIdentity(root) {
    const title =
      root.querySelector("h1")?.textContent.trim() ||
      state.fileName.replace(/\.md$/i, "") ||
      "Untitled Documentation";
    sidebarBrand.textContent = title;
    document.title = `${title} · Portable Documentation`;
  }

  function rebuildToc(root) {
    toc.innerHTML = "";
    const list = document.createElement("ul");
    root.querySelectorAll("h1, h2, h3").forEach((heading) => {
      const item = document.createElement("li");
      item.className = `toc-depth-${heading.tagName.slice(1)}`;
      const link = document.createElement("a");
      const targetId =
        root === editorPreview ? heading.id.replace(/^preview-/, "") : heading.id;
      link.href = `#${targetId}`;
      link.textContent = heading.textContent;
      item.appendChild(link);
      list.appendChild(item);
    });
    toc.appendChild(list);
    if (root === documentView) setupScrollSpy();
  }

  function setupScrollSpy() {
    if (state.scrollObserver) state.scrollObserver.disconnect();
    const links = [...toc.querySelectorAll("a")];
    const headings = links
      .map((link) => {
        const id = decodeURIComponent(link.hash.slice(1));
        return [...documentView.querySelectorAll("h1, h2, h3")].find(
          (heading) => heading.id === id
        );
      })
      .filter(Boolean);

    const markActive = (id) => {
      links.forEach((link) => {
        link.classList.toggle(
          "active",
          decodeURIComponent(link.hash.slice(1)) === id
        );
      });
    };

    state.scrollObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length) markActive(visible[0].target.id);
      },
      { rootMargin: "-8% 0px -78% 0px", threshold: 0 }
    );

    headings.forEach((heading) => state.scrollObserver.observe(heading));
    if (headings.length) markActive(headings[0].id);
  }

  function setStatus(message) {
    if (docStatus.textContent !== (message || "")) docStatus.textContent = message || "";
  }

  function setDirty(isDirty) {
    state.dirty = isDirty;
    if (state.mode === "edit") {
      setStatus(
        isDirty
          ? "Unsaved changes"
          : state.fileHandle
            ? `Saved · ${state.fileName}`
            : `Ready · ${state.fileName}`
      );
    }
  }

  function syncSavedBaseline() {
    state.savedMarkdown = state.markdown;
    state.savedDiagrams = state.diagrams;
    setDirty(false);
  }

  function documentChanged() {
    return state.markdown !== state.savedMarkdown || state.diagrams !== state.savedDiagrams;
  }

  function loadDocumentText(text) {
    const { markdown, diagrams } = DocMarkdown.readDocument(text);
    state.markdown = markdown;
    state.diagrams = diagrams;
    state.rendered = {};
    resetPictures(text);
  }

  function getEditorValue() {
    return monacoEditor ? monacoEditor.getValue() : state.markdown;
  }

  function setEditorValue(value, keepCursor = false) {
    if (!monacoEditor) {
      state.markdown = value;
      return;
    }
    state.applyingEditorValue = true;
    const model = monacoEditor.getModel();
    const position = keepCursor ? monacoEditor.getPosition() : null;
    if (model && model.getValue() !== value) {
      monacoEditor.setValue(value);
    }
    if (keepCursor && position) monacoEditor.setPosition(position);
    state.applyingEditorValue = false;
  }

  function focusEditor() {
    if (!monacoEditor) return;
    window.requestAnimationFrame(() => {
      monacoEditor.layout();
      monacoEditor.focus();
    });
  }

  function layoutEditor() {
    if (!monacoEditor || state.mode !== "edit") return;
    const width = sourceEditorHost.clientWidth;
    const height = sourceEditorHost.clientHeight;
    if (width > 0 && height > 0) {
      monacoEditor.layout({ width, height });
      previewGeometryChanged();
    }
  }

  function requestRender(mode, source, followEdit = false) {
    const preview = mode === "edit";
    if (state.renderRequest?.mode === mode && state.renderRequest.source === source) return;
    if (state.rendered[mode] === source) {
      state.renderRequest = null;
      return;
    }

    const request = { id: ++state.renderSerial, mode, preview, source, followEdit, edits: [] };
    state.renderRequest = request;
    if (typeof Worker === "function" && renderWorker === undefined) {
      try {
        renderWorker = new Worker("./preview-worker.js?v=38");
        renderWorker.onmessage = ({ data }) => {
          workerBusy = false;
          finishRender(data);
          postRenderRequest();
        };
        renderWorker.onerror = () => {
          renderWorker.terminate();
          renderWorker = null;
          if (state.renderRequest) renderOnMainThread(state.renderRequest);
        };
      } catch {
        renderWorker = null;
      }
    }
    if (renderWorker) {
      postRenderRequest();
    } else {
      renderOnMainThread(request);
    }
  }

  function postRenderRequest() {
    if (workerBusy || !state.renderRequest) return;
    const { id, source, preview } = state.renderRequest;
    workerBusy = true;
    renderWorker.postMessage({ id, source, preview });
  }

  function renderOnMainThread(request) {
    // Local file URLs can prevent worker creation. Keep document viewing available there.
    window.setTimeout(() => {
      if (state.renderRequest !== request) return;
      try {
        finishRender({
          id: request.id,
          html: DocMarkdown.render(request.source, request.preview)
        });
      } catch (error) {
        finishRender({ id: request.id, error: error.message });
      }
    }, 0);
  }

  function finishRender({ id, html, error }) {
    const request = state.renderRequest;
    if (!request || request.id !== id || request.mode !== state.mode) return;
    state.renderRequest = null;
    if (error) {
      setStatus("Could not render Markdown. " + error);
      return;
    }
    if (request.preview && state.markdown === state.rendered.edit) return;

    const root = request.preview ? editorPreview : documentView;
    if (!window.DOMPurify?.isSupported) {
      root.textContent = request.source;
      setStatus("The Markdown renderer could not load. Showing source text.");
      return;
    }
    root.replaceChildren(DOMPurify.sanitize(html, {
      RETURN_DOM_FRAGMENT: true,
      USE_PROFILES: { html: true, svg: true, svgFilters: true },
      FORBID_TAGS: ["style", "form"],
    }));
    hydrateDiagrams(root);
    hydratePictures(root);
    assignHeadingIds(root, request.preview ? "preview-" : "");
    updateIdentity(root);
    rebuildToc(root);
    state.rendered[request.mode] = request.source;

    if (request.preview) {
      const anchors = [];
      for (const marker of root.querySelectorAll(":scope > [data-docio-source]")) {
        const sourceOffset = Number(marker.dataset.docioSource);
        if (!Number.isSafeInteger(sourceOffset) || sourceOffset < 0 || sourceOffset > request.source.length || !marker.nextElementSibling) continue;
        const offset = request.edits.reduce(remapOffset, sourceOffset);
        anchors.push({ element: marker.nextElementSibling, sourceOffset, offset });
      }
      state.previewAnchors = anchors;
      state.scrollMap = null;
      state.scrollDirection = null;
      syncPreviewToEditor(request.followEdit);
    }
  }

  function schedulePreviewUpdate() {
    if (state.mode !== "edit") return;
    if (state.previewTimer !== null) {
      state.previewPending = true;
      return;
    }

    // Render the first edit immediately, then sample the latest source during a burst.
    requestRender("edit", state.markdown, true);
    state.previewTimer = window.setTimeout(() => {
      state.previewTimer = null;
      if (!state.previewPending) return;
      state.previewPending = false;
      schedulePreviewUpdate();
    }, PREVIEW_INTERVAL);
  }

  function remapOffset(offset, changes) {
    let delta = 0;
    for (const { rangeOffset, rangeLength, text } of changes) {
      if (offset < rangeOffset) break;
      if (offset < rangeOffset + rangeLength) return rangeOffset + delta;
      delta += text.length - rangeLength;
    }
    return offset + delta;
  }

  function editorValueChanged(changes = []) {
    if (state.applyingEditorValue) return;
    const value = getEditorValue();
    if (value === state.markdown) return;
    state.markdown = value;
    const edits = [...changes].reverse();
    if (state.renderRequest?.preview) state.renderRequest.edits.push(edits);
    for (const anchor of state.previewAnchors) {
      anchor.offset = value === state.rendered.edit
        ? anchor.sourceOffset
        : remapOffset(anchor.offset, edits);
    }
    state.scrollMap = null;
    setDirty(documentChanged());
    schedulePreviewUpdate();
    queueScrollSync("editor");
  }

  function queueScrollSync(direction) {
    if (state.mode !== "edit" || !monacoEditor) return;
    state.scrollDirection = direction;
    if (state.scrollFrame !== null) return;
    state.scrollFrame = window.requestAnimationFrame(() => {
      const next = state.scrollDirection;
      state.scrollDirection = null;
      state.scrollFrame = null;
      if (state.mode !== "edit") return;
      if (next === "editor") syncPreviewToEditor();
      if (next === "preview") syncEditorToPreview();
    });
  }

  function getScrollMap() {
    if (state.scrollMap) return state.scrollMap;
    const model = monacoEditor.getModel();
    const editorHeight = monacoEditor.getScrollHeight();
    const previewHeight = editorPreview.scrollHeight;
    const previewTop = editorPreview.getBoundingClientRect().top - editorPreview.scrollTop;
    const points = [{ editor: 0, preview: 0 }];

    for (const { element, offset } of state.previewAnchors) {
      const { lineNumber, column } = model.getPositionAt(offset);
      const editor = Math.max(0, monacoEditor.getTopForPosition(lineNumber, column) - 12);
      const preview = Math.max(0, element.getBoundingClientRect().top - previewTop - 12);
      const previous = points[points.length - 1];
      if (editor > previous.editor && preview > previous.preview) points.push({ editor, preview });
    }
    points.push({ editor: editorHeight, preview: previewHeight });
    state.scrollMap = points;
    return points;
  }

  function linkedScrollTop(from, to, top, sourceMax, targetMax) {
    if (top <= 0 || sourceMax <= 0 || targetMax <= 0) return 0;
    if (top >= sourceMax - 1) return targetMax;
    const points = getScrollMap();
    const index = points.findIndex((point) => point[from] >= top);
    if (index <= 0) return Math.min(top, targetMax);
    const start = points[index - 1];
    const end = points[index];
    const fraction = (top - start[from]) / (end[from] - start[from]);
    return Math.min(targetMax, start[to] + fraction * (end[to] - start[to]));
  }

  function syncPreviewToEditor(followEdit = false) {
    if (!monacoEditor || !state.previewAnchors.length) return;
    const editorMax = monacoEditor.getScrollHeight() - monacoEditor.getLayoutInfo().height;
    const previewMax = editorPreview.scrollHeight - editorPreview.clientHeight;
    const editorTop = monacoEditor.getScrollTop();
    let position = linkedScrollTop("editor", "preview", editorTop, editorMax, previewMax);
    if (followEdit && monacoEditor.hasTextFocus()) {
      const { lineNumber, column } = monacoEditor.getPosition();
      const editTop = monacoEditor.getTopForPosition(lineNumber, column) - 12;
      if (editTop >= editorTop && editTop < editorTop + monacoEditor.getLayoutInfo().height) {
        const editPreviewTop = linkedScrollTop(
          "editor", "preview", editTop, monacoEditor.getScrollHeight(), editorPreview.scrollHeight
        );
        const margin = Math.min(40, editorPreview.clientHeight / 5);
        const bottom = position + editorPreview.clientHeight - margin;
        if (editPreviewTop > bottom) position += editPreviewTop - bottom;
      }
    }
    editorPreview.scrollTop = position;
    state.ignoredPreviewTop = editorPreview.scrollTop;
  }

  function syncEditorToPreview() {
    if (!monacoEditor || !state.previewAnchors.length) return;
    const editorMax = monacoEditor.getScrollHeight() - monacoEditor.getLayoutInfo().height;
    const previewMax = editorPreview.scrollHeight - editorPreview.clientHeight;
    const position = linkedScrollTop("preview", "editor", editorPreview.scrollTop, previewMax, editorMax);
    state.ignoredEditorTop = position;
    monacoEditor.setScrollTop(position, monaco.editor.ScrollType.Immediate);
  }

  function previewGeometryChanged() {
    state.scrollMap = null;
    queueScrollSync("editor");
  }

  function updateModeToggle() {
    const toEdit = state.mode !== "edit";
    modeToggle.setAttribute("aria-label", toEdit ? "Edit" : "View");
    modeToggle.title = toEdit ? "Edit" : "View";
  }

  function setMode(mode) {
    window.clearTimeout(state.previewTimer);
    state.previewTimer = null;
    state.previewPending = false;
    state.renderRequest = null;
    state.scrollMap = null;
    state.scrollDirection = null;
    state.mode = mode;
    app.dataset.mode = mode;
    document.documentElement.classList.toggle("is-editing", mode === "edit");
    const isEdit = mode === "edit";
    const isView = mode === "view";

    helperBanner.hidden = !isEdit;
    editorShell.hidden = !isEdit;
    viewShell.hidden = !isView;
    tablePicker.hidden = true;
    tableHelperButton.setAttribute("aria-expanded", "false");
    closeFigurePicker();
    updateModeToggle();

    if (isEdit) {
      setEditorValue(state.markdown);
      const editorSource = getEditorValue();
      if (state.rendered.edit === editorSource) {
        for (const anchor of state.previewAnchors) anchor.offset = anchor.sourceOffset;
        updateIdentity(editorPreview);
        rebuildToc(editorPreview);
        queueScrollSync("editor");
      }
      requestRender("edit", editorSource);
      focusEditor();
      setDirty(documentChanged());
    } else if (isView) {
      if (state.rendered.view === state.markdown) {
        updateIdentity(documentView);
        rebuildToc(documentView);
      }
      requestRender("view", state.markdown);
      setStatus(state.dirty ? "Unsaved changes" : "");
    }
  }

  function toggleEditViewMode() {
    if (state.mode === "launch") return;
    if (state.mode === "edit") {
      state.markdown = getEditorValue();
      setDirty(documentChanged());
      setMode("view");
      return;
    }
    setMode("edit");
  }

  function confirmDiscardIfNeeded() {
    if (!state.dirty) return true;
    return window.confirm("You have unsaved changes. Discard them?");
  }

  function startNewDocument() {
    if (!confirmDiscardIfNeeded()) return;
    loadDocumentText(blankDocumentTemplate);
    pictures.documentText = null;
    state.fileName = "untitled.md";
    state.fileHandle = null;
    syncSavedBaseline();
    setMode("edit");
    setStatus("New document");
  }

  async function openWithFilePicker() {
    if (!confirmDiscardIfNeeded()) return;

    if (window.showOpenFilePicker) {
      try {
        const [handle] = await window.showOpenFilePicker({
          multiple: false,
          types: [
            {
              description: "Markdown",
              accept: {
                "text/markdown": [".md", ".markdown"],
                "text/plain": [".md", ".markdown", ".txt"]
              }
            }
          ]
        });
        const file = await handle.getFile();
        const text = await file.text();
        state.fileHandle = handle;
        state.fileName = file.name || "document.md";
        loadDocumentText(text);
        syncSavedBaseline();
        setMode(state.mode === "launch" ? "view" : "edit");
        setStatus(`Opened ${state.fileName}`);
        return;
      } catch (error) {
        if (error && error.name === "AbortError") return;
      }
    }

    fileInput.value = "";
    fileInput.click();
  }

  async function readFromFileInput(file) {
    const text = await file.text();
    state.fileHandle = null;
    state.fileName = file.name || "document.md";
    loadDocumentText(text);
    syncSavedBaseline();
    setMode(state.mode === "launch" || state.mode === "view" ? "view" : "edit");
    setStatus(`Opened ${state.fileName}`);
  }

  function downloadBlob(content, type, filename) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  function safeFilename(source, extension) {
    const titleMatch = source.match(/^#\s+(.+)$/m);
    const base =
      (titleMatch?.[1] || state.fileName.replace(/\.[^.]+$/, "") || "documentation")
        .trim()
        .replace(/[^A-Za-z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .toLowerCase() || "documentation";
    return `${base}.${extension}`;
  }

  async function saveDocument() {
    if (state.mode === "edit") {
      state.markdown = getEditorValue();
    }
    const markdown = state.markdown;
    const diagrams = state.diagrams;
    const content = DocMarkdown.writeDocument(markdown, diagrams);
    const markSaved = () => {
      state.savedMarkdown = markdown;
      state.savedDiagrams = diagrams;
      setDirty(documentChanged());
    };

    if (state.fileHandle && state.fileHandle.createWritable) {
      try {
        const writable = await state.fileHandle.createWritable();
        await writable.write(content);
        await writable.close();
        markSaved();
        setStatus(`Saved ${state.fileName}`);
        return;
      } catch (error) {
        if (error && error.name === "AbortError") return;
        setStatus("Direct save failed. Downloading a copy instead.");
      }
    }

    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: state.fileName.endsWith(".md")
            ? state.fileName
            : safeFilename(state.markdown, "md"),
          types: [
            {
              description: "Markdown",
              accept: { "text/markdown": [".md"] }
            }
          ]
        });
        const writable = await handle.createWritable();
        await writable.write(content);
        await writable.close();
        state.fileHandle = handle;
        state.fileName = handle.name || state.fileName;
        resetPictures(content);
        hydratePictures(editorPreview);
        hydratePictures(documentView);
        markSaved();
        setStatus(`Saved ${state.fileName}`);
        return;
      } catch (error) {
        if (error && error.name === "AbortError") return;
      }
    }

    const filename = state.fileName.endsWith(".md")
      ? state.fileName
      : safeFilename(state.markdown, "md");
    downloadBlob(content, "text/markdown;charset=utf-8", filename);
    markSaved();
    setStatus(`Downloaded ${filename}`);
  }

  function replaceEditorRange(text) {
    if (!monacoEditor) return;
    const selection = monacoEditor.getSelection();
    monacoEditor.executeEdits("portable-docs", [
      {
        range: selection,
        text,
        forceMoveMarkers: true
      }
    ]);
    const model = monacoEditor.getModel();
    const endPos = model.getPositionAt(
      model.getOffsetAt(selection.getStartPosition()) + text.length
    );
    monacoEditor.setPosition(endPos);
    monacoEditor.focus();
  }

  const diagramImages = new WeakMap();
  const emptyDraw = '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel>';

  function resetPictures(documentText) {
    for (const image of pictures.images.values()) {
      image.then(url => URL.revokeObjectURL(url), () => {});
    }
    pictures = { documentText, readFile: null, images: new Map() };
    pendingPictureFolder = null;
  }

  function setPictureFolder(context, readFile) {
    if (pictures !== context) return;
    context.readFile = readFile;
    hydratePictures(editorPreview);
    hydratePictures(documentView);
  }

  async function choosePictureFolder(message) {
    const context = pictures;
    const { fileHandle, fileName } = state;
    if (!window.showDirectoryPicker) {
      pendingPictureFolder = { context, fileName, message };
      pictureFolderInput.value = "";
      pictureFolderInput.click();
      return;
    }
    try {
      const folder = await window.showDirectoryPicker(fileHandle ? { startIn: fileHandle } : {});
      const candidate = await folder.getFileHandle(fileName);
      const matches = fileHandle?.isSameEntry
        ? await fileHandle.isSameEntry(candidate)
        : await (await candidate.getFile()).text() === context.documentText;
      if (!matches) throw new Error("Wrong folder");
      setPictureFolder(context, async path => {
        const parts = path.split("/");
        const name = parts.pop();
        let directory = folder;
        for (const part of parts) directory = await directory.getDirectoryHandle(part);
        return (await directory.getFileHandle(name)).getFile();
      });
    } catch (error) {
      if (pictures === context && error.name !== "AbortError") {
        message.textContent = "Choose the folder that contains " + fileName + ".";
      }
    }
  }

  pictureFolderInput.addEventListener("change", async () => {
    if (!pendingPictureFolder) return;
    const { context, fileName, message } = pendingPictureFolder;
    pendingPictureFolder = null;
    const files = new Map(Array.from(pictureFolderInput.files, file => [
      file.webkitRelativePath.slice(file.webkitRelativePath.indexOf("/") + 1), file
    ]));
    pictureFolderInput.value = "";
    try {
      if (await files.get(fileName)?.text() !== context.documentText) throw new Error("Wrong folder");
      setPictureFolder(context, path => files.get(path));
    } catch {
      if (pictures === context) message.textContent = "Choose the folder that contains " + fileName + ".";
    }
  });

  function pictureUrl(context, path) {
    if (!context.images.has(path)) {
      const image = Promise.resolve().then(() => context.readFile(path)).then(file => {
        if (!file) throw new Error("Missing image");
        return URL.createObjectURL(file);
      });
      context.images.set(path, image);
      image.catch(() => context.images.delete(path));
    }
    return context.images.get(path);
  }

  function hydratePictures(root) {
    const context = pictures;
    for (const figure of root.querySelectorAll("figure.picture[data-picture-path]")) {
      const path = DocMarkdown.picturePath(figure.dataset.picturePath);
      if (!path) continue;
      const message = document.createElement("span");
      message.setAttribute("role", "status");
      figure.replaceChildren(message);
      if (!context.readFile) {
        if (context.documentText === null) {
          message.textContent = "Save and open this Markdown file to load " + path + ".";
          continue;
        }
        message.textContent = path;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "helper-button";
        button.textContent = "Choose Markdown folder";
        button.addEventListener("click", () => choosePictureFolder(message));
        figure.append(" ", button);
        continue;
      }
      message.textContent = "Loading " + path + "…";
      const current = () => pictures === context && figure.isConnected && figure.firstChild === message;
      const unavailable = () => { if (current()) message.textContent = "Could not display " + path + "."; };
      pictureUrl(context, path).then(url => {
        if (!current()) return;
        const img = document.createElement("img");
        img.alt = path.split("/").at(-1);
        img.addEventListener("load", () => {
          if (current()) {
            figure.replaceChildren(img);
            if (root === editorPreview) previewGeometryChanged();
          }
        }, { once: true });
        img.addEventListener("error", unavailable, { once: true });
        img.src = url;
      }, unavailable);
    }
  }

  function closeFigurePicker() {
    figurePicker.hidden = true;
    figuresToggle.setAttribute("aria-expanded", "false");
  }

  function deleteUnusedFigure(key, entry) {
    if (state.diagrams.get(key) !== entry) return;
    if (DocMarkdown.diagramReferences(getEditorValue())[entry.kind].has(key)) {
      paintFigurePicker();
      setStatus("Remove the Markdown references before deleting this figure.");
      figuresToggle.focus();
      return;
    }
    if (!window.confirm(`Delete the unused figure “${entry.name}”?`)) return;
    state.diagrams = new Map(state.diagrams);
    state.diagrams.delete(key);
    hydrateDiagrams(editorPreview);
    hydrateDiagrams(documentView);
    previewGeometryChanged();
    setDirty(documentChanged());
    paintFigurePicker();
    figuresToggle.focus();
    setStatus("Deleted figure: " + entry.name);
  }

  function paintFigurePicker() {
    figurePicker.replaceChildren();
    if (!state.diagrams.size) {
      figurePicker.textContent = "No saved figures.";
      return;
    }
    const references = DocMarkdown.diagramReferences(getEditorValue());
    const list = document.createElement("ul");
    list.setAttribute("aria-label", "Saved figures");
    for (const [key, entry] of state.diagrams) {
      const used = references[entry.kind].has(key);
      const row = document.createElement("li");
      const info = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = entry.name;
      const detail = document.createElement("small");
      detail.textContent = "Draw.io" + (used ? " · In use" : " · Unused");
      info.append(name, detail);
      const edit = document.createElement("button");
      edit.className = "helper-button";
      edit.type = "button";
      edit.textContent = "Edit";
      edit.setAttribute("aria-label", "Edit figure " + entry.name);
      edit.addEventListener("click", () => {
        closeFigurePicker();
        figuresToggle.focus();
        openDiagram(entry.kind, { name: entry.name });
      });
      row.append(info, edit);
      if (!used) {
        const remove = document.createElement("button");
        remove.className = "helper-button";
        remove.type = "button";
        remove.textContent = "Delete";
        remove.setAttribute("aria-label", "Delete figure " + entry.name);
        remove.addEventListener("click", () => deleteUnusedFigure(key, entry));
        row.append(remove);
      }
      list.append(row);
    }
    figurePicker.append(list);
  }

  function hydrateDiagrams(root) {
    for (const figure of root.querySelectorAll("[data-diagram-kind][data-diagram-name]")) {
      const { diagramKind: kind, diagramName: name } = figure.dataset;
      const match = state.diagrams.get(DocMarkdown.diagramKey(name));
      const entry = match?.kind === kind ? match : null;
      const image = figure.querySelector(".diagram-image");
      const caption = figure.querySelector("figcaption");
      const button = figure.querySelector(".blockio-edit");
      if (!image || !caption || !button) continue;
      if (entry && !diagramImages.has(entry)) {
        try {
          diagramImages.set(entry, DocMarkdown.diagramImage(entry));
        } catch {
          diagramImages.set(entry, "");
        }
      }
      const markup = entry ? diagramImages.get(entry) : "";
      if (markup) {
        if (image.diagramEntry !== entry) image.innerHTML = markup;
      } else {
        image.textContent = entry ? "No saved preview." : "Diagram not found.";
      }
      image.diagramEntry = entry;
      caption.textContent = entry?.name || name || "Draw.io diagram";
      button.textContent = entry ? "Edit diagram" : "Create diagram";
    }
  }

  function openDiagram(kind, reference = null) {
    if (kind !== "draw" || !monacoEditor || blockioDialog.open) return;
    if (location.protocol === "file:") {
      setStatus("Start dockIO with npm start to use the diagram editor.");
      return;
    }
    const model = monacoEditor.getModel();
    const selection = monacoEditor.getSelection();
    const match = state.diagrams.get(DocMarkdown.diagramKey(reference?.name ?? ""));
    const entry = match?.kind === kind ? match : null;
    const name = entry?.name || reference?.name || "Draw diagram";
    clearTimeout(diagramEdit?.timer);
    diagramEdit = {
      kind, entry, model, reference, version: model.getVersionId(),
      start: reference?.start ?? model.getOffsetAt(selection.getStartPosition()),
      end: reference?.end ?? model.getOffsetAt(selection.getEndPosition()),
    };
    diagramNameInput.readOnly = false;
    diagramNameInput.value = name;
    document.getElementById("diagram-rename").hidden = !entry;
    document.getElementById("blockio-title").textContent = "Draw.io";
    diagramStatus.textContent = "Connecting to Draw.io…";

    const frame = diagramFrame.cloneNode(false);
    const edit = diagramEdit;
    frame.title = "Draw.io editor";
    frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-downloads allow-popups");
    frame.src = DRAW_ORIGIN + "/?embed=1&proto=json&spin=1&libraries=1&themes=1&noSaveBtn=1&noExitBtn=1";
    edit.timer = setTimeout(() => {
      if (diagramEdit === edit) diagramStatus.textContent = "Draw.io is unavailable. Check your connection and reopen it.";
    }, 25000);
    diagramFrame.replaceWith(frame);
    diagramFrame = frame;
    blockioDialog.showModal();
  }

  function resolvedDiagramName(edit) {
    const name = DocMarkdown.diagramName(diagramNameInput.value);
    if (!name) {
      diagramStatus.textContent = "Enter a diagram name on one line, without backticks or tildes.";
      diagramNameInput.focus();
      return null;
    }
    if (!edit.entry) return DocMarkdown.uniqueDiagramName(state.diagrams, name);
    const existing = state.diagrams.get(DocMarkdown.diagramKey(name));
    if (existing && existing !== edit.entry) {
      diagramStatus.textContent = "A diagram with this name already exists.";
      diagramNameInput.focus();
      return null;
    }
    return name;
  }

  function renameStoredDiagram(edit, name) {
    const entry = edit.entry;
    if (!entry || entry.name === name) return entry;
    const source = edit.model.getValue();
    const next = DocMarkdown.renameDiagramFences(source, edit.kind, entry.name, name);
    if (next !== source) {
      monacoEditor.pushUndoStop();
      monacoEditor.executeEdits("dockio-diagram-rename", [{
        range: edit.model.getFullModelRange(),
        text: next,
      }]);
      monacoEditor.pushUndoStop();
    }
    const diagrams = new Map(state.diagrams);
    diagrams.delete(DocMarkdown.diagramKey(entry.name));
    const renamed = { ...entry, name };
    diagrams.set(DocMarkdown.diagramKey(name), renamed);
    state.diagrams = diagrams;
    edit.entry = renamed;
    edit.version = edit.model.getVersionId();
    return renamed;
  }

  function saveDiagram(edit, payload, name) {
    const { model, version, start, end, kind, entry, reference } = edit;
    if (monacoEditor.getModel() !== model || model.getVersionId() !== version) {
      blockioDialog.close();
      setStatus("The Markdown changed while the diagram was open. Open the diagram again to edit it.");
      return;
    }
    renameStoredDiagram(edit, name);
    state.diagrams = new Map(state.diagrams);
    state.diagrams.set(DocMarkdown.diagramKey(name), { kind, name, ...payload });
    if (!entry) {
      const from = model.getPositionAt(start);
      const to = model.getPositionAt(end);
      const range = new monaco.Range(from.lineNumber, from.column, to.lineNumber, to.column);
      const fence = DocMarkdown.diagramFence(kind, name);
      const trailing = model.getValueInRange(range).match(/(?:\r\n|\n)+$/)?.[0] ?? "";
      const text = reference ? fence + trailing : "\n\n" + fence + "\n\n";
      monacoEditor.pushUndoStop();
      monacoEditor.executeEdits("dockio-diagram", [{ range, text }]);
      monacoEditor.pushUndoStop();
    }
    hydrateDiagrams(editorPreview);
    hydrateDiagrams(documentView);
    previewGeometryChanged();
    setDirty(documentChanged());
    blockioDialog.close();
    monacoEditor.focus();
    setStatus("Updated diagram: " + name);
  }

  function diagramMessage(event) {
    const edit = diagramEdit;
    if (!edit || !blockioDialog.open || event.source !== diagramFrame.contentWindow) return;
    if (event.origin !== DRAW_ORIGIN) return;
    let data = event.data;
    if (typeof data === "string") {
      try { data = JSON.parse(data); } catch { return; }
    }
    const send = message => diagramFrame.contentWindow.postMessage(JSON.stringify(message), DRAW_ORIGIN);
    if (data?.event === "init") {
      clearTimeout(edit.timer);
      diagramStatus.textContent = "";
      send({ action: "load", xml: edit.entry?.xml ?? emptyDraw, title: diagramNameInput.value,
        dark: document.documentElement.dataset.theme === "dark" });
    } else if (data?.event === "save" && typeof data.xml === "string") {
      const name = resolvedDiagramName(edit);
      if (!name || edit.pending) return;
      edit.pending = { name, xml: data.xml };
      diagramStatus.textContent = "Saving preview?";
      send({ action: "export", format: "svg", xml: data.xml, currentPage: true });
      edit.timer = setTimeout(() => {
        if (diagramEdit !== edit) return;
        edit.pending = null;
        diagramStatus.textContent = "Preview export timed out. Try saving again.";
      }, 25000);
    } else if (data?.event === "export" && edit.pending && data.format === "svg") {
      clearTimeout(edit.timer);
      const { name, xml } = edit.pending;
      edit.pending = null;
      if (typeof data.data === "string" && /^data:image\/svg\+xml(?:;charset=[\w-]+)?(?:;base64)?,/i.test(data.data)) {
        saveDiagram(edit, { xml, image: data.data }, name);
      } else {
        diagramStatus.textContent = "Draw.io could not export this preview. Try saving again.";
      }
    } else if (data?.event === "exit" && !edit.pending && !data.modified) {
      blockioDialog.close();
    }
  }

  function wrapOrInsert(options) {
    const { empty, transformSelection } = options;
    if (!monacoEditor) return;
    const model = monacoEditor.getModel();
    const selection = monacoEditor.getSelection();
    const selected = model.getValueInRange(selection);
    let replacement;

    if (!selected) replacement = empty;
    else if (typeof transformSelection === "function") {
      replacement = transformSelection(selected);
    } else {
      replacement = selected;
    }

    replaceEditorRange(replacement);
  }

  function insertAtCursor(text) {
    replaceEditorRange(text);
  }

  function applyHelper(kind) {
    switch (kind) {
      case "code":
        wrapOrInsert({
          empty:
            "\n```systemverilog\nmodule example;\n  // Add code here\nendmodule\n```\n",
          transformSelection: (selected) =>
            `\n\`\`\`systemverilog\n${selected.replace(/^\n+|\n+$/g, "")}\n\`\`\`\n`
        });
        break;
      case "tree":
        wrapOrInsert({
          empty:
            "\n```tree\nroot\n  dir1\n  dir2/\n    subdir1\n    subdir2\n```\n",
          transformSelection: (selected) =>
            `\n\`\`\`tree\n${selected.replace(/^\n+|\n+$/g, "")}\n\`\`\`\n`
        });
        break;
      case "signal":
        wrapOrInsert({
          empty: "[[signal_name]]",
          transformSelection: (selected) => {
            const cleaned = selected.trim().replace(/^\[\[|\]\]$/g, "");
            return `[[${cleaned || "signal_name"}]]`;
          }
        });
        break;
      case "diagram":
        insertAtCursor(diagramTemplate);
        break;
      case "wave":
        insertAtCursor(waveTemplate);
        break;
      default:
        break;
    }
  }

  function buildMarkdownTable(rows, cols) {
    const header = Array.from({ length: cols }, (_, i) => `Column ${i + 1}`);
    const separator = Array.from({ length: cols }, () => "---");
    const body = Array.from({ length: Math.max(0, rows - 1) }, (_, r) =>
      Array.from({ length: cols }, (_, c) => `R${r + 1}C${c + 1}`)
    );
    const line = (cells) => `| ${cells.join(" | ")} |`;
    return (
      "\n" +
      [line(header), line(separator), ...body.map(line)].join("\n") +
      "\n"
    );
  }

  function paintTableGrid(rows, cols) {
    state.tableRows = rows;
    state.tableCols = cols;
    tableSizeLabel.textContent = `${cols} × ${rows} (header + ${Math.max(0, rows - 1)} body)`;
    [...tableGrid.children].forEach((cell) => {
      const r = Number(cell.dataset.row);
      const c = Number(cell.dataset.col);
      const active = r <= rows && c <= cols;
      cell.classList.toggle("is-active", active);
      cell.classList.toggle("is-header", active && r === 1);
    });
  }

  function buildTablePicker() {
    tableGrid.innerHTML = "";
    for (let r = 1; r <= 10; r += 1) {
      for (let c = 1; c <= 10; c += 1) {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "table-cell";
        cell.dataset.row = String(r);
        cell.dataset.col = String(c);
        cell.setAttribute("aria-label", `${c} columns by ${r} rows`);
        cell.addEventListener("mouseenter", () => paintTableGrid(r, c));
        cell.addEventListener("focus", () => paintTableGrid(r, c));
        cell.addEventListener("click", () => {
          insertAtCursor(buildMarkdownTable(r, c));
          tablePicker.hidden = true;
          tableHelperButton.setAttribute("aria-expanded", "false");
          setStatus(`Inserted ${c}×${r} table`);
        });
        tableGrid.appendChild(cell);
      }
    }
    paintTableGrid(1, 1);
  }

  function patchMarkdownSignalHighlight(mod) {
    const src = mod && (mod.language ? mod : mod.default);
    if (!src || !src.language || !src.language.tokenizer) return;

    const language = Object.assign({}, src.language, {
      tokenizer: Object.assign({}, src.language.tokenizer, {
        root: [
          [/^([ ]{0,3})(#)([ \t]+.*)$/, ["white", "markup.title", "markup.title"]],
          [/^([ ]{0,3})(#{2,6})([ \t]+.*)$/, ["white", "markup.subtitle", "markup.subtitle"]],
          [/^[ \t]*(?:[-+*]|\d+[.)])(?=[ \t])/, "markup.marker"],
          ...(src.language.tokenizer.root || [])
        ],
        linecontent: [
          [/\[\[[A-Za-z0-9_][A-Za-z0-9_$.\[\]:-]*?\]\](?!\])/, "variable.signal"],
          ...(src.language.tokenizer.linecontent || [])
        ]
      })
    });
    monaco.languages.setMonarchTokensProvider("markdown", language);

    const conf = Object.assign({}, src.conf || {});
    conf.brackets = [["[[", "]]"]].concat(conf.brackets || []);
    monaco.languages.setLanguageConfiguration("markdown", conf);
  }

  function defineMonacoTheme() {
    const root = document.documentElement;
    const dark = root.dataset.theme !== "light";
    const palette = getComputedStyle(root);
    const color = (name, fallback) => palette.getPropertyValue(name).trim() || fallback;
    const id = "portable-" + (root.dataset.palette || "dark");
    monaco.editor.defineTheme(id, {
      base: dark ? "vs-dark" : "vs",
      inherit: true,
      rules: [
        { token: "variable.signal", foreground: color("--editor-signal", dark ? "#7dd3fc" : "#0369a1").slice(1), fontStyle: "bold" },
        { token: "markup.title", foreground: color("--title", "#a5d8ff").slice(1), fontStyle: "bold" },
        { token: "markup.subtitle", foreground: color("--subtitle", "#e6c58d").slice(1), fontStyle: "bold" },
        { token: "markup.marker", foreground: color("--marker", "#87d9b4").slice(1), fontStyle: "bold" }
      ],
      colors: {
        "editor.background": color("--code", "#0d1620"),
        "editor.foreground": color("--code-fg", "#e8f1f8"),
        "editorLineNumber.foreground": color("--muted", "#91a4b7"),
        "editorCursor.foreground": color("--accent-doc", "#4cc2ff"),
        "editor.selectionBackground": color("--editor-selection", "#1e3a55"),
        "editor.inactiveSelectionBackground": color("--editor-selection-inactive", "#163049"),
        "editor.lineHighlightBackground": color("--editor-line-highlight", "#122233"),
        "editorIndentGuide.background1": color("--line", "#33475a"),
        "editorGutter.background": color("--code", "#0d1620"),
        "focusBorder": color("--focus", "#4cc2ff")
      }
    });
    return id;
  }

  function applyMonacoTheme() {
    if (window.monaco && monacoEditor) monaco.editor.setTheme(defineMonacoTheme());
  }

  function createMonacoEditor() {
    monacoEditor = monaco.editor.create(sourceEditorHost, {
      value: state.markdown || "",
      language: "markdown",
      theme: defineMonacoTheme(),
      automaticLayout: true,
      minimap: { enabled: false },
      fontSize: 14,
      fontFamily: '"Cascadia Mono", Consolas, "Courier New", monospace',
      lineHeight: 22,
      wordWrap: "on",
      scrollBeyondLastLine: false,
      renderLineHighlight: "line",
      tabSize: 2,
      insertSpaces: true,
      padding: { top: 12, bottom: 12 },
      smoothScrolling: true,
      cursorBlinking: "blink",
      cursorSmoothCaretAnimation: "off",
      roundedSelection: false,
      hideCursorInOverviewRuler: true,
      renderWhitespace: "none",
      renderControlCharacters: false,
      renderFinalNewline: "off",
      bracketPairColorization: { enabled: true },
      fixedOverflowWidgets: true,
      find: {
        addExtraSpaceOnTop: false,
        autoFindInSelection: "multiline",
        seedSearchStringFromSelection: "always"
      }
    });

    monacoEditor.onDidChangeModelContent((event) => {
      editorValueChanged(event.changes);
    });

    monacoEditor.onDidScrollChange((event) => {
      if (event.scrollHeightChanged) state.scrollMap = null;
      if (!event.scrollTopChanged || state.applyingEditorValue) return;
      const expected = state.ignoredEditorTop;
      state.ignoredEditorTop = null;
      if (expected !== null && Math.abs(event.scrollTop - expected) < 1) return;
      queueScrollSync("editor");
    });
    monacoEditor.onDidLayoutChange(previewGeometryChanged);

    monacoEditor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      saveDocument();
    });

    monacoEditor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyB, () => {
      applyHelper("signal");
    });

    state.monacoReady = true;
  }

  function loadMonaco() {
    return new Promise((resolve, reject) => {
      if (window.monaco && state.monacoReady) {
        resolve(window.monaco);
        return;
      }
      if (typeof require === "undefined") {
        reject(new Error("Monaco loader failed to load"));
        return;
      }
      const vsPath = new URL("./vendor/monaco/vs", window.location.href).href.replace(/\/$/, "");
      require.config({ paths: { vs: vsPath } });
      require(["vs/editor/editor.main"], () => {
        require(
          ["vs/basic-languages/markdown/markdown"],
          (markdownLang) => {
            try {
              patchMarkdownSignalHighlight(markdownLang);
              createMonacoEditor();
              resolve(window.monaco);
            } catch (error) {
              reject(error);
            }
          },
          () => {
            try {
              createMonacoEditor();
              resolve(window.monaco);
            } catch (error) {
              reject(error);
            }
          }
        );
      }, reject);
    });
  }

  function applyTheme(theme) {
    const root = document.documentElement;
    const option = Array.from(themeSelect.options).find(item => item.value === (theme === "plum" ? "desert" : theme));
    const palette = option?.value ?? "dark";
    root.dataset.theme = option?.parentElement.label === "Light" ? "light" : "dark";
    root.dataset.palette = palette;
    themeSelect.value = palette;
    const themeColor = getComputedStyle(root).getPropertyValue("--paper").trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", themeColor);
    applyMonacoTheme();
    try {
      localStorage.setItem(THEME_KEY, palette);
    } catch (_) {
      /* ignore */
    }
  }

  function applySidebar(collapsed) {
    app.dataset.sidebar = collapsed ? "collapsed" : "open";
    sidebarToggle.setAttribute(
      "aria-label",
      collapsed ? "Expand sidebar" : "Collapse sidebar"
    );
    sidebarToggle.title = collapsed ? "Expand sidebar" : "Collapse sidebar";
    try {
      localStorage.setItem(SIDEBAR_KEY, collapsed ? "collapsed" : "open");
    } catch (_) {
      /* ignore */
    }
    window.setTimeout(layoutEditor, 220);
  }

  function closeFloatingUi(event) {
    const target = event.target;
    if (
      !tablePicker.hidden &&
      !tablePicker.contains(target) &&
      !tableHelperButton.contains(target)
    ) {
      tablePicker.hidden = true;
      tableHelperButton.setAttribute("aria-expanded", "false");
    }
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    const isSecure =
      location.protocol === "https:" ||
      location.hostname === "localhost" ||
      location.hostname === "127.0.0.1";
    if (!isSecure) return;
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./service-worker.js").catch(() => {});
    });
  }

  function bindEvents() {
    launchNew.addEventListener("click", () => {
      launchDialog.close();
      startNewDocument();
    });

    launchOpen.addEventListener("click", async () => {
      await openWithFilePicker();
      if (state.mode !== "launch") launchDialog.close();
    });

    newDocumentButton.addEventListener("click", () => {
      startNewDocument();
    });

    openDocumentButton.addEventListener("click", async () => {
      await openWithFilePicker();
    });

    saveDocumentButton.addEventListener("click", async () => {
      await saveDocument();
    });

    modeToggle.addEventListener("click", () => {
      toggleEditViewMode();
    });

    themeSelect.addEventListener("change", () => applyTheme(themeSelect.value));

    sidebarToggle.addEventListener("click", () => {
      applySidebar(app.dataset.sidebar !== "collapsed");
    });

    fileInput.addEventListener("change", async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      await readFromFileInput(file);
      if (launchDialog.open) launchDialog.close();
      fileInput.value = "";
    });

    document.querySelectorAll("[data-insert]").forEach((button) => {
      button.addEventListener("click", () => applyHelper(button.dataset.insert));
    });
    document.getElementById("drawio-insert").addEventListener("click", () => openDiagram("draw"));
    document.getElementById("diagram-rename").addEventListener("click", () => {
      const edit = diagramEdit;
      if (!edit?.entry || !blockioDialog.open) return;
      if (monacoEditor.getModel() !== edit.model || edit.model.getVersionId() !== edit.version) {
        blockioDialog.close();
        setStatus("The Markdown changed while the diagram was open. Open the diagram again to edit it.");
        return;
      }
      const name = resolvedDiagramName(edit);
      if (!name || name === edit.entry.name) {
        if (name) diagramStatus.textContent = "";
        return;
      }
      renameStoredDiagram(edit, name);
      hydrateDiagrams(editorPreview);
      hydrateDiagrams(documentView);
      previewGeometryChanged();
      setDirty(documentChanged());
      diagramStatus.textContent = "Renamed to " + name;
    });
    document.getElementById("picture-insert").addEventListener("click", () => insertAtCursor("\n\n```pic\nimage.png\n```\n\n"));
    figuresToggle.addEventListener("click", () => {
      if (!figurePicker.hidden) {
        closeFigurePicker();
        return;
      }
      tablePicker.hidden = true;
      tableHelperButton.setAttribute("aria-expanded", "false");
      paintFigurePicker();
      figurePicker.hidden = false;
      figuresToggle.setAttribute("aria-expanded", "true");
    });
    document.addEventListener("pointerdown", (event) => {
      if (!figurePicker.hidden && !figureManager.contains(event.target)) closeFigurePicker();
    });
    figureManager.addEventListener("focusout", (event) => {
      if (event.relatedTarget && !figureManager.contains(event.relatedTarget)) closeFigurePicker();
    });
    blockioDialog.addEventListener("close", () => {
      if (blockioDialog.open) return;
      clearTimeout(diagramEdit?.timer);
      diagramEdit = null;
      diagramFrame.removeAttribute("src");
    });
    window.addEventListener("message", diagramMessage);
    editorPreview.addEventListener("click", event => {
      const button = event.target.closest(".blockio-edit");
      if (!button) return;
      const figure = button.closest("[data-diagram-kind]");
      const anchor = state.previewAnchors.find(item => item.element === figure);
      if (!anchor) return;
      const reference = DocMarkdown.diagramAt(getEditorValue(), anchor.offset);
      if (reference && reference.kind === figure.dataset.diagramKind
        && reference.name === figure.dataset.diagramName) openDiagram(reference.kind, reference);
      else setStatus("Wait for the diagram preview to refresh before editing.");
    });

    tableHelperButton.addEventListener("click", () => {
      closeFigurePicker();
      const open = tablePicker.hidden;
      tablePicker.hidden = !open;
      tableHelperButton.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) paintTableGrid(state.tableRows, state.tableCols);
    });

    editorPreview.addEventListener(
      "scroll",
      () => {
        const expected = state.ignoredPreviewTop;
        state.ignoredPreviewTop = null;
        if (expected !== null && Math.abs(editorPreview.scrollTop - expected) < 1) return;
        queueScrollSync("preview");
      },
      { passive: true }
    );
    editorPreview.addEventListener("load", (event) => {
      if (!event.target.matches("img[data-wave-theme]")) previewGeometryChanged();
    }, true);
    editorPreview.addEventListener("toggle", previewGeometryChanged, true);

    editorFindButton.addEventListener("click", () => {
      if (!monacoEditor) return;
      layoutEditor();
      window.requestAnimationFrame(() => {
        monacoEditor.focus();
        monacoEditor.getAction("actions.find")?.run();
      });
    });

    editorReplaceButton.addEventListener("click", () => {
      if (!monacoEditor) return;
      layoutEditor();
      window.requestAnimationFrame(() => {
        monacoEditor.focus();
        monacoEditor.getAction("editor.action.startFindReplaceAction")?.run();
      });
    });

    toc.addEventListener("click", (event) => {
      const link = event.target.closest("a");
      if (!link) return;
      const id = decodeURIComponent(link.hash.slice(1));
      const root = state.mode === "edit" ? editorPreview : documentView;
      const expectedId = state.mode === "edit" ? `preview-${id}` : id;
      const target = [...root.querySelectorAll("h1, h2, h3")].find(
        (heading) => heading.id === expectedId
      );
      if (!target) return;
      event.preventDefault();
      if (state.mode === "edit") {
        const offset =
          target.getBoundingClientRect().top -
          editorPreview.getBoundingClientRect().top -
          12;
        editorPreview.scrollTop += offset;
        state.ignoredPreviewTop = null;
        queueScrollSync("preview");
      } else {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        try {
          history.replaceState(null, "", `#${id}`);
        } catch (_) {
          /* ignore */
        }
      }
    });

    document.addEventListener("click", closeFloatingUi);

    window.addEventListener("beforeunload", (event) => {
      if (!state.dirty) return;
      event.preventDefault();
      event.returnValue = "";
    });

    window.addEventListener("resize", layoutEditor);

    document.addEventListener("keydown", (event) => {
      if (blockioDialog.open) return;
      if (event.key === "Escape" && !figurePicker.hidden) {
        event.preventDefault();
        closeFigurePicker();
        figuresToggle.focus();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "e") {
        if (state.mode === "launch") return;
        event.preventDefault();
        toggleEditViewMode();
      }
      if (event.key === "Escape" && state.mode === "edit" && tablePicker.hidden) {
        state.markdown = getEditorValue();
        setDirty(documentChanged());
        setMode("view");
      }
      if (event.key === "Escape") {
        tablePicker.hidden = true;
        tableHelperButton.setAttribute("aria-expanded", "false");
      }
    });
  }

  function initThemeAndSidebar() {
    let theme = "dark";
    let sidebar = "open";
    try {
      theme = localStorage.getItem(THEME_KEY) || theme;
      sidebar = localStorage.getItem(SIDEBAR_KEY) || sidebar;
    } catch (_) {
      /* ignore */
    }
    applyTheme(theme);
    applySidebar(sidebar === "collapsed");
  }

  async function init() {
    buildTablePicker();
    bindEvents();
    initThemeAndSidebar();
    registerServiceWorker();
    setMode("launch");

    try {
      await loadMonaco();
    } catch (error) {
      console.error(error);
      setStatus("Monaco editor failed to load.");
    }

    if (typeof launchDialog.showModal === "function") {
      launchDialog.showModal();
    } else {
      launchDialog.setAttribute("open", "");
    }
  }

  init();
})();
