import {
  AgeRestricted,
  FailedToCreateConsentCookie,
  InvalidVideoId,
  IpBlocked,
  NoTranscriptFound,
  NotTranslatable,
  PoTokenRequired,
  RequestBlocked,
  TranscriptsDisabled,
  TranslationLanguageNotAvailable,
  VideoUnavailable,
  VideoUnplayable,
  YouTubeDataUnparsable,
  YouTubeRequestFailed,
} from "./errors.js";
import {
  buildInnertubeApiUrl,
  buildWatchUrl,
  INNERTUBE_CONTEXT,
} from "./settings.js";
import {
  decodeHtmlEntities,
  formatLanguageDescription,
  parseTranscriptXml,
} from "./utils.js";

class TranslationLanguage {
  constructor({ language, languageCode }) {
    this.language = language;
    this.languageCode = languageCode;
  }
}

const PLAYABILITY_STATUS = {
  ERROR: "ERROR",
  LOGIN_REQUIRED: "LOGIN_REQUIRED",
  OK: "OK",
};

const PLAYABILITY_FAILED_REASON = {
  AGE_RESTRICTED: "This video may be inappropriate for some users.",
  BOT_DETECTED: "Sign in to confirm you’re not a bot",
  VIDEO_UNAVAILABLE: "This video is unavailable",
};

async function raiseHttpErrors(response, videoId) {
  if (response.status === 429) {
    throw new IpBlocked(videoId);
  }

  if (!response.ok) {
    throw new YouTubeRequestFailed(videoId, `${response.status} ${response.statusText}`);
  }

  return response;
}

export class FetchedTranscriptSnippet {
  constructor({ text, start, duration }) {
    this.text = text;
    this.start = start;
    this.duration = duration;
  }

  toJSON() {
    return {
      text: this.text,
      start: this.start,
      duration: this.duration,
    };
  }
}

export class FetchedTranscript {
  constructor({ snippets, videoId, language, languageCode, isGenerated }) {
    this.snippets = snippets;
    this.videoId = videoId;
    this.language = language;
    this.languageCode = languageCode;
    this.isGenerated = isGenerated;
  }

  [Symbol.iterator]() {
    return this.snippets[Symbol.iterator]();
  }

  get length() {
    return this.snippets.length;
  }

  at(index) {
    return this.snippets.at(index);
  }

  toRawData() {
    return this.snippets.map((snippet) => snippet.toJSON());
  }
}

export class Transcript {
  constructor({
    httpClient,
    videoId,
    url,
    language,
    languageCode,
    isGenerated,
    translationLanguages,
  }) {
    this.httpClient = httpClient;
    this.videoId = videoId;
    this.url = url;
    this.language = language;
    this.languageCode = languageCode;
    this.isGenerated = isGenerated;
    this.translationLanguages = translationLanguages;
    this.translationLanguageMap = new Map(
      translationLanguages.map((translationLanguage) => [
        translationLanguage.languageCode,
        translationLanguage.language,
      ]),
    );
  }

  get isTranslatable() {
    return this.translationLanguages.length > 0;
  }

  async fetch({ preserveFormatting = false } = {}) {
    if (this.url.includes("&exp=xpe")) {
      throw new PoTokenRequired(this.videoId);
    }

    const response = await this.httpClient.get(this.url);
    const rawXml = await (await raiseHttpErrors(response, this.videoId)).text();
    const snippets = parseTranscriptXml(rawXml, preserveFormatting).map(
      (snippet) => new FetchedTranscriptSnippet(snippet),
    );

    return new FetchedTranscript({
      snippets,
      videoId: this.videoId,
      language: this.language,
      languageCode: this.languageCode,
      isGenerated: this.isGenerated,
    });
  }

  translate(languageCode) {
    if (!this.isTranslatable) {
      throw new NotTranslatable(this.videoId);
    }

    if (!this.translationLanguageMap.has(languageCode)) {
      throw new TranslationLanguageNotAvailable(this.videoId);
    }

    return new Transcript({
      httpClient: this.httpClient,
      videoId: this.videoId,
      url: `${this.url}&tlang=${languageCode}`,
      language: this.translationLanguageMap.get(languageCode),
      languageCode,
      isGenerated: true,
      translationLanguages: [],
    });
  }

