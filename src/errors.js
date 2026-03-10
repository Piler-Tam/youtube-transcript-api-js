import { buildWatchUrl } from "./settings.js";

export class YouTubeTranscriptApiException extends Error {
  constructor(message = "") {
    super(message);
    this.name = new.target.name;
  }
}

export class CookieError extends YouTubeTranscriptApiException {}

export class CookiePathInvalid extends CookieError {
  constructor(cookiePath) {
    super(`Can't load the provided cookie file: ${cookiePath}`);
  }
}

export class CookieInvalid extends CookieError {
  constructor(cookiePath) {
    super(`The cookies provided are not valid (may have expired): ${cookiePath}`);
  }
}

export class CouldNotRetrieveTranscript extends YouTubeTranscriptApiException {
  static ERROR_MESSAGE = "\nCould not retrieve a transcript for the video {videoUrl}!";

  static CAUSE_MESSAGE_INTRO = " This is most likely caused by:\n\n{cause}";

  static CAUSE_MESSAGE = "";

  static GITHUB_REFERRAL =
    "\n\nIf you are sure that the described cause is not responsible for this error and that a transcript should be retrievable, please create an issue at https://github.com/jdepoix/youtube-transcript-api/issues. Please add which version of youtube-transcript-api you are using and provide the information needed to replicate the error. Also make sure that there are no open issues which already describe your problem!";

  constructor(videoId) {
    super("");
    this.videoId = videoId;
    this.updateMessage();
  }

  get cause() {
    return this.constructor.CAUSE_MESSAGE;
  }

  buildErrorMessage() {
    let errorMessage = this.constructor.ERROR_MESSAGE.replace(
      "{videoUrl}",
      buildWatchUrl(this.videoId),
    );

    if (this.cause) {
      errorMessage += this.constructor.CAUSE_MESSAGE_INTRO.replace(
        "{cause}",
        this.cause,
      );
      errorMessage += this.constructor.GITHUB_REFERRAL;
    }

    return errorMessage;
  }

  updateMessage() {
    this.message = this.buildErrorMessage();
  }

  toString() {
    return this.message;
  }
}

export class YouTubeDataUnparsable extends CouldNotRetrieveTranscript {
  static CAUSE_MESSAGE =
    "The data required to fetch the transcript is not parsable. This should not happen, please open an issue (make sure to include the video ID)!";
}

export class YouTubeRequestFailed extends CouldNotRetrieveTranscript {
  static CAUSE_TEMPLATE = "Request to YouTube failed: {reason}";

  constructor(videoId, reason) {
    super(videoId);
    this.reason = String(reason);
    this.updateMessage();
  }

  get cause() {
    return this.constructor.CAUSE_TEMPLATE.replace("{reason}", this.reason);
  }
}

export class VideoUnplayable extends CouldNotRetrieveTranscript {
  static CAUSE_TEMPLATE = "The video is unplayable for the following reason: {reason}";

  constructor(videoId, reason, subReasons) {
    super(videoId);
    this.reason = reason;
    this.subReasons = subReasons;
    this.updateMessage();
  }

  get cause() {
    let reason = this.reason ?? "No reason specified!";
    const subReasons = this.subReasons ?? [];

    if (subReasons.length > 0) {
      const details = subReasons.map((subReason) => ` - ${subReason}`).join("\n");
      reason = `${reason}\n\nAdditional Details:\n${details}`;
    }

    return this.constructor.CAUSE_TEMPLATE.replace("{reason}", reason);
  }
}

export class VideoUnavailable extends CouldNotRetrieveTranscript {
  static CAUSE_MESSAGE = "The video is no longer available";
}

export class InvalidVideoId extends CouldNotRetrieveTranscript {
  static CAUSE_MESSAGE =
    'You provided an invalid video id. Make sure you are using the video id and NOT the url!\n\nDo NOT run: `await new YouTubeTranscriptApi().fetch("https://www.youtube.com/watch?v=1234")`\nInstead run: `await new YouTubeTranscriptApi().fetch("1234")`';
}

export class RequestBlocked extends CouldNotRetrieveTranscript {
  static BASE_CAUSE_MESSAGE =
    "YouTube is blocking requests from your IP. This usually is due to one of the following reasons:\n- You have done too many requests and your IP has been blocked by YouTube\n- You are doing requests from an IP belonging to a cloud provider (like AWS, Google Cloud Platform, Azure, etc.). Unfortunately, most IPs from cloud providers are blocked by YouTube.\n\n";

