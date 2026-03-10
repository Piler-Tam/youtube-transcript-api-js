import { DefaultHttpClient } from "./http-client.js";
import { TranscriptListFetcher } from "./transcripts.js";

export class YouTubeTranscriptApi {
  constructor({ proxyConfig = null, httpClient = null } = {}) {
    this.httpClient = httpClient ?? new DefaultHttpClient({ proxyConfig });

    if (typeof this.httpClient.setDefaultHeader === "function") {
      this.httpClient.setDefaultHeader("Accept-Language", "en-US");
    }

    if (proxyConfig && typeof this.httpClient.setProxyConfig === "function") {
      this.httpClient.setProxyConfig(proxyConfig);
    }

    this.fetcher = new TranscriptListFetcher(this.httpClient, proxyConfig);
  }

  async fetch(videoId, { languages = ["en"], preserveFormatting = false } = {}) {
    return this.list(videoId).then((transcriptList) =>
      transcriptList
        .findTranscript(languages)
        .fetch({ preserveFormatting }),
    );
  }

  async list(videoId) {
    return this.fetcher.fetch(videoId);
  }
}