  toString() {
    return `${this.languageCode} ("${this.language}")${this.isTranslatable ? "[TRANSLATABLE]" : ""}`;
  }
}

export class TranscriptList {
  constructor({
    videoId,
    manuallyCreatedTranscripts,
    generatedTranscripts,
    translationLanguages,
  }) {
    this.videoId = videoId;
    this.manuallyCreatedTranscripts = manuallyCreatedTranscripts;
    this.generatedTranscripts = generatedTranscripts;
    this.translationLanguages = translationLanguages;
  }

  static build(httpClient, videoId, captionsJson) {
    const translationLanguages = (captionsJson.translationLanguages ?? []).map(
      (translationLanguage) =>
        new TranslationLanguage({
          language: translationLanguage.languageName.runs[0].text,
          languageCode: translationLanguage.languageCode,
        }),
    );

    const manuallyCreatedTranscripts = new Map();
    const generatedTranscripts = new Map();

    for (const caption of captionsJson.captionTracks) {
      const targetMap = caption.kind === "asr" ? generatedTranscripts : manuallyCreatedTranscripts;
      targetMap.set(
        caption.languageCode,
        new Transcript({
          httpClient,
          videoId,
          url: caption.baseUrl.replace("&fmt=srv3", ""),
          language: caption.name.runs[0].text,
          languageCode: caption.languageCode,
          isGenerated: caption.kind === "asr",
          translationLanguages: caption.isTranslatable ? translationLanguages : [],
        }),
      );
    }

    return new TranscriptList({
      videoId,
      manuallyCreatedTranscripts,
      generatedTranscripts,
      translationLanguages,
    });
  }

  [Symbol.iterator]() {
    return [...this.manuallyCreatedTranscripts.values(), ...this.generatedTranscripts.values()][
      Symbol.iterator
    ]();
  }

  findTranscript(languageCodes) {
    return this.#findTranscript(languageCodes, [this.manuallyCreatedTranscripts, this.generatedTranscripts]);
  }

  findGeneratedTranscript(languageCodes) {
    return this.#findTranscript(languageCodes, [this.generatedTranscripts]);
  }

  findManuallyCreatedTranscript(languageCodes) {
    return this.#findTranscript(languageCodes, [this.manuallyCreatedTranscripts]);
  }

  #findTranscript(languageCodes, transcriptMaps) {
    for (const languageCode of languageCodes) {
      for (const transcriptMap of transcriptMaps) {
        if (transcriptMap.has(languageCode)) {
          return transcriptMap.get(languageCode);
        }
      }
    }

    throw new NoTranscriptFound(this.videoId, languageCodes, this);
  }

  toString() {
    return [
      `For this video (${this.videoId}) transcripts are available in the following languages:`,
      "",
      "(MANUALLY CREATED)",
      formatLanguageDescription([...this.manuallyCreatedTranscripts.values()].map((transcript) => String(transcript))),
      "",
      "(GENERATED)",
      formatLanguageDescription([...this.generatedTranscripts.values()].map((transcript) => String(transcript))),
      "",
      "(TRANSLATION LANGUAGES)",
      formatLanguageDescription(
        this.translationLanguages.map(
          (translationLanguage) =>
            `${translationLanguage.languageCode} ("${translationLanguage.language}")`,
        ),
      ),
    ].join("\n");
  }
}

export class TranscriptListFetcher {
  constructor(httpClient, proxyConfig = null) {
    this.httpClient = httpClient;
    this.proxyConfig = proxyConfig;
  }

  async fetch(videoId) {
    return TranscriptList.build(
      this.httpClient,
      videoId,
      await this.#fetchCaptionsJson(videoId),
    );
  }

