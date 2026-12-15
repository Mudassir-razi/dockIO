---
name: write-dockio-docs
description: Write a single dockIO Markdown document containing RTL prose, signal tables, SystemVerilog examples, and WaveReact timing diagrams.
---

# Write RTL documentation for dockIO

Give this file and the RTL, interface specification, or design notes to any LLM. Ask it for a single Markdown document that can be opened in dockIO. The LLM can author the document from the syntax and examples below. dockIO renders the embedded diagrams from the Markdown source.

- Write ordinary Markdown with a title, descriptive section headings, and GFM tables. Use `[[signal_name]]` for a signal in prose or a table, and `[[data[7:0]]]` for a bus slice. Use a fenced `systemverilog` or `verilog` block for RTL.
- Use `wave` fences for timing and inline SVG for architecture diagrams when a figure helps explain the design. Keep prose, port names, bus widths, timing, and state transitions consistent with the supplied sources. Mark assumptions and timing that the sources leave unspecified.
- For an existing local image supplied with the document, put its filename or a path relative to the Markdown file's folder on a single line in a `pic` fence. For example, use `images/timing.png`.
- Return the Markdown document directly. When the chat interface needs a copyable code block, wrap the entire answer in four backticks and use three for its inner fences.

## WaveReact timing syntax

A `wave` fence contains a JSON5 signal list. Quote names and wave strings. Nested arrays such as `["Interface", { name: "valid", wave: "01." }]` make groups. An empty object adds a spacer row.

| Syntax | Meaning |
|---|---|
| `1`, `0`, `z` | High, low, and high impedance |
| `p`, `n` | High-first and low-first clock cycles, respectively |
| `h`, `l` | High and low edge forms |
| `P`, `N`, `H`, `L` | The corresponding lowercase shape with a small arrow on its edge |
| `.` | Continues the previous state. After `p` or `n` it repeats the clock cycle. A dot draws without an arrow. |
| `(pattern,count)` | Repeats a pattern. `(P,4)` marks each clock cycle. `P(.,3)` marks just the first one. |
| `=`, `a b c o y g r v m`, `x` | Bus cells and an unknown value (`x`). Use `.` to extend a cell. |
| `data: ["IDLE","RUN"]` | Labels bus cells in order. A comma-separated string also works. |
| `data: "ud(1,4)"` | Decimal labels 1, 2, 3, 4. Use `u` or `d` for direction and `d`, `b`, `o`, or `x` for base. A third argument is the step. `ux(14,3)` gives E, F, 10. |
| `name: "a,b"` | A same-row pair labeled `a` and `b`. The second trace is inverted, dashed, and muted. `"a,"` labels just the source and `",b"` labels just the complement. Ordinary names can contain spaces. |
| `phase: 5` | Shift right by half of the row's cycle. Use 0 through 10, including fractions, in tenths of a cycle. `10` is one cycle. `scale` multiplies the cycle width. |

Start each waveform with an explicit state. Count expanded characters to align unscaled rows. Keep polarity, clock edges, and data valid windows consistent with the prose. To add straight timing annotations, follow the signal list with a comma and an annotation list. `start` and `end` are positions in ruler cycles. `head` and `foot` are pixel heights from the top of the waveform canvas. An underscore in the text starts a subscript.

## Example document

~~~~markdown
# Sample gate

On each rising edge of [[clk]], the register samples [[enable]] when [[reset_n]] is high. The control state machine raises [[enable]] when it enters RUN. It receives [[request]] from the qualifier, which gates [[request_raw]] with [[ready]]. The timing below illustrates three cycles after reset is released.

| Signal | Direction | Description |
|---|---|---|
| [[clk]] | Input | Sample clock |
| [[reset_n]] | Input | Active-low reset |
| [[enable]] | Input | Value to sample |
| [[sampled]] | Output | Registered value |

```systemverilog
always_ff @(posedge clk or negedge reset_n) begin
  if (!reset_n) sampled <= 1'b0;
  else          sampled <= enable;
end
```

```wave
[
  { name: "clk", wave: "(P,3)" },
  { name: "enable", wave: "011" },
  { name: "sampled", wave: "01.", phase: 5 },
]
```

The `sampled` trace is shifted so the update is visible after the second rising edge. The shift illustrates event ordering and does not specify a physical propagation delay.

~~~~
