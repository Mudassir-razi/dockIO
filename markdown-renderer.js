(() => {
  "use strict";

  const SV_TYPES =
    "byte|bit|logic|reg|wire|tri|trireg|integer|int|shortint|longint|time|realtime|real|shortreal|string|chandle|event|void|mailbox|semaphore|process";
  const SV_PORTS = "input|output|inout|ref";
  const SV_ENDPOINTS = "begin|end";
  const SV_MOD = "module|endmodule|task|endtask";
  const SV_STRUCTURE =
    "interface|endinterface|modport|package|endpackage|class|endclass|function|endfunction|program|endprogram|checker|endchecker|property|endproperty|sequence|endsequence|clocking|endclocking|covergroup|endgroup|generate|endgenerate|fork|join|join_any|join_none";
  const SV_CONTROL =
    "always_ff|always_comb|always_latch|always|if|else|case|casex|casez|endcase|default|for|foreach|while|do|unique|unique0|priority|return|wait|posedge|negedge|initial|final|assert|assume|cover|assign";
  const SV_KEYWORD =
    "typedef|struct|union|enum|extends|virtual|import|export|parameter|localparam|or|and|xor|xnor|not|nand|nor|constraint|with|inside|dist|solve|before|soft|rand|randc|new|this|super|static|automatic|const|extern|pure|protected|local|null|signed|unsigned";

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function classifyKeyword(word) {
    if (new RegExp(`^(?:${SV_TYPES})$`).test(word)) return "sv-type";
    if (new RegExp(`^(?:${SV_PORTS})$`).test(word)) return "sv-port";
    if (new RegExp(`^(?:${SV_STRUCTURE})$`).test(word)) return "sv-structure";
    if (new RegExp(`^(?:${SV_CONTROL})$`).test(word)) return "sv-control";
    if (new RegExp(`^(?:${SV_KEYWORD})$`).test(word)) return "sv-keyword";
    if (new RegExp(`^(?:${SV_ENDPOINTS})$`).test(word)) return "sv-endpoint";
    if (new RegExp(`^(?:${SV_MOD})$`).test(word)) return "sv-mod";
    return "sv-keyword";
  }

  function highlightSystemVerilog(code) {
    const allWords = [
      SV_TYPES,
      SV_PORTS,
      SV_STRUCTURE,
      SV_CONTROL,
      SV_KEYWORD,
      SV_ENDPOINTS,
      SV_MOD
    ].join("|");
    const tokenRegex = new RegExp(
      String.raw`(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\`\w+\b)|(\$\w+\b)|(\b(?:${allWords})\b)|(\b\d*\s*'[sS]?[bBhHdDoO][0-9a-fA-F_xXzZ]+|\b\d[\d_]*\b)|([{}()\[\];,:.#@=~+\-*/%<>!?|&^]+)`,
      "g"
    );

    let result = "";
    let lastIndex = 0;
    let match;

    while ((match = tokenRegex.exec(code)) !== null) {
      result += escapeHtml(code.slice(lastIndex, match.index));
      const [full, comment, string, directive, system, keyword, number, operator] = match;
      let cls = "";
      if (comment) cls = "sv-comment";
      else if (string) cls = "sv-string";
      else if (directive) cls = "sv-directive";
      else if (system) cls = "sv-function";
      else if (keyword) cls = classifyKeyword(keyword);
      else if (number) cls = "sv-number";
      else if (operator) cls = "sv-operator";
      result += cls
        ? `<span class="${cls}">${escapeHtml(full)}</span>`
        : escapeHtml(full);
      lastIndex = match.index + full.length;
    }

    result += escapeHtml(code.slice(lastIndex));
    return result;
  }

  function highlightWithRegex(code, tokenRegex, classify) {
    let result = "";
    let lastIndex = 0;
    let match;
    tokenRegex.lastIndex = 0;
    while ((match = tokenRegex.exec(code)) !== null) {
      result += escapeHtml(code.slice(lastIndex, match.index));
      const cls = classify(match);
      result += cls
        ? `<span class="${cls}">${escapeHtml(match[0])}</span>`
        : escapeHtml(match[0]);
      lastIndex = match.index + match[0].length;
    }
    result += escapeHtml(code.slice(lastIndex));
    return result;
  }

  function highlightPython(code) {
    const keywords =
      "False|None|True|and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield";
    const types =
      "bool|bytearray|bytes|complex|dict|float|frozenset|int|list|memoryview|object|set|str|tuple|type";
    const builtins =
      "abs|all|any|bin|callable|chr|classmethod|dir|enumerate|filter|format|getattr|globals|hasattr|hash|help|hex|id|input|isinstance|issubclass|iter|len|map|max|min|next|oct|open|ord|pow|print|property|range|repr|reversed|round|setattr|slice|sorted|staticmethod|sum|super|vars|zip";
    const tokenRegex = new RegExp(
      String.raw`([fFrRbBuU]{0,2}"""[\s\S]*?"""|[fFrRbBuU]{0,2}'''[\s\S]*?'''|#.*$|[fFrRbBuU]{0,2}"(?:\\.|[^"\\])*"|[fFrRbBuU]{0,2}'(?:\\.|[^'\\])*')|(\b(?:${keywords})\b)|(\b(?:${types})\b)|(\b(?:${builtins})\b)|(@[A-Za-z_]\w*)|(\bself\b|\bcls\b)|(\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|([{}()\[\]:,.=+\-*/%<>!|&^~]+)`,
      "gm"
    );
    return highlightWithRegex(code, tokenRegex, (match) => {
      if (match[1]) return match[1].trimStart().startsWith("#") ? "sv-comment" : "sv-string";
      if (match[2]) return "sv-keyword";
      if (match[3]) return "sv-type";
      if (match[4]) return "sv-function";
      if (match[5]) return "sv-function";
      if (match[6]) return "sv-variable";
      if (match[7]) return "sv-number";
      if (match[8]) return "sv-operator";
      return "";
    });
  }

  function highlightBash(code) {
    const keywords =
      "if|then|else|elif|fi|for|while|until|do|done|case|esac|function|in|select|time|return|break|continue|exit";
    const builtins =
      "echo|printf|cd|ls|pwd|export|unset|read|test|shift|trap|eval|exec|source|alias|unalias|true|false|wait|kill|jobs|local|declare|typeset|readonly|let|mapfile|readarray";
    const tokenRegex = new RegExp(
      String.raw`((?<!\$)#[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\$\{?[A-Za-z_][\w-]*\}?|\$\d+|\$[#@*?!\-])|(\b(?:${keywords})\b)|(\b(?:${builtins})\b)|(--?[A-Za-z][\w-]*)|(\b\d+\b)|([|;&<>()\[\]{}=!]+)`,
      "g"
    );
    return highlightWithRegex(code, tokenRegex, (match) => {
      if (match[1]) return "sv-comment";
      if (match[2]) return "sv-string";
      if (match[3]) return "sv-variable";
      if (match[4]) return "sv-control";
      if (match[5]) return "sv-function";
      if (match[6]) return "sv-variable";
      if (match[7]) return "sv-number";
      if (match[8]) return "sv-operator";
      return "";
    });
  }

  function highlightTcl(code) {
    const keywords =
      "proc|set|unset|if|else|elseif|for|foreach|while|switch|catch|return|break|continue|source|package|namespace|expr|global|upvar|variable|eval|uplevel|incr|append";
    const commands =
      "puts|gets|open|close|list|lindex|llength|lappend|lrange|lsort|dict|array|string|concat|join|split|regexp|regsub|format|scan|clock|file|glob|cd|pwd|exec|pid|after|update|bind|pack|grid|wm|frame|button|label|entry";
    const tokenRegex = new RegExp(
      String.raw`(#[^\n]*)|("(?:\\.|[^"\\])*")|(\$[A-Za-z_:][\w:]*)|(\b(?:${keywords})\b)|(\b(?:${commands})\b)|(\b\d+(?:\.\d+)?\b)|([{}()\[\];])`,
      "g"
    );
    return highlightWithRegex(code, tokenRegex, (match) => {
      if (match[1]) return "sv-comment";
      if (match[2]) return "sv-string";
      if (match[3]) return "sv-variable";
      if (match[4]) return "sv-keyword";
      if (match[5]) return "sv-function";
      if (match[6]) return "sv-number";
      if (match[7]) return "sv-operator";
      return "";
    });
  }

  function fenceKind(lang) {
    const normalized = String(lang || "").toLowerCase().trim().split(/\s+/)[0];
    if (
      normalized === "systemverilog" ||
      normalized === "sv" ||
      normalized === "verilog" ||
      normalized === "v"
    ) {
      return "sv";
    }
    if (normalized === "python" || normalized === "py") return "python";
    if (
      normalized === "bash" ||
      normalized === "sh" ||
      normalized === "shell" ||
      normalized === "zsh"
    ) {
      return "bash";
    }
    if (normalized === "tcl" || normalized === "tk" || normalized === "wish") return "tcl";
    if (
      normalized === "tree" ||
      normalized === "filetree" ||
      normalized === "files" ||
      normalized === "dir"
    ) {
      return "tree";
    }
    return null;
  }

  function highlightFence(lang, text) {
    const kind = fenceKind(lang);
    if (kind === "sv") return highlightSystemVerilog(text);
    if (kind === "python") return highlightPython(text);
    if (kind === "bash") return highlightBash(text);
    if (kind === "tcl") return highlightTcl(text);
    return null;
  }

  function detectTreeIndentUnit(spaceLengths) {
    if (!spaceLengths.length) return 2;
    if (spaceLengths.every((n) => n % 4 === 0)) return 4;
    if (spaceLengths.every((n) => n % 2 === 0)) return 2;
    return 1;
  }

  function leadingTreeDepth(ws, spaceUnit) {
    let depth = 0;
    let spaces = 0;
    for (let i = 0; i < ws.length; i += 1) {
      if (ws[i] === "\t") {
        depth += 1 + Math.floor(spaces / spaceUnit);
        spaces = 0;
      } else if (ws[i] === " ") {
        spaces += 1;
      }
    }
    depth += Math.floor(spaces / spaceUnit);
    return depth;
  }

  function parseTreeItems(text) {
    const raw = String(text || "").replace(/\r\n/g, "\n").split("\n");
    const rows = [];
    raw.forEach((line) => {
      if (!line.trim()) return;
      const match = line.match(/^([ \t]*)(.*)$/);
      if (!match) return;
      const name = match[2].replace(/\s+$/, "");
      if (!name) return;
      rows.push({ ws: match[1], name: name });
    });
    const spaceLengths = rows
      .map((row) => (row.ws.indexOf("\t") >= 0 ? 0 : row.ws.length))
      .filter((n) => n > 0);
    const spaceUnit = detectTreeIndentUnit(spaceLengths);
    const items = rows.map((row) => ({
      depth: leadingTreeDepth(row.ws, spaceUnit),
      name: row.name
    }));
    if (!items.length) return items;
    const minDepth = Math.min.apply(
      null,
      items.map((item) => item.depth)
    );
    items.forEach((item) => {
      item.depth -= minDepth;
    });
    return items;
  }

  function isLastAtDepth(items, index, depth) {
    for (let j = index + 1; j < items.length; j += 1) {
      if (items[j].depth < depth) return true;
      if (items[j].depth === depth) return false;
    }
    return true;
  }

  function renderUnicodeTree(text) {
    const source = String(text || "");
    if (/[│├└─┌┐┘]/.test(source)) {
      return escapeHtml(source.replace(/\r\n/g, "\n").replace(/\s+$/, ""));
    }
    const items = parseTreeItems(source);
    if (!items.length) return "";
    return items
      .map((item, index) => {
        let prefix = "";
        for (let level = 0; level < item.depth; level += 1) {
          const last = isLastAtDepth(items, index, level + 1);
          if (level === item.depth - 1) prefix += last ? "└── " : "├── ";
          else prefix += last ? "     " : "│    ";
        }
        const isDir =
          /\/$/.test(item.name) ||
          (index + 1 < items.length && items[index + 1].depth > item.depth);
        const nameClass = isDir ? "tree-dir" : "tree-file";
        return (
          `<span class="tree-line">` +
          (prefix
            ? `<span class="tree-guide">${escapeHtml(prefix)}</span>`
            : "") +
          `<span class="${nameClass}">${escapeHtml(item.name)}</span>` +
          `</span>`
        );
      })
      .join("\n");
  }

  function isTreeFence(lang) {
    const normalized = String(lang || "").toLowerCase().trim().split(/\s+/)[0];
    return (
      normalized === "tree" ||
      normalized === "filetree" ||
      normalized === "files" ||
      normalized === "dir"
    );
  }

  const waveCache = new Map();

  function renderWaveFence(text) {
    if (waveCache.has(text)) return waveCache.get(text);
    let html;
    try {
      if (typeof WaveReact === "undefined") throw new Error("WaveReact failed to load");
      const images = ["light", "dark"].map((theme) => {
        const svg = WaveReact.render(text, { darkMode: theme === "dark" });
        const [, width, height] = /\bwidth="(\d+)" height="(\d+)"/.exec(svg);
        const src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
        return '<img data-wave-theme="' + theme + '" width="' + width + '" height="' + height
          + '" src="' + escapeHtml(src) + '" alt="Timing waveform">';
      });
      html = '<div class="diagram wave-diagram">' + images.join("") + '</div>\n';
    } catch (error) {
      html = '<div class="diagram-error">Waveform: ' + escapeHtml(error.message) + '</div>\n';
    }
    if (waveCache.size === 24) waveCache.delete(waveCache.keys().next().value);
    waveCache.set(text, html);
    return html;
  }

  const footerPattern = /(?:\r?\n){2}<!-- dockio-diagrams:v1\r?\n([^\r\n]*)\r?\n-->[ \t]*(?:\r?\n)?$/;

  function diagramKey(name) {
    return name.trim().normalize("NFKC").toLowerCase();
  }

  function diagramName(value) {
    const name = value.trim().normalize("NFKC").replace(/[ \t]+/g, " ");
    return name.length <= 100 && !/[\x00-\x1f\x7f\x60~]/.test(name) ? name : null;
  }

  function uniqueDiagramName(diagrams, name) {
    let candidate = name;
    for (let count = 2; diagrams.has(diagramKey(candidate)); count++) {
      const suffix = " (" + count + ")";
      candidate = name.slice(0, 100 - suffix.length) + suffix;
    }
    return candidate;
  }

  function markdownLength(source, length) {
    let end = 0;
    for (let i = 0; i < length && end < source.length; i++, end++) {
      if (source[end] === "\r" && source[end + 1] === "\n") end++;
    }
    return end;
  }

  function readDocument(source) {
    let markdown = source;
    const diagrams = new Map();
    const footer = footerPattern.exec(source);
    if (footer) {
      try {
        const entries = JSON.parse(footer[1]);
        if (!Array.isArray(entries) || entries.some(entry => !entry || typeof entry !== "object"
          || (entry.kind !== "block" && entry.kind !== "draw")
          || typeof entry.name !== "string" || !diagramName(entry.name))) {
          throw new Error("Invalid diagram data");
        }
        for (const entry of entries) {
          if (entry.kind !== "draw") continue;
          const name = uniqueDiagramName(diagrams, diagramName(entry.name));
          diagrams.set(diagramKey(name), { ...entry, name });
        }
        markdown = source.slice(0, footer.index);
      } catch {
        return { markdown, diagrams };
      }
    }
    return { markdown, diagrams };
  }

  function renameDiagramFences(source, kind, oldName, newName) {
    const oldKey = diagramKey(oldName);
    const newline = source.includes("\r\n") ? "\r\n" : "\n";
    const lines = source.split(/\r?\n/);
    const openRe = /^((?:[ \t]*>[ \t]*)*)(?:(?:[-+*]|\d+[.)])[ \t]+)?(`{3,}|~{3,})[ \t]*(\S*)[ \t]*$/;
    for (let i = 0; i < lines.length; i++) {
      const open = openRe.exec(lines[i]);
      if (!open || open[3].toLowerCase() !== kind) continue;
      const marker = open[2][0];
      const endRe = new RegExp("^((?:[ \\t]*>[ \\t]*)*)(?:" + marker + "{" + open[2].length + ",})[ \\t]*$");
      let close = -1;
      for (let j = i + 1; j < lines.length; j++) {
        if (endRe.test(lines[j])) {
          close = j;
          break;
        }
      }
      if (close < 0) continue;
      const body = lines.slice(i + 1, close);
      const text = body.map(line => line.replace(/^(?:[ \t]*>[ \t]*)*/, "").trim()).filter(Boolean).join("\n");
      const current = diagramName(text);
      if (!current || diagramKey(current) !== oldKey) {
        i = close;
        continue;
      }
      const content = body.find(line => line.replace(/^(?:[ \t]*>[ \t]*)*/, "").trim() !== "");
      const prefix = content ? content.match(/^(?:[ \t]*>[ \t]*)*/)[0] : "";
      lines.splice(i + 1, body.length, prefix + newName);
      i += 2;
    }
    return lines.join(newline);
  }

  function writeDocument(markdown, diagrams) {
    if (!diagrams.size) return markdown;
    const payload = JSON.stringify([...diagrams.values()]).replace(/--/g, "\\u002d\\u002d");
    return markdown + "\n\n<!-- dockio-diagrams:v1\n" + payload + "\n-->\n";
  }

  function diagramFence(kind, name) {
    return "\x60\x60\x60" + kind + "\n" + name + "\n\x60\x60\x60";
  }

  function diagramFigure(kind, name) {
    return '<figure class="diagram blockio-diagram" data-diagram-kind="' + kind
      + '" data-diagram-name="' + escapeHtml(name) + '"><div class="diagram-image"></div>'
      + '<figcaption></figcaption><button type="button" class="helper-button blockio-edit">Edit diagram</button></figure>\n';
  }

  function diagramImage(entry) {
    if (entry?.kind === "draw" && /^data:image\/svg\+xml(?:;charset=[\w-]+)?(?:;base64)?,/i.test(entry.image ?? "")) {
      return '<img src="' + escapeHtml(entry.image) + '" alt="' + escapeHtml(entry.name) + '">';
    }
    const svg = entry?.svg;
    if (typeof svg !== "string" || !svg.trimStart().startsWith("<svg")) return "";
    return ["light", "dark"].map(theme => {
      const colors = theme === "dark" ? ["#0b1118", "#dbe7f3", "#91a4b7"] : ["#fff", "#17202a", "#5b6b7c"];
      const markup = svg.replace(/var\(--(paper|ink|muted),#[\da-f]+\)/gi,
        (_, token) => "var(--" + token + "," + colors[["paper", "ink", "muted"].indexOf(token)] + ")");
      const src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(markup);
      return '<img data-blockio-theme="' + theme + '" src="' + escapeHtml(src) + '" alt="' + escapeHtml(entry.name) + '">';
    }).join("");
  }

  function diagramAt(source, offset) {
    const tail = source.slice(offset);
    if (!/^ {0,3}(?:\x60{3,}|~{3,})[ \t]*draw[ \t]*\r?\n/i.test(tail)) return null;
    const token = marked.lexer(tail)[0];
    const kind = token?.lang?.trim().toLowerCase();
    const name = diagramName(token?.text ?? "");
    if (token?.type !== "code" || kind !== "draw" || name === null) return null;
    return { kind, name, start: offset, end: offset + markdownLength(tail, token.raw.length) };
  }

  function diagramReferences(source) {
    const references = { block: new Set(), draw: new Set() };
    marked.walkTokens(marked.lexer(source), token => {
      if (token.type !== "code") return;
      const kind = token.lang?.trim().toLowerCase();
      if (kind !== "draw") return;
      const name = diagramName(token.text);
      if (name) references[kind].add(diagramKey(name));
    });
    return references;
  }

  function picturePath(text) {
    const path = text.trim().replace(/\\/g, "/");
    if (!path || /[\x00-\x1f\x7f]/.test(path) || /^(?:\/|[a-z][\w+.-]*:)/i.test(path)) return null;
    const parts = path.split("/").filter(part => part && part !== ".");
    return parts.length && !parts.includes("..") && !path.endsWith("/") ? parts.join("/") : null;
  }

  function configureMarked() {
    if (typeof marked === "undefined") {
      throw new Error("marked.js failed to load");
    }

    const renderer = new marked.Renderer();
    const originalCode = renderer.code.bind(renderer);

    renderer.code = function codeRenderer(code, infostring, escaped) {
      let text = code;
      let lang = infostring || "";
      if (code && typeof code === "object") {
        text = code.text ?? "";
        lang = code.lang ?? "";
        escaped = code.escaped;
      }

      if (String(lang).trim().split(/\s+/, 1)[0].toLowerCase() === "wave") {
        return renderWaveFence(text);
      }
      const kind = String(lang).trim().toLowerCase();
      if (kind === "pic") {
        const path = picturePath(text);
        return path
          ? '<figure class="picture" data-picture-path="' + escapeHtml(path) + '"></figure>\n'
          : '<div class="diagram-error">Enter one image path relative to the Markdown folder.</div>\n';
      }
      if (kind === "blockio-diagram" || (kind === "block" && diagramName(text) !== null)) {
        return '<div class="diagram-error">Block diagrams were removed. Recreate this figure with Draw.</div>\n';
      }
      if (kind === "draw") {
        const name = diagramName(text);
        if (name !== null) return diagramFigure(kind, name);
      }
      if (isTreeFence(lang) || fenceKind(lang) === "tree") {
        const tree = renderUnicodeTree(text);
        return `<pre class="file-tree"><code class="language-tree">${tree}</code></pre>\n`;
      }
      const highlighted = highlightFence(lang, text);
      if (highlighted != null) {
        const langClass = escapeHtml(String(lang).split(/\s+/)[0] || "text");
        return `<pre><code class="language-${langClass}">${highlighted}</code></pre>\n`;
      }
      try {
        return originalCode(code, infostring, escaped);
      } catch (_) {
        const safe = escapeHtml(text);
        const langClass = lang ? ` class="language-${escapeHtml(String(lang).split(/\s+/)[0])}"` : "";
        return `<pre><code${langClass}>${safe}</code></pre>\n`;
      }
    };

    marked.setOptions({
      gfm: true,
      breaks: true,
      renderer
    });
    marked.use({
      extensions: [{
        name: "spacedStrong",
        level: "inline",
        tokenizer(source) {
          if (!/^\*\*(?!\*)/.test(source)) return;
          // Find the closing pair after skipping escaped characters and code spans.
          for (const match of source.slice(2).matchAll(/\\[\s\S]|(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)|\*{2,}/g)) {
            if (match[0][0] !== "*") continue;
            const end = match.index + match[0].length + 2;
            const text = source.slice(2, end - 2);
            if (/^\s|\s$/.test(text)) {
              return { type: "strong", raw: source.slice(0, end), tokens: this.lexer.inlineTokens(text) };
            }
            return;
          }
        }
      }, {
        name: "signalName",
        level: "inline",
        start(source) {
          return source.indexOf("[[");
        },
        tokenizer(source) {
          const match = /^\[\[([A-Za-z0-9_][A-Za-z0-9_$.\[\]:-]*?)\]\](?!\])/.exec(source);
          if (match) return { type: "signalName", raw: match[0], name: match[1] };
        },
        renderer(token) {
          return `<span class="signal-name">${escapeHtml(token.name)}</span>`;
        }
      }]
    });
  }

  function render(source, preview = false) {
    if (!preview) return marked.parse(source);

    // Marked normalizes line endings. Keep anchors in the original editor's offsets.
    const lineStarts = [0];
    for (const match of source.matchAll(/\r\n|\r|\n/g)) {
      lineStarts.push(match.index + match[0].length);
    }

    let line = 0;
    const tokens = [];
    for (const token of marked.lexer(source)) {
      if (token.type !== "space" && token.type !== "def" && line < lineStarts.length) {
        const marker = '<span hidden data-docio-source="' + lineStarts[line] + '"></span>';
        tokens.push({ type: "html", raw: marker, text: marker, block: true });
      }
      tokens.push(token);
      line += (token.raw.match(/\n/g) || []).length;
    }
    return marked.parser(tokens);
  }

  configureMarked();
  globalThis.DocMarkdown = { render, diagramAt, diagramReferences, diagramFence, diagramImage, diagramKey, diagramName, renameDiagramFences, uniqueDiagramName, picturePath, readDocument, writeDocument };
})();