  async #fetchCaptionsJson(videoId, tryNumber = 0) {
    try {
      const html = await this.#fetchVideoHtml(videoId);
      const apiKey = this.#extractInnertubeApiKey(html, videoId);
      const innertubeData = await this.#fetchInnertubeData(videoId, apiKey);
      return this.#extractCaptionsJson(innertubeData, videoId);
    } catch (error) {
      if (!(error instanceof RequestBlocked)) {
        throw error;
      }

      const retries = this.proxyConfig?.retriesWhenBlocked ?? 0;
      if (tryNumber + 1 < retries) {
        return this.#fetchCaptionsJson(videoId, tryNumber + 1);
      }

      throw error.withProxyConfig(this.proxyConfig);
    }
  }

  #extractInnertubeApiKey(html, videoId) {
    const match = html.match(/"INNERTUBE_API_KEY":\s*"([a-zA-Z0-9_-]+)"/);
    if (match?.[1]) {
      return match[1];
    }

    if (html.includes('class="g-recaptcha"')) {
      throw new IpBlocked(videoId);
    }

    throw new YouTubeDataUnparsable(videoId);
  }

  #extractCaptionsJson(innertubeData, videoId) {
    this.#assertPlayability(innertubeData.playabilityStatus ?? {}, videoId);

    const captionsJson = innertubeData.captions?.playerCaptionsTracklistRenderer;
    if (!captionsJson || !Array.isArray(captionsJson.captionTracks)) {
      throw new TranscriptsDisabled(videoId);
    }

    return captionsJson;
  }

  #assertPlayability(playabilityStatusData, videoId) {
    const playabilityStatus = playabilityStatusData.status;

    if (playabilityStatus === PLAYABILITY_STATUS.OK || playabilityStatus == null) {
      return;
    }

    const reason = playabilityStatusData.reason;

    if (playabilityStatus === PLAYABILITY_STATUS.LOGIN_REQUIRED) {
      if (reason === PLAYABILITY_FAILED_REASON.BOT_DETECTED) {
        throw new RequestBlocked(videoId);
      }

      if (reason === PLAYABILITY_FAILED_REASON.AGE_RESTRICTED) {
        throw new AgeRestricted(videoId);
      }
    }

    if (
      playabilityStatus === PLAYABILITY_STATUS.ERROR &&
      reason === PLAYABILITY_FAILED_REASON.VIDEO_UNAVAILABLE
    ) {
      if (videoId.startsWith("http://") || videoId.startsWith("https://")) {
        throw new InvalidVideoId(videoId);
      }

      throw new VideoUnavailable(videoId);
    }

    const subReasons =
      playabilityStatusData.errorScreen?.playerErrorMessageRenderer?.subreason?.runs?.map(
        (run) => run.text ?? "",
      ) ?? [];

    throw new VideoUnplayable(videoId, reason, subReasons);
  }

  #createConsentCookie(html, videoId) {
    const match = html.match(/name="v" value="(.*?)"/);
    if (!match?.[1]) {
      throw new FailedToCreateConsentCookie(videoId);
    }

    this.httpClient.setCookie("CONSENT", `YES+${match[1]}`);
  }

  async #fetchVideoHtml(videoId) {
    let html = await this.#fetchHtml(videoId);

    if (html.includes('action="https://consent.youtube.com/s"')) {
      this.#createConsentCookie(html, videoId);
      html = await this.#fetchHtml(videoId);

      if (html.includes('action="https://consent.youtube.com/s"')) {
        throw new FailedToCreateConsentCookie(videoId);
      }
    }

    return html;
  }

  async #fetchHtml(videoId) {
    const response = await this.httpClient.get(buildWatchUrl(videoId));
    return decodeHtmlEntities(await (await raiseHttpErrors(response, videoId)).text());
  }

  async #fetchInnertubeData(videoId, apiKey) {
    const response = await this.httpClient.post(buildInnertubeApiUrl(apiKey), {
      json: {
        context: INNERTUBE_CONTEXT,
        videoId,
      },
    });

    return (await raiseHttpErrors(response, videoId)).json();
  }
}