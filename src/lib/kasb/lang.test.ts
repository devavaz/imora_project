import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * The toggle is the whole of the product's language policy: pages are English,
 * and the job map and majors board are where a reader may ask for Uzbek
 * instead. So the property worth pinning is not the default on its own but
 * that *both* settings survive a round trip — the reader who opts out of the
 * default is the only one this control exists for, and the read used to match
 * `"en"` explicitly and treat everything else as the default. That was correct
 * only while the default happened to be `"uz"`.
 *
 * The module holds its cache at module scope and the config runs the node
 * environment, so each case stands up a fresh `localStorage` and re-imports.
 */
function installStorage(seed?: string) {
  const data = new Map<string, string>();
  if (seed !== undefined) data.set("imora.kasb.lang", seed);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  });
  vi.stubGlobal("window", {
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  return data;
}

async function load() {
  vi.resetModules();
  return import("./lang");
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the job/majors language preference", () => {
  it("defaults to English, on the client and on the server", async () => {
    installStorage();
    const lang = await load();
    expect(lang.getSnapshot()).toBe("en");
    expect(lang.getServerSnapshot()).toBe("en");
  });

  it("returns Uzbek to the reader who chose it", async () => {
    const data = installStorage();
    const lang = await load();
    lang.setLang("uz");
    expect(lang.getSnapshot()).toBe("uz");
    expect(data.get("imora.kasb.lang")).toBe("uz");
  });

  it("round-trips back to English", async () => {
    installStorage();
    const lang = await load();
    lang.setLang("uz");
    lang.setLang("en");
    expect(lang.getSnapshot()).toBe("en");
  });

  it("reads a choice made on an earlier visit", async () => {
    installStorage("uz");
    const lang = await load();
    expect(lang.getSnapshot()).toBe("uz");
  });

  it("falls back to the default on a value it does not recognise", async () => {
    installStorage("ru");
    const lang = await load();
    expect(lang.getSnapshot()).toBe("en");
  });

  it("falls back to the default when storage is unreadable", async () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new DOMException("SecurityError");
      },
      setItem: () => {
        throw new DOMException("SecurityError");
      },
      removeItem: () => {},
    });
    vi.stubGlobal("window", {
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    const lang = await load();
    expect(lang.getSnapshot()).toBe("en");
    // A private window still has to be able to switch, for this session.
    lang.setLang("uz");
    expect(lang.getSnapshot()).toBe("uz");
  });
});
