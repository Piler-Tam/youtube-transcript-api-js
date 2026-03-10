export class InvalidProxyConfig extends Error {
  constructor(message) {
    super(message);
    this.name = new.target.name;
  }
}

export class ProxyConfig {
  toRequestDict() {
    throw new Error("ProxyConfig subclasses must implement toRequestDict().");
  }

  get preventKeepingConnectionsAlive() {
    return false;
  }

  get retriesWhenBlocked() {
    return 0;
  }
}

export class GenericProxyConfig extends ProxyConfig {
  constructor({ httpUrl = null, httpsUrl = null } = {}) {
    super();

    if (!httpUrl && !httpsUrl) {
      throw new InvalidProxyConfig(
        "GenericProxyConfig requires you to define at least one of the two: http or https",
      );
    }

    this.httpUrl = httpUrl;
    this.httpsUrl = httpsUrl;
  }

  toRequestDict() {
    return {
      http: this.httpUrl ?? this.httpsUrl,
      https: this.httpsUrl ?? this.httpUrl,
    };
  }
}

export class WebshareProxyConfig extends GenericProxyConfig {
  static DEFAULT_DOMAIN_NAME = "p.webshare.io";

  static DEFAULT_PORT = 80;

  constructor({
    proxyUsername,
    proxyPassword,
    filterIpLocations = [],
    retriesWhenBlocked = 10,
    domainName = WebshareProxyConfig.DEFAULT_DOMAIN_NAME,
    proxyPort = WebshareProxyConfig.DEFAULT_PORT,
  }) {
    const locationCodes = filterIpLocations
      .map((locationCode) => `-${locationCode.toUpperCase()}`)
      .join("");
    const url = `http://${proxyUsername}${locationCodes}-rotate:${proxyPassword}@${domainName}:${proxyPort}/`;

    super({
      httpUrl: url,
      httpsUrl: url,
    });

    this.proxyUsername = proxyUsername;
    this.proxyPassword = proxyPassword;
    this.domainName = domainName;
    this.proxyPort = proxyPort;
    this.filterIpLocations = filterIpLocations;
    this._retriesWhenBlocked = retriesWhenBlocked;
  }

  get preventKeepingConnectionsAlive() {
    return true;
  }

  get retriesWhenBlocked() {
    return this._retriesWhenBlocked;
  }
}