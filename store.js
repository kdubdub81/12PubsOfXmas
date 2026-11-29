// Thin wrapper around the realtime database so the pages don't care which backend is used.
// Production uses Firebase. Adding ?fake to the URL loads a local test backend (only exists in the test harness).

const useFake = new URLSearchParams(location.search).has("fake");
const impl = useFake ? await import("./store-fake.js") : await import("./store-firebase.js");

export const TS = impl.TS;               // server timestamp placeholder
export const on = impl.on;               // on(path, cb) -> unsubscribe; cb(value|null)
export const set = impl.set;             // set(path, value)
export const update = impl.update;       // update(path, {relPath: value, ...})
export const remove = impl.remove;       // remove(path)
export const serverNow = impl.serverNow; // current time on the server clock (ms)