  static CAUSE_MESSAGE =
    `${RequestBlocked.BASE_CAUSE_MESSAGE}There are two things you can do to work around this:\n1. Use proxies to hide your IP address, as explained in the README.\n2. (NOT RECOMMENDED) If you authenticate your requests using cookies, you will be able to continue doing requests for a while. However, YouTube will eventually permanently ban the account that you have used to authenticate with! So only do this if you don't mind your account being banned!`;

  static WITH_GENERIC_PROXY_CAUSE_MESSAGE =
    "YouTube is blocking your requests, despite you using proxies. Keep in mind that a proxy is just a way to hide your real IP behind the IP of that proxy, but there is no guarantee that the IP of that proxy won't be blocked as well.\n\nThe only truly reliable way to prevent IP blocks is rotating through a large pool of residential IPs, by using a provider like Webshare (https://www.webshare.io/?referral_code=w0xno53eb50g), which provides you with a pool of >30M residential IPs (make sure to purchase \"Residential\" proxies, NOT \"Proxy Server\" or \"Static Residential\"!).\n\nYou will find more information on how to easily integrate Webshare in the README.";

  static WITH_WEBSHARE_PROXY_CAUSE_MESSAGE =
    "YouTube is blocking your requests, despite you using Webshare proxies. Please make sure that you have purchased \"Residential\" proxies and NOT \"Proxy Server\" or \"Static Residential\", as those won't work as reliably! The free tier also uses \"Proxy Server\" and will NOT work!\n\nThe only reliable option is using \"Residential\" proxies (not \"Static Residential\"), as this allows you to rotate through a pool of over 30M IPs, which means you will always find an IP that hasn't been blocked by YouTube yet!\n\nYou can support the development of this open source project by making your Webshare purchases through this affiliate link: https://www.webshare.io/?referral_code=w0xno53eb50g\n\nThank you for your support! <3";

  constructor(videoId) {
    super(videoId);
    this.proxyConfig = null;
    this.updateMessage();
  }

  withProxyConfig(proxyConfig) {
    this.proxyConfig = proxyConfig;
    this.updateMessage();
    return this;
  }

  get cause() {
    if (this.proxyConfig?.constructor?.name === "WebshareProxyConfig") {
      return this.constructor.WITH_WEBSHARE_PROXY_CAUSE_MESSAGE;
    }

    if (this.proxyConfig?.constructor?.name === "GenericProxyConfig") {
      return this.constructor.WITH_GENERIC_PROXY_CAUSE_MESSAGE;
    }

    return this.constructor.CAUSE_MESSAGE;
  }
}

export class IpBlocked extends RequestBlocked {
  static CAUSE_MESSAGE =
    `${RequestBlocked.BASE_CAUSE_MESSAGE}Ways to work around this are explained in the README.\n`;
}

export class TranscriptsDisabled extends CouldNotRetrieveTranscript {
  static CAUSE_MESSAGE = "Subtitles are disabled for this video";
}

export class AgeRestricted extends CouldNotRetrieveTranscript {
  static CAUSE_MESSAGE =
    "This video is age-restricted. Therefore, you are unable to retrieve transcripts for it without authenticating yourself.\n\nUnfortunately, cookie authentication is temporarily unsupported in youtube-transcript-api, as recent changes in YouTube's API broke the previous implementation.";
}

export class NotTranslatable extends CouldNotRetrieveTranscript {
  static CAUSE_MESSAGE = "The requested language is not translatable";
}

export class TranslationLanguageNotAvailable extends CouldNotRetrieveTranscript {
  static CAUSE_MESSAGE = "The requested translation language is not available";
}

export class FailedToCreateConsentCookie extends CouldNotRetrieveTranscript {
  static CAUSE_MESSAGE = "Failed to automatically give consent to saving cookies";
}

export class NoTranscriptFound extends CouldNotRetrieveTranscript {
  constructor(videoId, requestedLanguageCodes, transcriptData) {
    super(videoId);
    this.requestedLanguageCodes = requestedLanguageCodes;
    this.transcriptData = transcriptData;
    this.updateMessage();
  }

  get cause() {
    return `No transcripts were found for any of the requested language codes: ${JSON.stringify(this.requestedLanguageCodes)}\n\n${String(this.transcriptData)}`;
  }
}

export class PoTokenRequired extends CouldNotRetrieveTranscript {
  static CAUSE_MESSAGE =
    "The requested video cannot be retrieved without a PO Token. If this happens, please open a GitHub issue!";
}