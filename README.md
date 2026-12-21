# Grab Free Games

**English** | [Português](README.pt-BR.md)

A Chrome extension that finds paid games that became free on Epic Games, Steam, GOG, IndieGala and Amazon Prime, and claims them to the accounts you are signed in to. Offers from other stores are listed with a link. It was called GrabZero in versions 2.0 and 2.1, and De Graça before that.

<p>
  <img src="docs/deals.png" width="270" alt="Deals tab with the free games, store filters and selection">
  <img src="docs/library.png" width="270" alt="Library tab with the claimed games and the total saved">
  <img src="docs/light.png" width="270" alt="Deals tab in the light theme">
</p>

## Install
1. Download the `.zip` file from [Releases](https://github.com/Ericklucenaa/grab-free-games/releases/latest) and extract it to a folder you will not delete.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `extensao` folder.
4. Pin the icon to the toolbar and click it. The panel opens in its own window; to have it open attached to the icon, like a menu, turn on **Open from the extension button** in Settings, Appearance. The introduction asks which stores to use, checks your sign-ins and lets you choose between claiming on demand or automatically.

## Use
- **Deals:** filter, search and sort, select what you want and click **Claim**. The **×** dismisses a game, and you can bring it back. Games you unselect or dismiss are never claimed, not even automatically. A summary at the end offers **Try again** for anything that failed.
- **DLC:** DLC for games you own goes on the list. DLC for games you don't own is shown separately, with the name of the base game and a link to it.
- **Upcoming:** announced offers and reminders. Only Epic announces ahead. Reminders need Chrome to be open.
- **Library:** what was claimed, how much you saved and **Export** (CSV). It separates what the store confirmed from what you marked yourself.
- **Accounts:** turn stores on and off, see whether you are signed in, and use **Sign in** or **Check**. For Epic and Amazon, checking opens a page for a moment.
- **Settings** (the gear, in a browser tab): automatic claiming (asks for your authorization and can be limited by store), how often to search, notifications, language, theme, compact mode and **Copy diagnostics** for when something does not work.
- **Keep on top** (the pin): the panel stays above your other windows.
- **Keyboard:** arrow keys switch tabs and `/` goes to the search box.

The total saved only adds up prices the stores provide, with each currency kept apart.

### Language and country
The interface is available in English, Portuguese and Spanish. It starts in Chrome's language, or in English when Chrome uses another one. You can change it on the first screen or in Settings, under Appearance. Offers and prices follow your country, which Steam detects from your account or connection.

Grab Free Games is developed and used in Brazil. Other countries are covered by tests with simulated stores and by reading the public offer lists, not by real claims. If something fails where you live, open an issue with the text from **Copy diagnostics**. It may include your account name, so check it first.

### Update
The extension checks GitHub once a day and, when a new version is out, shows a notification and a bar at the top of the panel with a link that downloads the zip; you can also open Settings, About, and click **Check for updates**. Replace the files in the folder with the ones from the new version and open the panel. Your history and settings are kept. If you change the code, change the version in `manifest.json` too: the extension reloads itself when the panel opens or on the next search.

## How it works
- **Steam:** reads the offers at 100% off, submits the "Add to Account" form of the free package and checks your library.
- **Epic:** reads the official list of free games, opens the page in the background, clicks "Get" and only confirms ("Add to library") when the price is zero. That click accepts the game's agreement and states that you are over 18. Games not offered in your region are ignored.
- **GOG:** reads the giveaway on the home page and requests it. GOG may subscribe you to its newsletter in that request.
- **IndieGala:** reads `freebies.indiegala.com` and, on the game page, makes the same request as the "Add to library" button.
- **Amazon:** needs Prime. The list is read from inside the Luna page, which opens in the background for a moment on each search. Each game has a destination: the Amazon Games app (direct), Epic (you link the accounts once), or a code for GOG and others, which stays in Deals under **Waiting for activation**.
- **Pages that only work when visible:** if the store stops answering in the background, the page moves to a small window and, if needed, comes to the front for a moment.
- **Signed out:** the store is skipped and a notification at the end says where you need to sign in. After you sign in with the **Sign in** button, the skipped games are claimed.
- **Extras:** GamerPower lists Epic freebies outside the weekly list and offers from other stores.
- Captcha, age checks, PIN and sign-in are up to you (and agreements, unless you turn on accepting them in Settings). The page stays open and the extension lets you know.
- **Steam deadline and sign-in:** the deadline comes from the game page. Steam's browser sign-in expires after 24 hours and is only renewed when one of its pages opens, so the extension opens the store in a hidden tab for a few seconds, at most once a day.
- None of your account data leaves the browser. There is no server, no stored password and no tracking.

## Before you use it
- It needs Chrome 120 or newer, signed in to your store accounts.
- Some stores restrict automated tools in their terms of use. Read yours and use this at your own risk.
- This is an independent project, not affiliated with Epic Games, Valve, GOG, IndieGala or Amazon.

## If a store changes its site
Page texts and selectors are in `extensao/lojas/`, in the `passo…` function of each store. Interface texts are in `extensao/idiomas/`, one file per language. The code and its comments are in Portuguese.

## Tests
    node --test testes/regras.test.mjs
    python testes/ponta_a_ponta.py       # simulated stores, no real account
    python testes/escondida.py           # tabs that are really hidden (Playwright does not simulate this)
    python testes/popup.py               # the panel window
    python testes/capturas.py folder en  # panel screenshots (en, pt or es)

The Python tests use Playwright with its own Chromium and, for the simulated stores, `openssl`.

## Support
If Grab Free Games helped you, you can [buy me a coffee](https://buymeacoffee.com/ShiftF13).

The Archivo typeface is distributed under the SIL Open Font License 1.1 (`extensao/fontes/OFL.txt`).
