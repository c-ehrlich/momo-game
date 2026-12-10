/**
 * The photos she takes, kept between visits, per save slot. In the browser they live in IndexedDB
 * (localStorage is too small for pictures and only holds strings); `PhotoStore` is the seam where a
 * native build can put files on disk instead without the game noticing.
 *
 * Each photo is three records: its metadata (listed without touching any pixels), a thumbnail for
 * the album grid and the roll, and the full picture for the big view and sharing. Pixels are stored
 * as bytes, not `Blob`s: WebKit hands back disk-backed blobs from IndexedDB whose object URLs can
 * fail later ("WebKitBlobResource error 1"), while a blob made from bytes in memory always works.
 *
 * When IndexedDB is missing or won't open (private mode, blocked storage), photos are kept in memory
 * for this visit, like before.
 */

export interface PhotoMeta {
  /** Unique everywhere (so photos could one day sync between devices). */
  id: string;
  slot: number;
  /** When it was taken (ms since epoch). */
  taken: number;
  /** The level she was in. */
  level: string;
  /** Size of the full picture, in pixels. */
  w: number;
  h: number;
  /** Photo wishes it ticked off (`${world}.${id}`): their stickers go on the print. */
  caught: string[];
}

export interface PhotoStore {
  add(meta: PhotoMeta, full: Blob, thumb: Blob): Promise<void>;
  /** A slot's photos, oldest first, without their pixels. */
  list(slot: number): Promise<PhotoMeta[]>;
  full(id: string): Promise<Blob | undefined>;
  thumb(id: string): Promise<Blob | undefined>;
  remove(ids: readonly string[]): Promise<void>;
  /** Forget every photo of a slot (it was erased or started over). */
  clearSlot(slot: number): Promise<void>;
}

const DB = "momo.photos";
const META = "meta";
const FULL = "full";
const THUMB = "thumb";

interface Pixels {
  type: string;
  data: ArrayBuffer;
}

const req = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, fail) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });

const done = (tx: IDBTransaction) =>
  new Promise<void>((ok, fail) => {
    tx.oncomplete = () => ok();
    tx.onerror = tx.onabort = () => fail(tx.error);
  });

class IdbPhotos implements PhotoStore {
  constructor(private db: IDBDatabase) {}

  async add(meta: PhotoMeta, full: Blob, thumb: Blob) {
    // Read the bytes first: a transaction closes when it waits on anything but its own requests.
    const [f, t] = await Promise.all([pixels(full), pixels(thumb)]);
    const tx = this.db.transaction([META, FULL, THUMB], "readwrite");
    tx.objectStore(META).put(meta);
    tx.objectStore(FULL).put(f, meta.id);
    tx.objectStore(THUMB).put(t, meta.id);
    await done(tx);
  }

  async list(slot: number) {
    const tx = this.db.transaction(META, "readonly");
    const all = await req(tx.objectStore(META).index("slot").getAll(slot) as IDBRequest<PhotoMeta[]>);
    return all.sort((a, b) => a.taken - b.taken);
  }

  full(id: string) {
    return this.blob(FULL, id);
  }

  thumb(id: string) {
    return this.blob(THUMB, id);
  }

  async remove(ids: readonly string[]) {
    if (!ids.length) return;
    const tx = this.db.transaction([META, FULL, THUMB], "readwrite");
    for (const id of ids) for (const s of [META, FULL, THUMB]) tx.objectStore(s).delete(id);
    await done(tx);
  }

  async clearSlot(slot: number) {
    const tx = this.db.transaction([META, FULL, THUMB], "readwrite");
    const ids = await req(tx.objectStore(META).index("slot").getAllKeys(slot));
    for (const id of ids) for (const s of [META, FULL, THUMB]) tx.objectStore(s).delete(id);
    await done(tx);
  }

  private async blob(store: string, id: string) {
    const tx = this.db.transaction(store, "readonly");
    const p = (await req(tx.objectStore(store).get(id))) as Pixels | undefined;
    return p ? new Blob([p.data], { type: p.type }) : undefined;
  }
}

/** For this visit only, when there's no IndexedDB. */
class MemoryPhotos implements PhotoStore {
  private metas = new Map<string, PhotoMeta>();
  private fulls = new Map<string, Blob>();
  private thumbs = new Map<string, Blob>();

  add(meta: PhotoMeta, full: Blob, thumb: Blob) {
    this.metas.set(meta.id, meta);
    this.fulls.set(meta.id, full);
    this.thumbs.set(meta.id, thumb);
    return Promise.resolve();
  }

  list(slot: number) {
    return Promise.resolve([...this.metas.values()].filter((m) => m.slot === slot).sort((a, b) => a.taken - b.taken));
  }

  full(id: string) {
    return Promise.resolve(this.fulls.get(id));
  }

  thumb(id: string) {
    return Promise.resolve(this.thumbs.get(id));
  }

  remove(ids: readonly string[]) {
    for (const id of ids) {
      this.metas.delete(id);
      this.fulls.delete(id);
      this.thumbs.delete(id);
    }
    return Promise.resolve();
  }

  async clearSlot(slot: number) {
    await this.remove([...this.metas.values()].filter((m) => m.slot === slot).map((m) => m.id));
  }
}

async function pixels(b: Blob): Promise<Pixels> {
  return { type: b.type, data: await b.arrayBuffer() };
}

function open(): Promise<PhotoStore> {
  return new Promise((ok) => {
    const fallback = () => ok(new MemoryPhotos());
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        db.createObjectStore(META, { keyPath: "id" }).createIndex("slot", "slot");
        db.createObjectStore(FULL);
        db.createObjectStore(THUMB);
      };
      r.onsuccess = () => ok(new IdbPhotos(r.result));
      r.onerror = fallback;
      r.onblocked = fallback;
    } catch {
      fallback();
    }
  });
}

let backend: Promise<PhotoStore> | null = null;
const store = () => (backend ??= open());

/**
 * The game's photo store. Calls run in the order they're made (they all wait on the same open, and
 * IndexedDB runs overlapping transactions in the order they were created), so a list right after a
 * clear sees the clear.
 */
export const photos: PhotoStore = {
  add: async (m, f, t) => (await store()).add(m, f, t),
  list: async (slot) => (await store()).list(slot),
  full: async (id) => (await store()).full(id),
  thumb: async (id) => (await store()).thumb(id),
  remove: async (ids) => (await store()).remove(ids),
  clearSlot: async (slot) => (await store()).clearSlot(slot),
};

let askedToKeep = false;

/**
 * Ask the browser not to evict this site's storage (once per visit, after something worth keeping
 * was saved). Safari otherwise wipes a site's storage after a week without a visit, unless it was
 * added to the home screen; Chrome and Safari decide quietly, Firefox asks.
 */
export function keepStorage() {
  if (askedToKeep) return;
  askedToKeep = true;
  const s = navigator.storage;
  if (!s?.persist) return;
  void s
    .persisted()
    .then((yes) => (yes ? true : s.persist()))
    .catch(() => false);
}
