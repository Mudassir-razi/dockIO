# dockIO
Markdown viewer and editor for RTL documentation. The reader and live preview support SystemVerilog highlighting, file trees, GFM tables, inline signals such as [[ready]], SVG, and timing waveforms.

## Run locally

Open **`dockIO.html`** in your browser for an offline copy with no server. For Draw.io diagram editing, run `npm start` from this directory and open `http://127.0.0.1:8000/` (or `dockIO.html` on that origin). To use another port, run `npm start -- 8001`.

## GitHub Pages

Pushes to `main` run [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml), which updates the **`gh-pages`** branch with a static copy of this folder.

**One-time setup:** open **Settings → Pages**, set **Build and deployment → Source** to **Deploy from a branch**, branch **`gh-pages`**, folder **`/ (root)`**, then save.

Live site (project Pages):

**https://mudassir-razi.github.io/dockIO/**

No Node.js is required on the server; visitors only need a browser.

Run `npm test` for the integration tests. The tests use a sibling `waveReact` checkout with its npm dependencies installed.

## Diagrams

In edit mode, choose **Draw** for a Draw.io diagram. Name the diagram, then choose **Save and Exit** in the editor. The source contains only a named reference. Use **Edit diagram** in the preview to reopen it. The name field stays editable: choose **Rename** to update that diagram and every fence that uses the same name, or change the name and save from Draw.io. Names match without regard to case. A new diagram whose name is already used receives a numeric suffix. Renaming onto a name that already exists is refused.

~~~markdown
```draw
Data path
```
~~~

Save the Markdown to keep the editable diagram and its preview in an HTML comment at the end of the same file. Other Markdown viewers can display the prose and the fenced diagram name while hiding the stored data. DockIO displays saved previews offline. Opening the Draw.io editor requires a connection to `embed.diagrams.net`, which receives the editable XML for the drawing you open.

In edit mode, open **Figures** in the Markdown toolbar to see all saved Draw.io diagrams, including unused ones. Choose **Edit** to reopen a figure. Remove all of a figure's Markdown references to make **Delete** available. Save the document to persist the deletion.

## Local images

In edit mode, choose **Picture** in the Markdown toolbar or enter a `pic` fence with one filename or path.

~~~markdown
```pic
images/timing snapshot.png
```
~~~

A filename such as `timing.png` looks in the Markdown file's folder. Use a relative path such as `images/timing.png` for a subfolder. Choose **Choose Markdown folder** in the preview and select the folder containing the Markdown file when the browser asks for access. Keep the image files alongside the document when sharing it.

The first edit after a pause starts a preview render immediately. During continuous editing, the preview samples the latest text every 250 ms and renders it in a background worker. The editor and preview follow the same Markdown section when either pane scrolls. Titles and waveform diagrams follow the selected theme.

A source line break starts a new rendered line. A blank line starts a new paragraph. The source editor’s automatic wrapping leaves the rendered text unchanged. Use the theme picker in the left toolbar to change the document, code editor, and signal highlights.

Give the [portable writing skill](skills/write-dockio-docs/SKILL.md) to any LLM to author a dockIO Markdown document with text, RTL, and timing waveforms.

## Timing waveforms

Use the **Wave** toolbar button or paste the complete fence from WaveReact’s **Copy waveform code for dockIO** button. A wave fence accepts a signal list followed by an optional annotation list. It accepts unquoted keys, comments, and trailing commas.

~~~~markdown
~~~wave
[
  { name: "clk", wave: "p(.,9)" },
  { name: "count", wave: "(=,10)", data: "ud(1,10)" },
]
~~~
~~~~

Use u for up-counting or d for down-counting. The second letter selects decimal (d), binary (b), octal (o), or hexadecimal (x or h). The arguments are start, count, and optional step. For example, ux(14,3) produces E, F, 10, and do(8,3) produces 10, 7, 6. Comma-separated labels and arrays of labels can mix literal values and counters.

### Edge arrows, differential pairs, and phase

~~~~markdown
~~~wave
[
  { name: "clk_p,clk_n", wave: "(P,4)", phase: 5 },
  { name: "data_p,", wave: "0.H." },
  { name: ",valid_n", wave: "1.L." },
]
~~~
~~~~

Use `P`, `N`, `H`, or `L` to add a small edge arrow. Lowercase letters, dots, and `0`/`1` leave edges unmarked. A comma in `name` adds an inverted, dashed trace on the same row. Either side of the comma may be blank to hide that label. `phase` shifts both traces right by tenths of the row's cycle. Use `0` for no shift, `5` for half a cycle, and `10` for one cycle.

### Straight timing annotations

Write the signal list first. To add annotations, follow it with a comma and a second list. The **Wave** button inserts an example.

~~~~markdown
~~~wave
[
  { name: "clk", wave: "p(.,9)" },
  { name: "valid", wave: "0.1..0...." },
],
[
  { text: "t_VALID", start: 2, end: 5, head: 20, foot: 66 },
]
~~~
~~~~

`start` and `end` are cycle positions and accept fractions. `head` is the height of the horizontal line in pixels from the top of the waveform canvas. `foot` is where its two vertical lines end. An underscore in `text` starts a subscript. Edit these values in the Markdown source to reposition the static annotation. Annotation labels are drawn on a solid rectangle so they stay readable over the traces. Copied annotation numbers, including curved control points, keep one digit after the decimal.

The same list accepts curved annotations and break marks copied from WaveReact. The padding around the diagram leaves all annotation coordinates relative to the waveform canvas.

Waveforms and annotations appear in the reader and live preview and are available offline with the app shell. Syntax errors appear at the corresponding fence.

### Rebuild the waveform renderer

Run this from the sibling WaveReact checkout with its dependencies installed.

    npm run build:docio -- ../Portable_Documentation/vendor
