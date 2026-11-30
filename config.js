// ====== EDIT THESE ======

// Name shown at the top of the site.
export const CRAWL_NAME = "12 Pubs of Xmas";

// Admin page PIN, stored scrambled (SHA-256 hash) so it can't be read from this file.
// To change it, see "Changing the admin PIN" in README.md.
export const ADMIN_PIN_HASH = "5d4ded943368a25cdc1b509c87489fb29bfa8dbcacee6818eeabb42b1ed65b32";

// Paste your Firebase web config here (Firebase console → Project settings → Your apps → Web app).
export const firebaseConfig = {
  apiKey: "AIzaSyAx16i7DQNZV9Bz_laUVKT9hGxdV_tK1Og",
  authDomain: "pubsofxmas-9461b.firebaseapp.com",
  databaseURL: "https://pubsofxmas-9461b-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "pubsofxmas-9461b",
  storageBucket: "pubsofxmas-9461b.firebasestorage.app",
  messagingSenderId: "693193581665",
  appId: "1:693193581665:web:380969363e8e2b4845f620",
};

// Points every player starts the night with.
export const STARTING_POINTS = 10000;

// Witness challenges: each person can judge at most this many people per pub.
export const WITNESS_MAX_PER_PUB = 2;

// All-night rules (challenges set to "No witness required"): anyone can penalise a rule-breaker at any time.
export const PENALTY_POINTS = 500;        // deducted per penalty
export const PENALTY_IN_A_ROW = 3;        // a player can give this many penalties in a row...
export const PENALTY_COOLDOWN_MIN = 10;   // ...then must wait this many minutes before the next
export const PENALTY_SAME_RULE_MIN = 5;   // the same person can't be penalised for the same rule again within this many minutes (stops pile-ons)

// The real pubs, in planned order. Guests only ever see "Pub 1", "Pub 2"...
// The admin page picks from this list when you arrive, and the final quiz uses these names.
export const PUB_LIST = [
  "The Hero of Waterloo",
  "Harbour View",
  "The Lord Nelson",
  "Hotel Palisade",
  "Harts Pub",
  "The Australian Heritage Hotel",
  "The Glenmore",
  "Endeavour Tap Rooms",
  "Fortune of War",
  "Orient Hotel",
  "The Observer Hotel",
  "The Mercantile",
];

// Starting list of pubs. You can also edit names and challenges live from the admin page.
// type: "challenge" or "quiz". For quiz pubs, round = which round in questions.js.
// witness (challenge pubs): "complete" = witnesses tick off completions (+500), "fail" = witnesses catch failures (−500),
//   "none" = no witness: an all-night rule, and anyone can penalise rule-breakers from the Penalties tab.
export const DEFAULT_PUBS = [
  { name: "Pub 1",  type: "challenge", witness: "complete", challenge: "Challenge for pub 1 goes here." },
  { name: "Pub 2",  type: "challenge", witness: "complete", challenge: "Challenge for pub 2 goes here." },
  { name: "Pub 3",  type: "challenge", witness: "complete", challenge: "Challenge for pub 3 goes here." },
  { name: "Pub 4",  type: "challenge", witness: "complete", challenge: "Challenge for pub 4 goes here." },
  { name: "Pub 5",  type: "quiz", round: 1, challenge: "Ireland quiz! 20 questions will pop up on your phone — the faster you get it right, the more points you score." },
  { name: "Pub 6",  type: "challenge", witness: "complete", challenge: "Challenge for pub 6 goes here." },
  { name: "Pub 7",  type: "challenge", witness: "complete", challenge: "Challenge for pub 7 goes here." },
  { name: "Pub 8",  type: "challenge", witness: "complete", challenge: "Challenge for pub 8 goes here." },
  { name: "Pub 9",  type: "challenge", witness: "complete", challenge: "Challenge for pub 9 goes here." },
  { name: "Pub 10", type: "challenge", witness: "complete", challenge: "Challenge for pub 10 goes here." },
  { name: "Pub 11", type: "challenge", witness: "complete", challenge: "Challenge for pub 11 goes here." },
  { name: "Pub 12", type: "quiz", round: 2, challenge: "Final quiz! Put every pub from today in the right order. 500 points for each one in the right spot, plus a 1,000 bonus for a perfect order." },
];
