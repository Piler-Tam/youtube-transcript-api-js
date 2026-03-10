import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const assetsDirectory = path.resolve(__dirname, "..", "assets");

export function loadAsset(filename) {
  return fs.readFileSync(path.join(assetsDirectory, filename), "utf8");
}