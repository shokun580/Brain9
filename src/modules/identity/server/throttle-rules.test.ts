import { describe, expect, it } from "vitest";
import {
  consumeThrottleState,
  hashThrottleKey,
  nextThrottleState,
  refundThrottleState,
  THROTTLE_RULES,
  throttleDecision,
  type ThrottleRule,
  type ThrottleState,
} from "./throttle-rules";

const T0 = new Date("2026-12-04T07:00:00.000Z");
const MIN = 60 * 1000;
const at = (ms: number) => new Date(T0.getTime() + ms);

const FIXED: ThrottleRule = THROTTLE_RULES.LOGIN_PHONE; // 5 per 15 min, blocked 15 min
const REST: ThrottleRule = THROTTLE_RULES.SIGNUP_IP; // 5 per 60 min, blocked rest of window

/** Applies `hits` hits, all at the given times, starting from no row. */
function hitAt(rule: ThrottleRule, times: Date[], start: ThrottleState | null = null) {
  let state = start;
  let last: ReturnType<typeof nextThrottleState> | undefined;
  for (const time of times) {
    last = nextThrottleState(state, rule, time);
    state = last.state;
  }
  if (!last) throw new Error("no hits");
  return last;
}

describe("THROTTLE_RULES", () => {
  it("holds the limits decided by the lead", () => {
    expect(THROTTLE_RULES).toEqual({
      LOGIN_PHONE: { limit: 5, windowMs: 15 * MIN, block: { kind: "fixed", ms: 15 * MIN } },
      LOGIN_USERNAME: { limit: 5, windowMs: 15 * MIN, block: { kind: "fixed", ms: 15 * MIN } },
      LOGIN_IP: { limit: 20, windowMs: 15 * MIN, block: { kind: "fixed", ms: 15 * MIN } },
      SIGNUP_CHECK_IP: { limit: 20, windowMs: 15 * MIN, block: { kind: "fixed", ms: 15 * MIN } },
      SIGNUP_IP: { limit: 5, windowMs: 60 * MIN, block: { kind: "restOfWindow" } },
      PIN_RESET_IP: { limit: 5, windowMs: 60 * MIN, block: { kind: "restOfWindow" } },
    });
  });
});

describe("hashThrottleKey", () => {
  it("is the SHA-256 hex of the key and never contains it", () => {
    const hash = hashThrottleKey("0812345678");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain("0812345678");
    expect(hashThrottleKey("0812345678")).toBe(hash);
    expect(hashThrottleKey("0812345679")).not.toBe(hash);
  });
});

