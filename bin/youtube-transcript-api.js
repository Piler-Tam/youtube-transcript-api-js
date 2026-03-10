#!/usr/bin/env node

import process from "node:process";

import packageJson from "../package.json" with { type: "json" };
import { YouTubeTranscriptCli } from "../src/cli.js";

const cli = new YouTubeTranscriptCli(process.argv.slice(2), {
  versionResolver: () => packageJson.version,
});

try {
  const output = await cli.run();
  process.stdout.write(`${output}\n`);
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}