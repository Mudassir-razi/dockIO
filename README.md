# dockIO
Markdown viewer and editor for RTL documentation. The reader and live preview support SystemVerilog highlighting, GFM tables, inline signals such as [[ready]], and blockIO diagrams in block, asm, and circuit fences.

## Run locally

Run `npm start` from this directory and open `http://127.0.0.1:8000/`. To use another port, run `npm start -- 8001`.

Run `npm test` for the integration tests. The tests use a sibling `waveReact` checkout with its npm dependencies installed.

## Timing waveforms

Use the **Wave** toolbar button or paste the signal list from WaveReact’s signal editor into a wave fence. It accepts unquoted keys, comments, and trailing commas.

~~~~markdown
~~~wave
[
  { name: "clk", wave: "p(.,9)" },
  { name: "count", wave: "(=,10)", data: "ud(1,10)" },
]
~~~
~~~~

Use u for up-counting or d for down-counting. The second letter selects decimal (d), binary (b), octal (o), or hexadecimal (x or h). The arguments are start, count, and optional step. For example, ux(14,3) produces E, F, 10, and do(8,3) produces 10, 7, 6. Comma-separated labels and arrays of labels can mix literal values and counters.

Waveforms appear in the reader and live preview and are available offline with the app shell. Errors are shown at the corresponding fence. The fence takes signal-list data. WaveReact project tabs and annotations are edited in the WaveReact app.

### Rebuild the waveform renderer

Run this from the sibling WaveReact checkout with its dependencies installed.

    npm run build:docio -- ../Portable_Documentation/vendor
