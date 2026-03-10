class MockResponse {
  constructor({ status = 200, statusText = "OK", body = "" }) {
    this.status = status;
    this.statusText = statusText;
    this.body = body;
  }

  get ok() {
    return this.status >= 200 && this.status < 300;
  }

  async text() {
    return this.body;
  }

  async json() {
    return JSON.parse(this.body);
  }
}

export class MockHttpClient {
  constructor() {
    this.headers = new Headers();
    this.cookieJar = new Map();
    this.proxyConfig = null;
    this.requests = [];
    this.registrations = [];
  }

  register(method, url, response) {
    this.registrations.push({
      method,
      url,
      response,
    });
  }

  setDefaultHeader(name, value) {
    this.headers.set(name, value);
  }

  setCookie(name, value) {
    this.cookieJar.set(name, value);
  }

  setProxyConfig(proxyConfig) {
    this.proxyConfig = proxyConfig;
    if (proxyConfig.preventKeepingConnectionsAlive) {
      this.setDefaultHeader("Connection", "close");
    }
  }

  async get(url) {
    return this.#request("GET", url);
  }

  async post(url, { json }) {
    return this.#request("POST", url, { body: JSON.stringify(json) });
  }

  latestRequests() {
    return [...this.requests];
  }

  get lastRequest() {
    return this.requests.at(-1);
  }

  async #request(method, url, init = {}) {
    const headers = Object.fromEntries(this.headers.entries());
    if (this.cookieJar.size > 0) {
      headers.cookie = Array.from(this.cookieJar.entries())
        .map(([name, value]) => `${name}=${value}`)
        .join("; ");
    }

    this.requests.push({
      method,
      url,
      headers,
      body: init.body ?? null,
    });

    const registrationIndex = this.registrations.findIndex(
      (registration) => registration.method === method && url.startsWith(registration.url),
    );

    if (registrationIndex === -1) {
      throw new Error(`No mock registered for ${method} ${url}`);
    }

    const [{ response }] = this.registrations.splice(registrationIndex, 1);
    return new MockResponse(response);
  }
}