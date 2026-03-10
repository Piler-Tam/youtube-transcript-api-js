import util from "node:util";

export class Formatter {
  formatTranscript() {
    throw new Error("A subclass of Formatter must implement its own formatTranscript() method.");
  }

  formatTranscripts() {
    throw new Error("A subclass of Formatter must implement its own formatTranscripts() method.");
  }
}

export class PrettyPrintFormatter extends Formatter {
  formatTranscript(transcript) {
    return util.inspect(transcript.toRawData(), { depth: null, compact: false });
  }

  formatTranscripts(transcripts) {
    return util.inspect(
      transcripts.map((transcript) => transcript.toRawData()),
      { depth: null, compact: false },
    );
  }
}

export class JSONFormatter extends Formatter {
  formatTranscript(transcript, replacer = null, space = 0) {
    return JSON.stringify(transcript.toRawData(), replacer, space);
  }

  formatTranscripts(transcripts, replacer = null, space = 0) {
    return JSON.stringify(
      transcripts.map((transcript) => transcript.toRawData()),
      replacer,
      space,
    );
  }
}

export class TextFormatter extends Formatter {
  formatTranscript(transcript) {
    return [...transcript].map((line) => line.text).join("\n");
  }

  formatTranscripts(transcripts) {
    return transcripts
      .map((transcript) => this.formatTranscript(transcript))
      .join("\n\n\n");
  }
}

class TextBasedFormatter extends TextFormatter {
  formatTimestamp() {
    throw new Error("A subclass of TextBasedFormatter must implement formatTimestamp().");
  }

  formatTranscriptHeader() {
    throw new Error(
      "A subclass of TextBasedFormatter must implement formatTranscriptHeader().",
    );
  }

  formatTranscriptHelper() {
    throw new Error(
      "A subclass of TextBasedFormatter must implement formatTranscriptHelper().",
    );
  }

  secondsToTimestamp(time) {
    const totalSeconds = Number.parseFloat(time);
    const hours = Math.trunc(totalSeconds / 3600);
    const mins = Math.trunc((totalSeconds % 3600) / 60);
    const secs = Math.trunc(totalSeconds % 60);
    const ms = Math.round((totalSeconds - Math.trunc(totalSeconds)) * 1000);
    return this.formatTimestamp(hours, mins, secs, ms);
  }

  formatTranscript(transcript) {
    const lines = [];
    const snippets = [...transcript];

    for (const [index, line] of snippets.entries()) {
      const end = line.start + line.duration;
      const nextSnippet = snippets[index + 1];
      const endTime = nextSnippet && nextSnippet.start < end ? nextSnippet.start : end;
      const timeText = `${this.secondsToTimestamp(line.start)} --> ${this.secondsToTimestamp(endTime)}`;
      lines.push(this.formatTranscriptHelper(index, timeText, line));
    }

    return this.formatTranscriptHeader(lines);
  }
}

export class SRTFormatter extends TextBasedFormatter {
  formatTimestamp(hours, mins, secs, ms) {
    return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
  }

  formatTranscriptHeader(lines) {
    return `${lines.join("\n\n")}\n`;
  }

  formatTranscriptHelper(index, timeText, snippet) {
    return `${index + 1}\n${timeText}\n${snippet.text}`;
  }
}

export class WebVTTFormatter extends TextBasedFormatter {
  formatTimestamp(hours, mins, secs, ms) {
    return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
  }

  formatTranscriptHeader(lines) {
    return `WEBVTT\n\n${lines.join("\n\n")}\n`;
  }

  formatTranscriptHelper(index, timeText, snippet) {
    return `${timeText}\n${snippet.text}`;
  }
}

export class FormatterLoader {
  static TYPES = {
    json: JSONFormatter,
    pretty: PrettyPrintFormatter,
    srt: SRTFormatter,
    text: TextFormatter,
    webvtt: WebVTTFormatter,
  };

  load(formatterType = "pretty") {
    const FormatterType = FormatterLoader.TYPES[formatterType];

    if (!FormatterType) {
      throw new Error(
        `The format '${formatterType}' is not supported. Choose one of the following formats: ${Object.keys(FormatterLoader.TYPES).join(", ")}`,
      );
    }

    return new FormatterType();
  }
}