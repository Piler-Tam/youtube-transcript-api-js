import test from "node:test";
import assert from "node:assert/strict";

import { FetchedTranscript, FetchedTranscriptSnippet, VideoUnavailable } from "../src/index.js";
import { YouTubeTranscriptCli } from "../src/cli.js";

function createTranscript() {
  return new FetchedTranscript({
    snippets: [
      new FetchedTranscriptSnippet({ text: "Hey, this is just a test", start: 0.0, duration: 1.54 }),
      new FetchedTranscriptSnippet({
        text: "this is <i>not</i> the original transcript",
        start: 1.54,
        duration: 4.16,
      }),
      new FetchedTranscriptSnippet({
        text: "just something shorter, I made up for testing",
        start: 5.7,
        duration: 3.239,
      }),
    ],
    language: "English",
    languageCode: "en",
    isGenerated: true,
    videoId: "GJLlxj_dtq8",
  });
}

function createCli(args, overrides = {}) {
  const transcript = createTranscript();
  const translatedTranscript = createTranscript();
  const calls = {
    apiOptions: [],
    findGeneratedTranscript: [],
    findManuallyCreatedTranscript: [],
    findTranscript: [],
    list: [],
    translate: [],
  };

  const transcriptMock = {
    async fetch() {
      return transcript;
    },
    translate(languageCode) {
      calls.translate.push(languageCode);
      return {
        async fetch() {
          return translatedTranscript;
        },
      };
    },
  };

  const transcriptList = {
    findGeneratedTranscript(languages) {
      calls.findGeneratedTranscript.push(languages);
      return transcriptMock;
    },
    findManuallyCreatedTranscript(languages) {
      calls.findManuallyCreatedTranscript.push(languages);
      return transcriptMock;
    },
    findTranscript(languages) {
      calls.findTranscript.push(languages);
      return transcriptMock;
    },
    toString() {
      return "available transcripts";
    },
  };

  const cli = new YouTubeTranscriptCli(args, {
    apiFactory: (options) => {
      calls.apiOptions.push(options);
      return {
        list: async (videoId) => {
          calls.list.push(videoId);
          if (overrides.listError) {
            throw overrides.listError;
          }
          return overrides.transcriptList ?? transcriptList;
        },
      };
    },
    versionResolver: () => "2.0.0",
  });

  return { cli, calls };
}

test("parseArgs parses core options", () => {
  const parsedArgs = createCli(["v1", "v2", "--format", "json", "--languages", "de", "en"]).cli.parseArgs();

  assert.deepEqual(parsedArgs.videoIds, ["v1", "v2"]);
  assert.equal(parsedArgs.format, "json");
  assert.deepEqual(parsedArgs.languages, ["de", "en"]);
  assert.equal(parsedArgs.httpProxy, "");
  assert.equal(parsedArgs.httpsProxy, "");
});

test("parseArgs sanitizes escaped video IDs", () => {
  const parsedArgs = createCli(["\\-v1", "\\--v2", "\\--v3"]).cli.parseArgs();
  assert.deepEqual(parsedArgs.videoIds, ["-v1", "--v2", "--v3"]);
});

test("parseArgs enforces required video IDs", () => {
  assert.throws(() => createCli(["--format", "json"]).cli.parseArgs(), /At least one YouTube video ID is required/);
});

test("run fetches transcripts", async () => {
  const { cli, calls } = createCli(["v1", "v2", "--languages", "de", "en"]);
  await cli.run();

  assert.deepEqual(calls.list, ["v1", "v2"]);
  assert.deepEqual(calls.findTranscript, [["de", "en"], ["de", "en"]]);
});

test("run returns exception output for failures", async () => {
  const { cli } = createCli(["v1", "--languages", "de", "en"], {
    listError: new VideoUnavailable("video_id"),
  });
  const output = await cli.run();

  assert.equal(output, String(new VideoUnavailable("video_id")));
});

test("run supports exclusion flags", async () => {
  {
    const { cli, calls } = createCli(["v1", "v2", "--exclude-generated"]);
    await cli.run();
    assert.equal(calls.findManuallyCreatedTranscript.length, 2);
  }

  {
    const { cli, calls } = createCli(["v1", "v2", "--exclude-manually-created"]);
    await cli.run();
    assert.equal(calls.findGeneratedTranscript.length, 2);
  }

  {
    const { cli } = createCli(["v1", "v2", "--exclude-manually-created", "--exclude-generated"]);
    assert.equal(await cli.run(), "");
  }
});

test("run supports translation and transcript listing", async () => {
  {
    const { cli, calls } = createCli(["v1", "v2", "--translate", "cz"]);
    await cli.run();
    assert.deepEqual(calls.translate, ["cz", "cz"]);
  }

  {
    const { cli } = createCli(["--list-transcripts", "v1", "v2"]);
    const output = await cli.run();
    assert.equal(output, "available transcripts\n\navailable transcripts");
  }
});

test("run supports json output and version", async () => {
  {
    const { cli } = createCli(["v1", "v2", "--format", "json"]);
    const output = await cli.run();
    assert.doesNotThrow(() => JSON.parse(output));
  }

  {
    const { cli } = createCli(["--version"]);
    assert.equal(await cli.run(), "youtube-transcript-api, version 2.0.0");
  }
});

test("run creates proxy configs from arguments", async () => {
  {
    const { cli, calls } = createCli([
      "v1",
      "--webshare-proxy-username",
      "username",
      "--webshare-proxy-password",
      "password",
    ]);
    await cli.run();
    assert.equal(calls.apiOptions[0].proxyConfig.proxyUsername, "username");
    assert.equal(calls.apiOptions[0].proxyConfig.proxyPassword, "password");
  }

  {
    const { cli, calls } = createCli([
      "v1",
      "--http-proxy",
      "http://user:pass@domain:port",
      "--https-proxy",
      "https://user:pass@domain:port",
    ]);
    await cli.run();
    assert.equal(calls.apiOptions[0].proxyConfig.httpUrl, "http://user:pass@domain:port");
    assert.equal(calls.apiOptions[0].proxyConfig.httpsUrl, "https://user:pass@domain:port");
  }
});