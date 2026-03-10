import test from "node:test";
import assert from "node:assert/strict";

import {
  AgeRestricted,
  FailedToCreateConsentCookie,
  FetchedTranscript,
  GenericProxyConfig,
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
  WebshareProxyConfig,
  YouTubeRequestFailed,
  YouTubeTranscriptApi,
} from "../src/index.js";
import { MockHttpClient } from "./helpers/mock-http-client.js";
import { loadAsset } from "./helpers/assets.js";

function createApi({ playerAsset = "youtube.innertube.json.static", watchAsset = "youtube.html.static", transcriptStatus = 200, transcriptBody = null } = {}) {
  const httpClient = new MockHttpClient();
  httpClient.register("POST", "https://www.youtube.com/youtubei/v1/player", {
    body: loadAsset(playerAsset),
  });
  httpClient.register("GET", "https://www.youtube.com/watch", {
    body: loadAsset(watchAsset),
  });
  httpClient.register("GET", "https://www.youtube.com/api/timedtext", {
    status: transcriptStatus,
    statusText: transcriptStatus === 200 ? "OK" : "Too Many Requests",
    body: transcriptBody ?? loadAsset("transcript.xml.static"),
  });
  return {
    api: new YouTubeTranscriptApi({ httpClient }),
    httpClient,
  };
}

test("fetch returns the transcript", async () => {
  const { api } = createApi();
  const transcript = await api.fetch("GJLlxj_dtq8");

  assert.ok(transcript instanceof FetchedTranscript);
  assert.equal(transcript.videoId, "GJLlxj_dtq8");
  assert.equal(transcript.languageCode, "en");
  assert.equal(transcript.isGenerated, false);
  assert.equal(transcript.toRawData()[0].text, "Hey, this is just a test");
});

test("fetch preserves formatting when requested", async () => {
  const { api } = createApi();
  const transcript = await api.fetch("GJLlxj_dtq8", { preserveFormatting: true });

  assert.equal(transcript.toRawData()[1].text, "this is <i>not</i> the original transcript");
});

test("list exposes transcript selection", async () => {
  const { api } = createApi();
  const transcriptList = await api.list("GJLlxj_dtq8");
  const languageCodes = new Set([...transcriptList].map((transcript) => transcript.languageCode));

  assert.equal(languageCodes.has("en"), true);
  assert.equal(languageCodes.has("de"), true);
  assert.equal(transcriptList.findManuallyCreatedTranscript(["cs"]).isGenerated, false);
  assert.equal(transcriptList.findGeneratedTranscript(["en"]).isGenerated, true);
});

test("translate creates a translated transcript", async () => {
  const { api } = createApi();
  const transcript = (await api.list("GJLlxj_dtq8")).findTranscript(["en"]);
  const translatedTranscript = transcript.translate("ar");

  assert.equal(translatedTranscript.languageCode, "ar");
  assert.equal(translatedTranscript.url.includes("&tlang=ar"), true);
});

test("translate validates language availability", async () => {
  const { api } = createApi();
  const transcript = (await api.list("GJLlxj_dtq8")).findTranscript(["en"]);

  assert.throws(() => transcript.translate("xyz"), TranslationLanguageNotAvailable);

  transcript.translationLanguages = [];

  assert.throws(() => transcript.translate("af"), NotTranslatable);
});

test("fetch uses preferred language and falls back", async () => {
  {
    const { api, httpClient } = createApi();
    await api.fetch("GJLlxj_dtq8", { languages: ["de", "en"] });
    const query = new URL(httpClient.lastRequest.url).searchParams;
    assert.equal(query.get("lang"), "de");
  }

  {
    const { api, httpClient } = createApi({ playerAsset: "youtube_ww1_nl_en.innertube.json.static" });
    await api.fetch("F1xioXWb8CY", { languages: ["de", "en"] });
    const query = new URL(httpClient.lastRequest.url).searchParams;
    assert.equal(query.get("lang"), "en");
  }
});

