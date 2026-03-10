import test from "node:test";
import assert from "node:assert/strict";

import { GenericProxyConfig, InvalidProxyConfig, WebshareProxyConfig } from "../src/index.js";

test("generic proxy config maps request URLs", () => {
  assert.deepEqual(
    new GenericProxyConfig({
      httpUrl: "http://myproxy.com",
      httpsUrl: "https://myproxy.com",
    }).toRequestDict(),
    {
      http: "http://myproxy.com",
      https: "https://myproxy.com",
    },
  );

  assert.deepEqual(
    new GenericProxyConfig({
      httpUrl: "http://myproxy.com",
    }).toRequestDict(),
    {
      http: "http://myproxy.com",
      https: "http://myproxy.com",
    },
  );

  assert.deepEqual(
    new GenericProxyConfig({
      httpsUrl: "https://myproxy.com",
    }).toRequestDict(),
    {
      http: "https://myproxy.com",
      https: "https://myproxy.com",
    },
  );

  assert.throws(() => new GenericProxyConfig(), InvalidProxyConfig);
});

test("webshare proxy config builds rotating residential URLs", () => {
  assert.deepEqual(
    new WebshareProxyConfig({
      proxyUsername: "user",
      proxyPassword: "password",
    }).toRequestDict(),
    {
      http: "http://user-rotate:password@p.webshare.io:80/",
      https: "http://user-rotate:password@p.webshare.io:80/",
    },
  );

  assert.deepEqual(
    new WebshareProxyConfig({
      proxyUsername: "user",
      proxyPassword: "password",
      filterIpLocations: ["us"],
    }).toRequestDict(),
    {
      http: "http://user-US-rotate:password@p.webshare.io:80/",
      https: "http://user-US-rotate:password@p.webshare.io:80/",
    },
  );

  assert.deepEqual(
    new WebshareProxyConfig({
      proxyUsername: "user",
      proxyPassword: "password",
      filterIpLocations: ["de", "us"],
    }).toRequestDict(),
    {
      http: "http://user-DE-US-rotate:password@p.webshare.io:80/",
      https: "http://user-DE-US-rotate:password@p.webshare.io:80/",
    },
  );
});