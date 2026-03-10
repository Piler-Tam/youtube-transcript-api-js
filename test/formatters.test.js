import test from "node:test";
import assert from "node:assert/strict";
import util from "node:util";

import {
  FetchedTranscript,
  FetchedTranscriptSnippet,
  Formatter,
  FormatterLoader,
  JSONFormatter,
  PrettyPrintFormatter,
  SRTFormatter,
  TextFormatter,
  WebVTTFormatter,
} from "../src/index.js";

function createTranscript() {
  return new FetchedTranscript({
    snippets: [
      new FetchedTranscriptSnippet({ text: "Test line 1", start: 0.0, duration: 1.5 }),
      new FetchedTranscriptSnippet({ text: "line between", start: 1.5, duration: 2.0 }),
      new FetchedTranscriptSnippet({ text: "testing the end line", start: 2.5, duration: 3.25 }),
    ],
    language: "English",
    languageCode: "en",
    isGenerated: true,
    videoId: "12345",
  });
}

test("base formatter throws", () => {
  const formatter = new Formatter();
  const transcript = createTranscript();

  assert.throws(() => formatter.formatTranscript(transcript));
  assert.throws(() => formatter.formatTranscripts([transcript]));
});

test("srt formatter outputs expected timestamps", () => {
  const transcript = createTranscript();
  const lines = new SRTFormatter().formatTranscript(transcript).split("\n");

  assert.equal(lines[0], "1");
  assert.equal(lines[1], "00:00:00,000 --> 00:00:01,500");
  assert.equal(lines[4], "2");
  assert.equal(lines[5], "00:00:01,500 --> 00:00:02,500");
  assert.equal(lines.at(-2), "testing the end line");
  assert.equal(lines.at(-1), "");
});

test("webvtt formatter outputs expected header", () => {
  const transcript = createTranscript();
  const lines = new WebVTTFormatter().formatTranscript(transcript).split("\n");

  assert.equal(lines[0], "WEBVTT");
  assert.equal(lines[1], "");
  assert.equal(lines.at(-2), "testing the end line");
});

test("pretty, json and text formatters serialize transcripts", () => {
  const transcript = createTranscript();
  const transcripts = [transcript, transcript];
  const rawTranscript = transcript.toRawData();
  const rawTranscripts = transcripts.map((item) => item.toRawData());

  assert.equal(new PrettyPrintFormatter().formatTranscript(transcript), util.inspect(rawTranscript, { depth: null, compact: false }));
  assert.equal(new PrettyPrintFormatter().formatTranscripts(transcripts), util.inspect(rawTranscripts, { depth: null, compact: false }));
  assert.deepEqual(JSON.parse(new JSONFormatter().formatTranscript(transcript)), rawTranscript);
  assert.deepEqual(JSON.parse(new JSONFormatter().formatTranscripts(transcripts)), rawTranscripts);

  const textFormatter = new TextFormatter();
  assert.equal(textFormatter.formatTranscript(transcript), "Test line 1\nline between\ntesting the end line");
  assert.equal(
    textFormatter.formatTranscripts(transcripts),
    "Test line 1\nline between\ntesting the end line\n\n\nTest line 1\nline between\ntesting the end line",
  );
});

test("loader resolves known formatters", () => {
  assert.equal(new FormatterLoader().load("json") instanceof JSONFormatter, true);
  assert.equal(new FormatterLoader().load() instanceof PrettyPrintFormatter, true);
  assert.throws(() => new FormatterLoader().load("png"));
});