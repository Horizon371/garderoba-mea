# Garderoba Mea

Aplicație de telefon (PWA, se instalează pe Android) pentru garderoba ta:

- **Garderobă** – fotografiezi sau încarci hainele, pe categorii (tricouri, cămăși, pulovere, geci, pantaloni, fuste, rochii, încălțăminte, accesorii), cu culori, ocazii și grosime. Culoarea e ghicită automat din poză; cu AI se completează toate câmpurile.
- **Outfit** – alegi articolul (sau articolele) pe care vrei să-l porți, ocazia și ziua; primești 4 outfituri din hainele tale, adaptate vremii. Le poți salva (❤).
- **Săptămână** – plan pe 7 zile după prognoza reală, fără să repete aceleași topuri/pantaloni; ↻ regenerează o singură zi.
- **Internet** – pornești de la articole din garderobă, o poză nouă sau o descriere și primești outfituri ipotetice completate cu haine de pe internet.
- **Vreme** – Open-Meteo, orice localitate din România (sau locația GPS).

**Recunoaștere locală a pozelor (gratuit, offline):** un model CLIP rulează direct pe telefon și completează singur numele, categoria, culorile, ocaziile și grosimea fiecărei haine. Se descarcă o singură dată (~89 MB, din Setări sau la prima folosire), apoi merge fără internet, în ~0,3 s pe poză. Funcționează cel mai bine cu o singură piesă în poză (pe umeraș, întinsă sau pe manechin).

Funcționează și **fără AI** (reguli locale de culori, vreme și ocazie + linkuri de căutare pe Google Shopping, eMAG și Zalando).
Cu o **cheie API Anthropic** (Setări) primești etichetarea automată a pozelor, outfituri compuse de Claude și produse reale găsite online.

Datele (inclusiv pozele) rămân doar pe telefon. Pentru siguranță, fă din când în când un backup din Setări → Exportă.

## Instalare pe Android

Aplicația trebuie servită prin HTTPS ca să poată fi instalată. Cea mai simplă variantă, gratuită:

1. Intră pe https://app.netlify.com/drop și trage folderul `garderoba-app` în pagină. Primești un link `https://….netlify.app`.
   (Merge la fel de bine și cu GitHub Pages sau Cloudflare Pages.)
2. Deschide linkul pe telefon în **Chrome** → meniul ⋮ → **Instalează aplicația** (sau „Adaugă pe ecranul de pornire”).
3. Aplicația apare cu iconiță proprie și se deschide pe tot ecranul, ca o aplicație normală. Funcționează și offline (fără vreme/AI).

**Vrei un fișier APK / Google Play?** Pune linkul de la pasul 1 pe https://www.pwabuilder.com → *Package for stores* → *Android*. Primești un APK pe care îl poți instala direct sau publica în Play Store.

**Test rapid pe calculator:** `python3 -m http.server 8000` în folder, apoi http://localhost:8000.

## Structură

```
index.html, styles.css      interfața
js/app.js                   ecranele și logica UI
js/engine.js                generatorul local de outfituri (vreme, culori, ocazie, fără repetări)
js/weather.js               Open-Meteo: prognoză 7 zile + căutare localități din România
js/ai.js                    Claude (claude-opus-5-5): etichetare poze, outfituri, plan săptămânal, căutare web
js/local-ai.js              recunoaștere locală cu CLIP (transformers.js, rulează pe telefon)
js/clip-prompts.js          etichetele recunoscute local (tipuri de haine, culori, ocazii)
clip-text-embeds.json       vectorii precalculați ai etichetelor (regenerează-i cu tools/genereaza-vectori.html
                            dacă modifici clip-prompts.js)
js/db.js                    IndexedDB (haine + outfituri salvate)
sw.js, manifest.webmanifest PWA: instalare și funcționare offline
```
