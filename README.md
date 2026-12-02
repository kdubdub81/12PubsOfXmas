# 12 Pubs of Xmas

- `index.html` — what everyone opens. They tap their name, pick their partner, see each pub's challenge once it's unlocked, judge each other's challenges, answer quiz questions, and check the scoreboard.
- `admin.html` — your control panel (PIN protected). Unlock pubs, edit challenges, run the quiz, see scores.

## 1. Create the Firebase database (about 5 minutes, free)

1. Go to https://console.firebase.google.com and sign in with a Google account.
2. **Create a project** → give it a name (e.g. `pubcrawl`) → you can turn Google Analytics off → Create.
3. Left menu → **Build → Realtime Database** → **Create database** → pick a location (Singapore is closest to Sydney) → choose **Start in locked mode** → Enable.
4. On the database page, open the **Rules** tab, delete what's there, paste in everything from `database.rules.json`, and click **Publish**.
5. Click the ⚙️ gear (top left) → **Project settings** → scroll to **Your apps** → click the **</>** (Web) icon → give it a nickname → **Register app**. Don't turn on Firebase Hosting.
6. It shows a `firebaseConfig = { ... }` block. Copy those values into `config.js`, replacing the `PASTE_ME` lines. Check that `databaseURL` is included. If it's missing, copy the URL shown at the top of the Realtime Database page.

## 2. Edit `config.js`

- `CRAWL_NAME` — the title at the top of the site.
- `STARTING_POINTS` — everyone starts on this many points (10,000).
- `ADMIN_PIN_HASH` — the admin PIN, stored scrambled. See **Changing the admin PIN** below.
- `DEFAULT_PUBS` — pub names and challenges. You can also edit these from the admin page on the night.

Quiz questions are in `questions.js`.

## 3. Put it on GitHub Pages

1. The files go in the `12PubsOfXmas` repository (Public, so GitHub Pages is free).
2. Repo **Settings → Pages** → Source: *Deploy from a branch* → Branch: `main`, folder `/ (root)` → Save.
3. After a minute the site is at `https://kdubdub81.github.io/12PubsOfXmas/`.
   - Players: `https://kdubdub81.github.io/12PubsOfXmas/`
   - You: `https://kdubdub81.github.io/12PubsOfXmas/admin.html`

## 4. Before the night

1. Open the admin page, enter the PIN, and tap **Load the 12 pubs**.
2. Edit each pub's challenge. Pub 5 runs the Ireland quiz (all 20 questions) and Pub 12 runs the final **Name the Pubs** quiz. Change which pubs run them with **Edit → Type**.
3. Do a test run with a couple of phones, then go to **Players → Reset All**. This removes everyone and wipes all scores, verdicts, quiz progress and real pub names, and re-locks every pub. Your pub challenges and quiz setup are kept. (**Restore default pubs** is the small button underneath if you ever want the original placeholder pubs back.)

## On the night