test("fetch creates consent cookie when needed", async () => {
  const httpClient = new MockHttpClient();
  httpClient.register("GET", "https://www.youtube.com/watch", {
    body: loadAsset("youtube_consent_page.html.static"),
  });
  httpClient.register("GET", "https://www.youtube.com/watch", {
    body: loadAsset("youtube.html.static"),
  });
  httpClient.register("POST", "https://www.youtube.com/youtubei/v1/player", {
    body: loadAsset("youtube.innertube.json.static"),
  });
  httpClient.register("GET", "https://www.youtube.com/api/timedtext", {
    body: loadAsset("transcript.xml.static"),
  });

  const api = new YouTubeTranscriptApi({ httpClient });
  await api.fetch("F1xioXWb8CY");

  const cookieRequests = httpClient.latestRequests().slice(1);
  assert.equal(cookieRequests.every((request) => request.headers.cookie === "CONSENT=YES+cb.20210328-17-p0.de+FX+119"), true);
});

test("fetch raises request errors", async () => {
  {
    const httpClient = new MockHttpClient();
    httpClient.register("GET", "https://www.youtube.com/watch", {
      body: loadAsset("youtube.html.static"),
    });
    httpClient.register("POST", "https://www.youtube.com/youtubei/v1/player", {
      status: 500,
      statusText: "Internal Server Error",
      body: "",
    });
    const api = new YouTubeTranscriptApi({ httpClient });
    await assert.rejects(() => api.fetch("abc"), YouTubeRequestFailed);
  }

  {
    const { api } = createApi({ watchAsset: "youtube_too_many_requests.html.static" });
    await assert.rejects(() => api.fetch("abc"), IpBlocked);
  }

  {
    const { api } = createApi({ transcriptStatus: 429 });
    await assert.rejects(() => api.fetch("abc"), IpBlocked);
  }
});

test("fetch raises video and transcript availability errors", async () => {
  await assert.rejects(
    () => createApi({ playerAsset: "youtube_video_unavailable.innertube.json.static" }).api.fetch("abc"),
    VideoUnavailable,
  );

  await assert.rejects(
    () => createApi({ playerAsset: "youtube_video_unavailable.innertube.json.static" }).api.fetch("https://www.youtube.com/watch?v=abc"),
    InvalidVideoId,
  );

  await assert.rejects(
    () => createApi({ playerAsset: "youtube_transcripts_disabled.innertube.json.static" }).api.fetch("dsMFmonKDD4"),
    TranscriptsDisabled,
  );

  await assert.rejects(
    () => createApi({ playerAsset: "youtube_transcripts_disabled2.innertube.json.static" }).api.fetch("Fjg5lYqvzUs"),
    TranscriptsDisabled,
  );

  await assert.rejects(
    () => createApi().api.fetch("GJLlxj_dtq8", { languages: ["cz"] }),
    NoTranscriptFound,
  );
});

test("fetch raises specific playability errors", async () => {
  await assert.rejects(
    () => createApi({ playerAsset: "youtube_age_restricted.innertube.json.static" }).api.fetch("Njp5uhTorCo"),
    AgeRestricted,
  );

  await assert.rejects(
    () => createApi({ playerAsset: "youtube_po_token_required.innertube.json.static" }).api.fetch("GJLlxj_dtq8"),
    PoTokenRequired,
  );

  await assert.rejects(
    () => createApi({ playerAsset: "youtube_request_blocked.innertube.json.static" }).api.fetch("Njp5uhTorCo"),
    RequestBlocked,
  );

  await assert.rejects(
    async () => {
      try {
        await createApi({ playerAsset: "youtube_unplayable.innertube.json.static" }).api.fetch("Njp5uhTorCo");
      } catch (error) {
        assert.equal(error instanceof VideoUnplayable, true);
        assert.equal(error.reason ?? error.cause, "Custom Reason");
        assert.deepEqual(error.subReasons ?? error.sub_reasons, ["Sub Reason 1", "Sub Reason 2"]);
        throw error;
      }
    },
    VideoUnplayable,
  );
});

