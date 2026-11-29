import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase, ref, onValue, set as fbSet, update as fbUpdate, remove as fbRemove, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig } from "./config.js";

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

export const TS = serverTimestamp();

let offset = 0;
onValue(ref(db, ".info/serverTimeOffset"), (s) => { offset = s.val() || 0; });
export const serverNow = () => Date.now() + offset;

export function on(path, cb) {
  return onValue(ref(db, path), (s) => cb(s.val()));
}
export const set = (path, value) => fbSet(ref(db, path), value);
export const update = (path, obj) => fbUpdate(ref(db, path), obj);
export const remove = (path) => fbRemove(ref(db, path));