- **First pub:** Players tab → type each person's name as they arrive and press **Add**. Once everyone is in, copy the link and send it to the group.
- **Guests:** open the link → tap their own name (the phone remembers it) → pick their partner, or **No partner :-(**. Picking a partner links both people, so the partner skips that step. You can also set or fix partners from the admin Players tab.
- **Setting challenges:** admin page → **Pubs** tab → **Edit** on a pub. Type the challenge and choose what people witness: **completions** (+500 each) or **failures** (−500 each).
- **Witnessing:** once a pub is unlocked, players open **Witness completions** (or **Witness failures**) under it and tap the person they saw. That one button gives +500 or −500, depending on how the challenge is set up.
  - Each person can only be judged once per pub. The first verdict counts.
  - You can't judge yourself or your partner.
  - Each person can judge at most 2 people per pub (`WITNESS_MAX_PER_PUB` in `config.js`). Undoing a verdict frees the slot.
  - Whoever gave a verdict can **undo** it. The admin can see and clear any verdict from the Pubs tab (▸ Verdicts).
- **All-night rules:** on a pub's **Edit** card, set *What do people witness?* to **No witness required**. Once that pub is unlocked the rule stays active all night, and you're the umpire: on the admin **Points** tab pick the rule, the amount (100 / 250 / 500 / 1,000) and tap **−** or **+** next to the person. Undo any call with ✕. Guests see every call on their Scoreboard tab under *Umpire's calls*. Change the amounts with `UMPIRE_AMOUNTS` in `config.js`.
- **Arrived at a pub:** Pubs tab → **Arrived — unlock**. Everyone's phone shows the challenge and marks it "You are here".
- **Editing quiz questions:** Quiz tab (with no round running) → **✏️ Edit questions**. Change any question or answer, tick the correct one, add, delete or reorder, then **Save questions**. Edits are stored in the database and survive **Reset All**; **Restore originals** goes back to `questions.js`.
- **Quiz:** Pubs tab → **Run quiz →** (or open the Quiz tab) → pick the seconds per question → **Start**. Phones switch to a "Quiz time" screen.
  - Tap **Ask question 1**. The answer is revealed automatically when the timer runs out (or as soon as everyone has answered). Keep the admin page open on your phone, as it does the scoring.
  - Everyone sees whether they were right, their points, who was fastest, and the leaderboard with ▲/▼ showing who moved up or down.
  - Tap **Next question →** and repeat. When the round is finished, tap **End quiz round**.
- **Real pub names:** when you tap **Arrived — unlock**, the admin page fills in the planned pub from `PUB_LIST` in `config.js`. Only the admin page shows it, and you can change it with the dropdown on the pub card. Guests only ever see "Pub 1", "Pub 2" and so on.
- **Removing a pub:** running behind? Tap **🗑 Remove** on a pub card you haven't reached yet. Its challenge is removed and the pubs after it move up a number (guests always see Pub 1, 2, 3… in order). Your list of real pubs isn't changed: when you tap **Arrived**, the site suggests the next pub on your route after the last one you visited, and you can pick any other from the dropdown. Cards for pubs that have been unlocked or scored, or that come before one that has, can't be removed.
- **Results:** after the last pub, scroll to the bottom of the admin Pubs tab and tap **🏆 Show results**. Every phone plays a podium: bronze, then silver, then gold with confetti, then the wooden spoon for last place, followed by the full standings. Scores are frozen when you press it (**Show again with latest scores** refreshes them; **Hide results** takes it down). Guests can replay it from the Scoreboard tab. **👀 Test the ending** plays it on the admin phone only (with sample names until there are enough real scores), so you can check it without anyone else seeing.
- **Final quiz (Pub 12):** Quiz tab → pick **Name the Pubs** → **Start** → choose a time limit → **Open answers**. Each phone gets the real names, shuffled. Guests tap them in order and drag ⠿ to swap any two. When time runs out, whatever they've placed is submitted automatically. Scoring: 500 points for each pub in exactly the right spot, plus a 1,000 bonus for a perfect order. Tap **Reveal answers & score** to show the results and the leaderboard.
- **Scoring:** a correct Ireland answer scores 250 points if it's instant, sliding down to 125 at the buzzer. A wrong or missing answer scores 0. The timing comes from Firebase's server clock, so a phone with the wrong time can't cheat.
- **Manual points (optional):** Players tab → **±** next to a name to add points (or take them away) for any challenge.
- If someone swaps phones or their browser forgets them, they open the link and tap their name again.

The admin page shows the correct answer, so whoever runs the quiz shouldn't also play it.

## Changing the admin PIN

The PIN isn't stored in the code, only a scrambled version (a SHA-256 hash). To set a new one, run this in Terminal on a Mac, replacing `NEWPIN`:

```
printf '%s' '12pubsofxmas:NEWPIN' | shasum -a 256 | cut -d' ' -f1
```

Paste the long string it prints into `ADMIN_PIN_HASH` in `config.js`. Everyone using the admin page will need to enter the new PIN once.

Pick a PIN that isn't short or obvious: the hash hides it from casual readers, but a computer can try short PINs very quickly.