test("fetch handles consent cookie creation failures", async () => {
  const repeatedConsentClient = new MockHttpClient();
  repeatedConsentClient.register("GET", "https://www.youtube.com/watch", {
    body: loadAsset("youtube_consent_page.html.static"),
  });
  repeatedConsentClient.register("GET", "https://www.youtube.com/watch", {
    body: loadAsset("youtube_consent_page.html.static"),
  });
  const api = new YouTubeTranscriptApi({ httpClient: repeatedConsentClient });
  await assert.rejects(() => api.fetch("F1xioXWb8CY"), FailedToCreateConsentCookie);

  const invalidConsentClient = new MockHttpClient();
  invalidConsentClient.register("GET", "https://www.youtube.com/watch", {
    body: loadAsset("youtube_consent_page_invalid.html.static"),
  });
  await assert.rejects(
    () => new YouTubeTranscriptApi({ httpClient: invalidConsentClient }).fetch("F1xioXWb8CY"),
    FailedToCreateConsentCookie,
  );
});

test("proxy configs influence requests and retries", async () => {
  {
    const httpClient = new MockHttpClient();
    httpClient.register("GET", "https://www.youtube.com/watch", {
      body: loadAsset("youtube.html.static"),
    });
    httpClient.register("POST", "https://www.youtube.com/youtubei/v1/player", {
      body: loadAsset("youtube.innertube.json.static"),
    });
    httpClient.register("GET", "https://www.youtube.com/api/timedtext", {
      body: loadAsset("transcript.xml.static"),
    });

    const proxyConfig = new WebshareProxyConfig({
      proxyUsername: "username",
      proxyPassword: "password",
    });

    await new YouTubeTranscriptApi({ httpClient, proxyConfig }).fetch("GJLlxj_dtq8");
    assert.equal(httpClient.lastRequest.headers.connection, "close");
  }

  {
    const httpClient = new MockHttpClient();
    for (let index = 0; index < 3; index += 1) {
      httpClient.register("GET", "https://www.youtube.com/watch", {
        body: loadAsset("youtube.html.static"),
      });
      httpClient.register("POST", "https://www.youtube.com/youtubei/v1/player", {
        body: loadAsset(index < 2 ? "youtube_request_blocked.innertube.json.static" : "youtube.innertube.json.static"),
      });
    }
    httpClient.register("GET", "https://www.youtube.com/api/timedtext", {
      body: loadAsset("transcript.xml.static"),
    });

    const proxyConfig = new WebshareProxyConfig({
      proxyUsername: "username",
      proxyPassword: "password",
      retriesWhenBlocked: 3,
    });

    await new YouTubeTranscriptApi({ httpClient, proxyConfig }).fetch("Njp5uhTorCo");
    assert.equal(httpClient.latestRequests().length, 7);
  }

  {
    const httpClient = new MockHttpClient();
    httpClient.register("GET", "https://www.youtube.com/watch", {
      body: loadAsset("youtube.html.static"),
    });
    httpClient.register("POST", "https://www.youtube.com/youtubei/v1/player", {
      body: loadAsset("youtube_request_blocked.innertube.json.static"),
    });

    const proxyConfig = new GenericProxyConfig({
      httpUrl: "http://localhost:8080",
      httpsUrl: "http://localhost:8080",
    });

    await assert.rejects(
      async () => {
        try {
          await new YouTubeTranscriptApi({ httpClient, proxyConfig }).fetch("Njp5uhTorCo");
        } catch (error) {
          assert.equal(String(error).includes("YouTube is blocking your requests"), true);
          throw error;
        }
      },
      RequestBlocked,
    );
  }
});