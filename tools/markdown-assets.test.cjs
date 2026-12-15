const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

const context = vm.createContext({});
for (const file of ["vendor/marked.umd.js", "markdown-renderer.js"]) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), context);
}
const { diagramReferences, picturePath, render } = context.DocMarkdown;

test("figure references include nested fences and normalize names by figure type", () => {
  const source = [
    "~~~block", "Memory Port", "~~~", "",
    "> ~~~BLOCK", ">   memory   port", "> ~~~", "",
    "- ~~~draw", "  ＭＥＭＯＲＹ　ＰＯＲＴ", "  ~~~", "",
    "> ~~~draw", "> Clock Map", "> ~~~",
  ].join("\r\n");
  const references = diagramReferences(source);
  assert.deepEqual([...references.block], ["memory port"]);
  assert.deepEqual([...references.draw], ["memory port", "clock map"]);
});

test("figure references ignore Markdown examples, comments, and invalid names", () => {
  const fence = String.fromCharCode(96).repeat(3);
  const source = [
    fence + "markdown", "~~~block", "Example block", "~~~", fence, "",
    "<!--", "~~~draw", "Hidden drawing", "~~~", "-->", "",
    "~~~draw", "Multiline", "Name", "~~~", "",
    "~~~block extra", "Unsupported info string", "~~~",
  ].join("\n");
  const references = diagramReferences(source);
  assert.equal(references.block.size, 0);
  assert.equal(references.draw.size, 0);
});

test("picture fences preserve spaces and normalize local folder separators", () => {
  assert.equal(picturePath("Diagram 1.png"), "Diagram 1.png");
  assert.equal(picturePath(".\\images\\Timing Diagram.png"), "images/Timing Diagram.png");
  const source = '~~~pic\nimages/trace "&".png\n~~~';
  for (const preview of [false, true]) {
    assert.match(render(source, preview), /<figure class="picture" data-picture-path="images\/trace &quot;&amp;&quot;\.png"><\/figure>/);
  }
});

test("picture fences require a single path inside the Markdown folder", () => {
  for (const path of ["", "images/", "../trace.png", "images\\..\\trace.png", "/trace.png",
    "C:\\trace.png", "https://example.com/trace.png", "a.png\nb.png"]) {
    assert.equal(picturePath(path), null, path);
  }
  assert.match(render("~~~pic\n../trace.png\n~~~", true), /Enter one image path relative to the Markdown folder/);
});
