import { FormatterLoader } from "./formatters.js";
import { YouTubeTranscriptApi } from "./api.js";
import { GenericProxyConfig, WebshareProxyConfig } from "./proxies.js";

export class YouTubeTranscriptCli {
  constructor(args, { apiFactory = null, versionResolver = null } = {}) {
    this.args = args;
    this.apiFactory = apiFactory ?? ((options) => new YouTubeTranscriptApi(options));
    this.versionResolver = versionResolver ?? (() => "unknown");
  }

  async run() {
    const parsedArgs = this.parseArgs();

    if (parsedArgs.version) {
      return `youtube-transcript-api, version ${this.versionResolver()}`;
    }

    if (parsedArgs.excludeManuallyCreated && parsedArgs.excludeGenerated) {
      return "";
    }

    let proxyConfig = null;
    if (parsedArgs.httpProxy || parsedArgs.httpsProxy) {
      proxyConfig = new GenericProxyConfig({
        httpUrl: parsedArgs.httpProxy || null,
        httpsUrl: parsedArgs.httpsProxy || null,
      });
    }

    if (parsedArgs.webshareProxyUsername || parsedArgs.webshareProxyPassword) {
      proxyConfig = new WebshareProxyConfig({
        proxyUsername: parsedArgs.webshareProxyUsername,
        proxyPassword: parsedArgs.webshareProxyPassword,
      });
    }

    const transcripts = [];
    const exceptions = [];
    const yttApi = this.apiFactory({ proxyConfig });

    for (const videoId of parsedArgs.videoIds) {
      try {
        const transcriptList = await yttApi.list(videoId);
        if (parsedArgs.listTranscripts) {
          transcripts.push(transcriptList);
        } else {
          transcripts.push(await this.fetchTranscript(parsedArgs, transcriptList));
        }
      } catch (error) {
        exceptions.push(error);
      }
    }

    const printSections = exceptions.map((exception) => String(exception));
    if (transcripts.length > 0) {
      if (parsedArgs.listTranscripts) {
        printSections.push(...transcripts.map((transcriptList) => String(transcriptList)));
      } else {
        printSections.push(
          new FormatterLoader().load(parsedArgs.format).formatTranscripts(transcripts),
        );
      }
    }

    return printSections.join("\n\n");
  }

  async fetchTranscript(parsedArgs, transcriptList) {
    let transcript;
    if (parsedArgs.excludeManuallyCreated) {
      transcript = transcriptList.findGeneratedTranscript(parsedArgs.languages);
    } else if (parsedArgs.excludeGenerated) {
      transcript = transcriptList.findManuallyCreatedTranscript(parsedArgs.languages);
    } else {
      transcript = transcriptList.findTranscript(parsedArgs.languages);
    }

    if (parsedArgs.translate) {
      transcript = transcript.translate(parsedArgs.translate);
    }

    return transcript.fetch();
  }

  parseArgs() {
    const values = {
      excludeGenerated: false,
      excludeManuallyCreated: false,
      format: "pretty",
      httpProxy: "",
      httpsProxy: "",
      languages: ["en"],
      listTranscripts: false,
      translate: "",
      version: false,
      videoIds: [],
      webshareProxyPassword: null,
      webshareProxyUsername: null,
    };

    for (let index = 0; index < this.args.length; index += 1) {
      const token = this.args[index];

      switch (token) {
        case "--version":
          values.version = true;
          break;
        case "--list-transcripts":
          values.listTranscripts = true;
          break;
        case "--exclude-generated":
          values.excludeGenerated = true;
          break;
        case "--exclude-manually-created":
          values.excludeManuallyCreated = true;
          break;
        case "--format":
          index += 1;
          values.format = this.#readValue(token, index);
          break;
        case "--translate":
          index += 1;
          values.translate = this.#readValue(token, index);
          break;
        case "--webshare-proxy-username":
          index += 1;
          values.webshareProxyUsername = this.#readValue(token, index);
          break;
        case "--webshare-proxy-password":
          index += 1;
          values.webshareProxyPassword = this.#readValue(token, index);
          break;
        case "--http-proxy":
          index += 1;
          values.httpProxy = this.#readValue(token, index);
          break;
        case "--https-proxy":
          index += 1;
          values.httpsProxy = this.#readValue(token, index);
          break;
        case "--languages": {
          const languages = [];
          while (index + 1 < this.args.length && !this.args[index + 1].startsWith("--")) {
            index += 1;
            languages.push(this.args[index]);
          }
          values.languages = languages.length > 0 ? languages : [];
          break;
        }
        default:
          if (token.startsWith("--")) {
            throw new Error(`Unknown argument: ${token}`);
          }
          values.videoIds.push(token.replaceAll("\\", ""));
      }
    }

    if (!values.version && values.videoIds.length === 0) {
      throw new Error("At least one YouTube video ID is required.");
    }

    if (!Object.hasOwn(FormatterLoader.TYPES, values.format)) {
      throw new Error(
        `Unsupported format '${values.format}'. Choose one of: ${Object.keys(FormatterLoader.TYPES).join(", ")}`,
      );
    }

    return values;
  }

  #readValue(flag, index) {
    if (index >= this.args.length) {
      throw new Error(`Missing value for ${flag}`);
    }

    return this.args[index];
  }
}