import { beforeEach, describe, expect, it } from "vitest";

import {
  FOUNDER_DRAFT_STORAGE_KEY,
  FOUNDER_DRAFT_TTL_MS,
  clearFounderDraft,
  isFounderDraftFresh,
  readFounderDraft,
  writeFounderDraft,
} from "../../../src/lib/founder-draft.js";
import { DISABLED_FOUNDER_CONFIG } from "../../../src/lib/founder.js";
import { makeMockFounderConfig } from "../../helpers/founder-fixtures.js";

const CONFIG = makeMockFounderConfig({ enabled: true });

const makeStorage = (initial: Record<string, string> = {}): Storage => {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => {
      map.delete(key);
    },
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
};

const INPUT = { cadence: "one_time", amountCents: 2500, preference: null } as const;
const NOW = 1_770_000_000_000;

describe("founder draft", () => {
  let storage: Storage;

  beforeEach(() => {
    window.sessionStorage.clear();
    storage = makeStorage();
  });

  describe("write then read", () => {
    it("round-trips a draft with the savedAt timestamp", () => {
      writeFounderDraft(INPUT, storage, NOW);

      expect(readFounderDraft(CONFIG, storage, NOW + 1000)).toEqual({
        ...INPUT,
        savedAt: NOW,
      });
    });

    it("round-trips a preference including Other text", () => {
      writeFounderDraft(
        { cadence: "monthly", amountCents: 500, preference: { option: "other", otherText: "More live sessions" } },
        storage,
        NOW,
      );

      expect(readFounderDraft(CONFIG, storage, NOW)).toEqual({
        cadence: "monthly",
        amountCents: 500,
        preference: { option: "other", otherText: "More live sessions" },
        savedAt: NOW,
      });
    });

    it("uses window.sessionStorage by default, while an explicit null storage persists nothing", () => {
      writeFounderDraft(INPUT, null, NOW);

      // Passing null storage means "nowhere to persist": nothing is written.
      expect(window.sessionStorage.getItem(FOUNDER_DRAFT_STORAGE_KEY)).toBeNull();

      writeFounderDraft(INPUT, undefined, NOW);
      expect(window.sessionStorage.getItem(FOUNDER_DRAFT_STORAGE_KEY)).not.toBeNull();
      expect(readFounderDraft(CONFIG, undefined, NOW)).toEqual({ ...INPUT, savedAt: NOW });
    });
  });

  describe("expiry", () => {
    it("reads a draft saved within the thirty-minute window", () => {
      writeFounderDraft(INPUT, storage, NOW);

      expect(readFounderDraft(CONFIG, storage, NOW + FOUNDER_DRAFT_TTL_MS - 1)).not.toBeNull();
    });

    it("returns null for a draft older than thirty minutes", () => {
      writeFounderDraft(INPUT, storage, NOW);

      expect(readFounderDraft(CONFIG, storage, NOW + FOUNDER_DRAFT_TTL_MS)).toBeNull();
    });

    it("isFounderDraftFresh states the window directly", () => {
      expect(isFounderDraftFresh(NOW, NOW + FOUNDER_DRAFT_TTL_MS - 1)).toBe(true);
      expect(isFounderDraftFresh(NOW, NOW + FOUNDER_DRAFT_TTL_MS)).toBe(false);
    });
  });

  describe("validation against the live config", () => {
    it("refuses an amount below the configured floor", () => {
      writeFounderDraft({ ...INPUT, amountCents: 99 }, storage, NOW);

      expect(readFounderDraft(CONFIG, storage, NOW)).toBeNull();
    });

    it("refuses an amount above the configured ceiling", () => {
      writeFounderDraft({ ...INPUT, amountCents: CONFIG.maxAmountCents + 1 }, storage, NOW);

      expect(readFounderDraft(CONFIG, storage, NOW)).toBeNull();
    });

    it("refuses a cadence the config does not offer", () => {
      storage.setItem(
        FOUNDER_DRAFT_STORAGE_KEY,
        JSON.stringify({ ...INPUT, cadence: "weekly", savedAt: NOW }),
      );

      expect(readFounderDraft(CONFIG, storage, NOW)).toBeNull();
    });

    it("refuses a preference key the config no longer offers", () => {
      storage.setItem(
        FOUNDER_DRAFT_STORAGE_KEY,
        JSON.stringify({
          ...INPUT,
          preference: { option: "retired_option", otherText: null },
          savedAt: NOW,
        }),
      );

      expect(readFounderDraft(CONFIG, storage, NOW)).toBeNull();
    });

    it("refuses an Other preference whose text is blank", () => {
      storage.setItem(
        FOUNDER_DRAFT_STORAGE_KEY,
        JSON.stringify({ ...INPUT, preference: { option: "other", otherText: "   " }, savedAt: NOW }),
      );

      expect(readFounderDraft(CONFIG, storage, NOW)).toBeNull();
    });

    it("refuses a draft written under bounds the live config has since tightened", () => {
      const wider = makeMockFounderConfig({ enabled: true, maxAmountCents: CONFIG.maxAmountCents * 2 });
      writeFounderDraft({ ...INPUT, amountCents: CONFIG.maxAmountCents + 5000 }, storage, NOW);

      expect(readFounderDraft(wider, storage, NOW)).not.toBeNull();
      expect(readFounderDraft(CONFIG, storage, NOW)).toBeNull();
    });
  });

  describe("unreadable or unavailable storage", () => {
    it("returns null when nothing is stored", () => {
      expect(readFounderDraft(CONFIG, storage, NOW)).toBeNull();
    });

    it("returns null when storage is unavailable (SSR)", () => {
      writeFounderDraft(INPUT, storage, NOW);

      expect(readFounderDraft(CONFIG, null, NOW)).toBeNull();
      expect(() => writeFounderDraft(INPUT, null, NOW)).not.toThrow();
      expect(() => clearFounderDraft(null)).not.toThrow();
    });

    it("returns null for malformed JSON", () => {
      storage.setItem(FOUNDER_DRAFT_STORAGE_KEY, "{not json");

      expect(readFounderDraft(CONFIG, storage, NOW)).toBeNull();
    });

    it("returns null for JSON of the wrong shape", () => {
      storage.setItem(FOUNDER_DRAFT_STORAGE_KEY, JSON.stringify({ hello: "world" }));

      expect(readFounderDraft(CONFIG, storage, NOW)).toBeNull();
    });

    it("returns null when getItem throws", () => {
      const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => {}, removeItem: () => {} };

      expect(readFounderDraft(CONFIG, broken, NOW)).toBeNull();
    });

    it("swallows a setItem quota error", () => {
      const broken = {
        getItem: () => null,
        setItem: () => { throw new Error("QuotaExceededError"); },
        removeItem: () => {},
      };

      expect(() => writeFounderDraft(INPUT, broken, NOW)).not.toThrow();
    });

    it("swallows a removeItem error", () => {
      const broken = { getItem: () => null, setItem: () => {}, removeItem: () => { throw new Error("blocked"); } };

      expect(() => clearFounderDraft(broken)).not.toThrow();
    });

    it("treats a browser that forbids sessionStorage access as having no storage at all", () => {
      // A sandboxed frame or a strict privacy setting: reading the property itself throws a
      // SecurityError, before any method is reached.
      const descriptor = Object.getOwnPropertyDescriptor(window, "sessionStorage");
      Object.defineProperty(window, "sessionStorage", {
        configurable: true,
        get: () => {
          throw new DOMException("Access is denied for this document", "SecurityError");
        },
      });

      try {
        expect(() => readFounderDraft(CONFIG)).not.toThrow();
        expect(readFounderDraft(CONFIG)).toBeNull();
        expect(() => writeFounderDraft(INPUT)).not.toThrow();
        expect(() => clearFounderDraft()).not.toThrow();
      } finally {
        if (descriptor !== undefined) Object.defineProperty(window, "sessionStorage", descriptor);
      }
    });
  });

  describe("clear", () => {
    it("removes only the draft key", () => {
      storage.setItem("other-key", "keep");
      writeFounderDraft(INPUT, storage, NOW);

      clearFounderDraft(storage);

      expect(readFounderDraft(CONFIG, storage, NOW)).toBeNull();
      expect(storage.getItem("other-key")).toBe("keep");
    });
  });

  describe("the disabled fallback config", () => {
    it("still validates with the shared bounds so a stale draft never renders into an off page", () => {
      expect(DISABLED_FOUNDER_CONFIG.enabled).toBe(false);
      writeFounderDraft(INPUT, storage, NOW);

      expect(readFounderDraft(DISABLED_FOUNDER_CONFIG, storage, NOW)).toEqual({ ...INPUT, savedAt: NOW });
    });
  });
});
