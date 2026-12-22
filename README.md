# Leikir Gróttu – fótbolti

Vefsíða með leikjum, úrslitum, stöðu og leikskýrslum allra liða Gróttu í fótbolta, frá meistaraflokki niður í 5. flokk. Notendur velja flokka (karlar og konur) og valið geymist í vafranum. Slóðin með valinu, t.d. `…/#kvk-4,kk-5`, má setja í bókamerki eða senda í foreldrahópa.

## Hvernig þetta virkar

- **Gögnin** koma af ksi.is. Uppfærslan (`scripts/`) les lista KSÍ yfir leiki félagsins (félag nr. 2769) og finnur sjálf öll lið og mót. Það þarf aldrei að skrá ný lið eða mót.
- **Tíðni:** GitHub Actions keyrir á 20 mínútna fresti kl. 7–23.
  - Full leit (allt tímabilið) er gerð á 6 klst. fresti.
  - Þess á milli eru bara skoðaðir leikir gærdagsins, dagsins í dag og morgundagsins.
  - Stöðutöflur eru uppfærðar daglega og eftir ný úrslit. Álagið á ksi.is er því lítið.
- **Leikskýrslur með nöfnum leikmanna** eru aðeins vistaðar fyrir meistaraflokk, 2. og 3. flokk (`lineups` í `config.json`). Yngri flokkar fá leiki, velli og úrslit, en ekki nöfn.
- **Meldingar** fara í gegnum [ntfy](https://ntfy.sh), sem er ókeypis og þarf engan aðgang. Hver flokkur hefur sína rás, t.d. `grottaleikir-f8k2-kvk-4`. Þar kemur melding að morgni leikdags og þegar úrslit liggja fyrir. Heiti rásanna sjást á síðunni.

## Uppsetning

1. Stofna nýja **Public**-geymslu á GitHub, t.d. `grotta-leikir`.
2. Hlaða upp öllum skrám nema `node_modules`. Búa svo til `.github/workflows/update.yml` með *Add file › Create new file* og líma innihaldið inn.
3. *Settings › Actions › General › Workflow permissions*: velja **Read and write permissions** og vista.
4. *Settings › Pages*: velja *Deploy from a branch*, svo `main` og `/ (root)`, og vista.
5. *Actions › Uppfæra leiki af ksi.is › Run workflow*. Fyrsta keyrslan tekur 1–2 mínútur og sækir allt tímabilið.
6. **Merki Gróttu:** hlaða opinberu merki félagsins upp sem `logo.png` (helst ferningslaga, a.m.k. 256×256 px, með gegnsæjum bakgrunni). Án þess birtist síðan án merkis.

## Síðar: leikir.grotta.is

1. Í *Settings › Pages › Custom domain*: skrifa `leikir.grotta.is` og vista.
2. Sá sem sér um lén grotta.is bætir við DNS-færslu: `leikir` — `CNAME` — `<notandi-eða-félag>.github.io`
3. Þegar vottorðið er tilbúið: haka við *Enforce HTTPS*.

Best er að geymslan sé í eigu félagsins, á GitHub-svæði Gróttu. Hægt er að færa hana þangað með *Settings › Transfer ownership*, og þá fylgir allt með.

## Stillingar (`config.json`)

| Stilling | Merking |
|---|---|
| `clubId` | Félagsnúmer á ksi.is (Grótta = 2769) |
| `categories` | Flokkar sem sóttir eru: `Fullorðnir`, `U-20` (2. fl. kvk), `U-19` (2. fl. kk), `U-16` (3. fl.), `U-14` (4. fl.), `U-12` (5. fl.). Bæta má við `U-10` (6. fl.) og `U-8` (7. fl.). |
| `since` | Fyrsta dagsetning sem sótt er í fyrstu keyrslu |
| `lineups` | Flokkar þar sem nöfn leikmanna á leikskýrslum eru birt |
| `ntfyPrefix` | Forskeyti meldingarása |

Til að sækja allt aftur strax: *Run workflow* og haka við „Full leit strax“.
