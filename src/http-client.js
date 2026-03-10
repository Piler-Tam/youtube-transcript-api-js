import { ProxyAgent } from "undici";

export class DefaultHttpClient {
  constructor({ proxyConfig = null } = {}) {
    this.headers = new Headers();
    this.cookieJar = new Map();
    this.proxyConfig = null;
    this.dispatchers = new Map();

    this.setDefaultHeader("Accept-Language", "en-US");

    if (proxyConfig) {
      this.setProxyConfig(proxyConfig);
    }
  }

  setDefaultHeader(name, value) {
    this.headers.set(name, value);
  }

  setCookie(name, value) {
    this.cookieJar.set(name, value);
  }

  setProxyConfig(proxyConfig) {
    this.proxyConfig = proxyConfig;
    this.proxyMap = proxyConfig.toRequestDict();

    if (proxyConfig.preventKeepingConnectionsAlive) {
      this.setDefaultHeader("Connection", "close");
    }
  }

  async get(url) {
    return this.#request("GET", url);
  }

  async post(url, { json }) {
    return this.#request("POST", url, {
      body: JSON.stringify(json),
      headers: {
        "content-type": "application/json",
      },
    });
  }

  async #request(method, url, init = {}) {
    const headers = new Headers(this.headers);

    for (const [name, value] of Object.entries(init.headers ?? {})) {
      headers.set(name, value);
    }

    if (this.cookieJar.size > 0) {
      headers.set(
        "cookie",
        Array.from(this.cookieJar.entries())
          .map(([name, value]) => `${name}=${value}`)
          .join("; "),
      );
    }

    const response = await fetch(url, {
      method,
      headers,
      body: init.body,
      dispatcher: this.#getDispatcher(url),
    });

    return response;
  }

  #getDispatcher(url) {
    if (!this.proxyConfig) {
      return undefined;
    }

    const protocol = new URL(url).protocol === "http:" ? "http" : "https";
    const proxyUrl = this.proxyMap[protocol];

    if (!proxyUrl) {
      return undefined;
    }

    if (!this.dispatchers.has(proxyUrl)) {
      this.dispatchers.set(proxyUrl, new ProxyAgent(proxyUrl));
    }

    return this.dispatchers.get(proxyUrl);
  }
}