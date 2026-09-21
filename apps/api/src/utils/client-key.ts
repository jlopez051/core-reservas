import { isIPv4, isIPv6 } from "node:net";

/** Bucket used when Express could not determine an address at all. */
export const UNKNOWN_CLIENT_KEY = "unknown";

/**
 * Expands an IPv6 literal into its 8 hextets (numbers 0..0xffff), or `null`
 * if it is not a well-formed IPv6 address. Handles `::` compression and an
 * embedded IPv4 tail (`::ffff:1.2.3.4`). Zone ids (`fe80::1%en0`) must be
 * stripped by the caller.
 */
function expandIpv6(address: string): number[] | null {
  if (!isIPv6(address)) {
    return null;
  }
  let text = address;
  const lastColon = text.lastIndexOf(":");
  const tail = text.slice(lastColon + 1);
  if (tail.includes(".")) {
    const octets = tail.split(".").map(Number);
    const high = (octets[0] << 8) | octets[1];
    const low = (octets[2] << 8) | octets[3];
    text = `${text.slice(0, lastColon + 1)}${high.toString(16)}:${low.toString(16)}`;
  }
  const [head, rest] = text.split("::");
  const headParts = head === "" ? [] : head.split(":");
  const restParts = rest === undefined || rest === "" ? [] : rest.split(":");
  const missing = rest === undefined ? 0 : 8 - headParts.length - restParts.length;
  const parts = [...headParts, ...Array<string>(Math.max(0, missing)).fill("0"), ...restParts];
  if (parts.length !== 8) {
    return null;
  }
  return parts.map((part) => parseInt(part, 16));
}

/**
 * Turns the address Express computed for a request (`req.ip`) into the key the
 * in-memory rate limiters count against (finding S-1).
 *
 * - IPv4 -> as is.
 * - IPv4-mapped IPv6 (`::ffff:1.2.3.4`, what Node reports for an IPv4 client on
 *   a dual-stack socket) -> the IPv4, so the same client is ONE key however the
 *   socket presents it.
 * - Any other IPv6 -> its `/64` prefix. An ISP hands a customer at least a whole
 *   `/64`; keying on the full 128 bits would let one machine mint 2^64 "IPs" and
 *   evade the limit. Trade-off: everyone sharing a `/64` (rare; some campus/mobile
 *   NAT66 setups) shares a bucket.
 * - Missing/unparseable -> {@link UNKNOWN_CLIENT_KEY}.
 *
 * Pure: the mapping is the whole "key" decision; what `req.ip` MEANS (socket vs
 * `X-Forwarded-For`) is decided only by `app.set("trust proxy", ...)`.
 *
 * @param ip - `req.ip`.
 * @returns A stable, bounded-length key.
 */
export function clientKeyFromIp(ip: string | undefined): string {
  if (ip === undefined || ip.length === 0) {
    return UNKNOWN_CLIENT_KEY;
  }
  const withoutZone = ip.split("%")[0];
  if (isIPv4(withoutZone)) {
    return withoutZone;
  }
  const hextets = expandIpv6(withoutZone);
  if (hextets === null) {
    return UNKNOWN_CLIENT_KEY;
  }
  const isV4Mapped = hextets.slice(0, 5).every((h) => h === 0) && hextets[5] === 0xffff;
  if (isV4Mapped) {
    return `${hextets[6] >> 8}.${hextets[6] & 0xff}.${hextets[7] >> 8}.${hextets[7] & 0xff}`;
  }
  return `v6/${hextets
    .slice(0, 4)
    .map((h) => h.toString(16))
    .join(":")}`;
}