describe("nextThrottleState", () => {
  it("first hit opens a window with a count of 1", () => {
    const result = nextThrottleState(null, FIXED, T0);
    expect(result).toEqual({
      state: { windowStartedAt: T0, count: 1, blockedUntil: null },
      allowed: true,
      retryAfterSeconds: 0,
    });
  });

  it("allows hits below the limit", () => {
    const result = hitAt(FIXED, [at(0), at(MIN), at(2 * MIN), at(3 * MIN)]);
    expect(result.allowed).toBe(true);
    expect(result.state.count).toBe(4);
    expect(result.state.windowStartedAt).toEqual(T0);
  });

  it("blocks on the hit that reaches the limit, for a fixed time from that hit", () => {
    const result = hitAt(FIXED, [at(0), at(MIN), at(2 * MIN), at(3 * MIN), at(4 * MIN)]);
    expect(result.allowed).toBe(false);
    expect(result.state.count).toBe(5);
    expect(result.state.blockedUntil).toEqual(at(4 * MIN + 15 * MIN));
    expect(result.retryAfterSeconds).toBe(15 * 60);
  });

  it("ends a rest-of-window block exactly at the end of the window and starts afresh", () => {
    const blocked = hitAt(REST, [at(0), at(MIN), at(2 * MIN), at(3 * MIN), at(4 * MIN)]);
    expect(blocked.state.blockedUntil).toEqual(at(60 * MIN));
    expect(nextThrottleState(blocked.state, REST, at(60 * MIN - 1)).allowed).toBe(false);
    const after = nextThrottleState(blocked.state, REST, at(60 * MIN));
    expect(after.allowed).toBe(true);
    expect(after.state).toEqual({ windowStartedAt: at(60 * MIN), count: 1, blockedUntil: null });
  });

  it("blocks for the rest of the window when the rule says so", () => {
    const result = hitAt(REST, [at(0), at(10 * MIN), at(20 * MIN), at(30 * MIN), at(40 * MIN)]);
    expect(result.allowed).toBe(false);
    expect(result.state.blockedUntil).toEqual(at(60 * MIN));
    expect(result.retryAfterSeconds).toBe(20 * 60);
  });

  it("restarts the count after the window has passed", () => {
    const result = hitAt(FIXED, [at(0), at(MIN), at(2 * MIN), at(3 * MIN), at(20 * MIN)]);
    expect(result.allowed).toBe(true);
    expect(result.state).toEqual({ windowStartedAt: at(20 * MIN), count: 1, blockedUntil: null });
  });

  it("treats a window that started exactly windowMs ago as over", () => {
    const four = hitAt(FIXED, [at(0), at(MIN), at(2 * MIN), at(3 * MIN)]);
    const result = nextThrottleState(four.state, FIXED, at(15 * MIN));
    expect(result.allowed).toBe(true);
    expect(result.state.count).toBe(1);
    expect(result.state.windowStartedAt).toEqual(at(15 * MIN));
  });

  it("still counts in the window one millisecond before it ends", () => {
    const four = hitAt(FIXED, [at(0), at(MIN), at(2 * MIN), at(3 * MIN)]);
    const result = nextThrottleState(four.state, FIXED, at(15 * MIN - 1));
    expect(result.allowed).toBe(false);
    expect(result.state.count).toBe(5);
  });

  it("leaves a blocked key unchanged before blocked_until", () => {
    const blocked = hitAt(FIXED, [at(0), at(0), at(0), at(0), at(0)]);
    const result = nextThrottleState(blocked.state, FIXED, at(10 * MIN));
    expect(result.allowed).toBe(false);
    expect(result.state).toEqual(blocked.state);
    expect(result.retryAfterSeconds).toBe(5 * 60);
  });

  it("still blocks one millisecond before blocked_until, rounding the wait up", () => {
    const blocked = hitAt(FIXED, [at(0), at(0), at(0), at(0), at(0)]);
    const result = nextThrottleState(blocked.state, FIXED, at(15 * MIN - 1));
    expect(result.allowed).toBe(false);
    expect(result.retryAfterSeconds).toBe(1);
  });

  it("starts afresh exactly at blocked_until", () => {
    const blocked = hitAt(FIXED, [at(0), at(0), at(0), at(0), at(0)]);
    const result = nextThrottleState(blocked.state, FIXED, at(15 * MIN));
    expect(result.allowed).toBe(true);
    expect(result.state).toEqual({ windowStartedAt: at(15 * MIN), count: 1, blockedUntil: null });
  });

  it("starts afresh after a block even if the fixed block ended inside the old window", () => {
    // A rule whose block is shorter than its window.
    const rule: ThrottleRule = { limit: 2, windowMs: 60 * MIN, block: { kind: "fixed", ms: MIN } };
    const blocked = hitAt(rule, [at(0), at(0)]);
    expect(blocked.state.blockedUntil).toEqual(at(MIN));
    const result = nextThrottleState(blocked.state, rule, at(2 * MIN));
    expect(result.allowed).toBe(true);
    expect(result.state.count).toBe(1);
  });

  it("uses the limit of each scope: 20 for LOGIN_IP", () => {
    const nineteen = hitAt(
      THROTTLE_RULES.LOGIN_IP,
      Array.from({ length: 19 }, () => T0),
    );
    expect(nineteen.allowed).toBe(true);
    expect(nextThrottleState(nineteen.state, THROTTLE_RULES.LOGIN_IP, T0).allowed).toBe(false);
  });
});

