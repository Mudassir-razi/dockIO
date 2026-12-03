const { copyFile, mkdir } = require("node:fs/promises");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const blockio = path.resolve(__dirname, "../../blockIO");
const destination = path.resolve(__dirname, "../vendor/blockio");
const build = process.platform === "win32"
  ? spawnSync("cmd.exe", ["/d", "/c", "npm.cmd run build"], { cwd: blockio, stdio: "inherit" })
  : spawnSync("npm", ["run", "build"], { cwd: blockio, stdio: "inherit" });
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);

(async () => {
  await mkdir(path.join(destination, "assets"), { recursive: true });
  for (const file of ["index.html", "favicon.svg", "assets/index.js", "assets/index.css"]) {
    await copyFile(path.join(blockio, "dist", file), path.join(destination, file));
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
