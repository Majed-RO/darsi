import { describe, expect, it, vi } from "vitest";

import { protectStorage } from "./persistent-storage";

/** A browser's storage manager that answers `persisted()` and `persist()` as given. */
function storageManager(persisted: boolean, persist: boolean) {
  return {
    persisted: vi.fn(() => Promise.resolve(persisted)),
    persist: vi.fn(() => Promise.resolve(persist)),
  };
}

describe("protectStorage", () => {
  it("asks for persistent storage and reports that the browser agreed", async () => {
    const storage = storageManager(false, true);

    expect(await protectStorage(storage as unknown as StorageManager)).toBe(
      "persistent",
    );
    expect(storage.persist).toHaveBeenCalledOnce();
  });

  it("reports that the data may be cleared when the browser refuses", async () => {
    const storage = storageManager(false, false);

    expect(await protectStorage(storage as unknown as StorageManager)).toBe(
      "may-be-cleared",
    );
  });

  it("doesn't ask again once storage is persistent", async () => {
    const storage = storageManager(true, false);

    expect(await protectStorage(storage as unknown as StorageManager)).toBe(
      "persistent",
    );
    expect(storage.persist).not.toHaveBeenCalled();
  });

  it("reports a browser that can't tell", async () => {
    expect(await protectStorage(undefined)).toBe("unsupported");
    expect(await protectStorage({} as StorageManager)).toBe("unsupported");
  });
});