describe("throttleDecision", () => {
  it("allows a key with no row, or one that is not blocked", () => {
    expect(throttleDecision(null, T0)).toEqual({ allowed: true, retryAfterSeconds: 0 });
    expect(
      throttleDecision({ windowStartedAt: T0, count: 3, blockedUntil: null }, at(MIN)),
    ).toEqual({ allowed: true, retryAfterSeconds: 0 });
  });

  it("refuses until blocked_until and allows from that instant", () => {
    const state: ThrottleState = { windowStartedAt: T0, count: 5, blockedUntil: at(15 * MIN) };
    expect(throttleDecision(state, at(14 * MIN))).toEqual({
      allowed: false,
      retryAfterSeconds: 60,
    });
    expect(throttleDecision(state, at(15 * MIN))).toEqual({ allowed: true, retryAfterSeconds: 0 });
  });
});

describe("consumeThrottleState", () => {
  /** Consumes one hit per time, starting from no row; returns every answer. */
  function consumeAt(rule: ThrottleRule, times: Date[]) {
    let state: ThrottleState | null = null;
    return times.map((time) => {
      const result = consumeThrottleState(state, rule, time);
      state = result.state;
      return result;
    });
  }

  it("lets the first five attempts go on and refuses the sixth before any work", () => {
    const results = consumeAt(
      FIXED,
      Array.from({ length: 7 }, () => T0),
    );
    expect(results.map((result) => result.allowed)).toEqual([
      true,
      true,
      true,
      true,
      true,
      false,
      false,
    ]);
  });

  it("marks only the hit that blocked the key as blockedNow", () => {
    const results = consumeAt(
      FIXED,
      Array.from({ length: 7 }, () => T0),
    );
    expect(results.map((result) => result.blockedNow)).toEqual([
      false,
      false,
      false,
      false,
      true,
      false,
      false,
    ]);
    expect(results[4]?.state.blockedUntil).toEqual(at(15 * MIN));
  });

  it("answers a refused request with the wait, and leaves the block as it was", () => {
    const results = consumeAt(FIXED, [T0, T0, T0, T0, T0, at(10 * MIN)]);
    expect(results[5]).toMatchObject({
      allowed: false,
      retryAfterSeconds: 5 * 60,
      blockedNow: false,
    });
    expect(results[5]?.state.blockedUntil).toEqual(at(15 * MIN));
  });

  it("lets a request go on again once the block has ended", () => {
    const results = consumeAt(FIXED, [T0, T0, T0, T0, T0, at(15 * MIN)]);
    expect(results[5]).toMatchObject({ allowed: true, retryAfterSeconds: 0, blockedNow: false });
    expect(results[5]?.state.count).toBe(1);
  });

  it("uses the limit of each scope: 5 accounts per hour from one address", () => {
    const results = consumeAt(
      THROTTLE_RULES.SIGNUP_IP,
      Array.from({ length: 6 }, () => T0),
    );
    expect(results.filter((result) => result.allowed)).toHaveLength(5);
    expect(results[5]?.retryAfterSeconds).toBe(60 * 60);
  });
});

describe("refundThrottleState", () => {
  it("takes back one hit", () => {
    const state = { windowStartedAt: T0, count: 3, blockedUntil: null };
    expect(refundThrottleState(state, FIXED)).toEqual({ ...state, count: 2 });
  });

  it("lifts the block that this hit set", () => {
    const state = { windowStartedAt: T0, count: 5, blockedUntil: at(15 * MIN) };
    expect(refundThrottleState(state, FIXED)).toEqual({
      windowStartedAt: T0,
      count: 4,
      blockedUntil: null,
    });
  });

  it("leaves an empty counter as it is", () => {
    const state = { windowStartedAt: T0, count: 0, blockedUntil: null };
    expect(refundThrottleState(state, FIXED)).toBe(state);
  });
});
