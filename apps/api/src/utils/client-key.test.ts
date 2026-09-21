import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clientKeyFromIp, UNKNOWN_CLIENT_KEY } from "./client-key";

describe("clientKeyFromIp", () => {
  it("keeps an IPv4 address as is", () => {
    assert.equal(clientKeyFromIp("203.0.113.7"), "203.0.113.7");
  });

  it("collapses IPv4-mapped IPv6 to the IPv4 (dual-stack sockets report ::ffff:a.b.c.d)", () => {
    assert.equal(clientKeyFromIp("::ffff:203.0.113.7"), "203.0.113.7");
    assert.equal(clientKeyFromIp("::FFFF:203.0.113.7"), "203.0.113.7");
    // Hex form of the same mapped address.
    assert.equal(clientKeyFromIp("::ffff:cb00:7107"), "203.0.113.7");
  });

  it("collapses IPv6 to its /64 so one host cannot mint 2^64 keys", () => {
    const a = clientKeyFromIp("2001:db8:1:2:aaaa:bbbb:cccc:dddd");
    const b = clientKeyFromIp("2001:db8:1:2:1:2:3:4");
    assert.equal(a, b);
    assert.equal(a, "v6/2001:db8:1:2");
  });

  it("separates different /64 prefixes", () => {
    assert.notEqual(clientKeyFromIp("2001:db8:1:2::1"), clientKeyFromIp("2001:db8:1:3::1"));
  });

  it("handles :: compression and loopback", () => {
    assert.equal(clientKeyFromIp("::1"), "v6/0:0:0:0");
    assert.equal(clientKeyFromIp("2001:db8::1"), "v6/2001:db8:0:0");
  });

  it("strips a zone id", () => {
    assert.equal(clientKeyFromIp("fe80::1%en0"), "v6/fe80:0:0:0");
  });

  it("falls back to a single bounded bucket for missing or garbage input", () => {
    assert.equal(clientKeyFromIp(undefined), UNKNOWN_CLIENT_KEY);
    assert.equal(clientKeyFromIp(""), UNKNOWN_CLIENT_KEY);
    assert.equal(clientKeyFromIp("not-an-ip"), UNKNOWN_CLIENT_KEY);
    assert.equal(clientKeyFromIp("1.2.3.4, 5.6.7.8"), UNKNOWN_CLIENT_KEY);
  });
});
