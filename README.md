# NaNákup 0.9.35

České sdílené nákupní seznamy. React, TypeScript, Vite a Firebase.

## Widget pro plochu iOS (0.9.36)

- V Scriptable nainstalujte skript `public/nanakup-widget.js` jako NaNákup a spusťte; zkopírujte identifikátor zařízení.
- NaNákup → vybraný seznam → ⋮ → Widget na iPhone → vložit identifikátor, pro aktivní widget zaškrtnout „Povolit odškrtávání z plochy“ a připojit; znovu spusťte skript a přidejte widget Scriptable (doporučeno střední nebo velká velikost). Aktivní tlačítka vyžadují aktuální Scriptable a iOS 17+.
- Widget má samostatný anonymní Firebase účet a oprávnění k nehotovým položkám jednoho vybraného seznamu. Pokud člen při párování aktivuje odškrtávání, smí widget změnit výhradně `done` z `false` na `true`; ostatní zápisy i vrácení položky jsou zakázané. Změny jsou ihned ve sdíleném seznamu, widget nepouští samostatné push notifikace. Nepředává mu hlavní přihlášení Google. Oprávnění může udělit a odebrat člen seznamu, při odchodu ze seznamu nebo archivaci automaticky zaniká; přístup je nepřenosný bez přihlášení daného zařízení. Skript ukládá jen svůj vlastní token do Keychain na zařízení. Nepotřebuje novou serverovou funkci. Aktualizaci řídí iOS; požadovaný interval 15 minut není garantován.
- Nasazení v tomto pořadí: nejprve nasadit nové `firestore.rules`, ověřit, že aktuální běžné účty fungují; až potom zapnout Anonymous ve Firebase Authentication → Sign-in method. Pravidla vylučují anonymní účty z dosavadních oprávnění. Poté nasadit frontend. Žádné změny stávajících přihlášení ani seznamů, tarif se nemění.
- `node --test src/widget-script.test.mjs` ověřuje skript s podvrženým Scriptable a Firebase bez přístupu k produkci. `tests/widget-rules.test.mjs` je integrační test pro Firebase Emulator Suite s demoprojektem `demo-nanakup-widget` a knihovnou `@firebase/rules-unit-testing`; bez reálných účtů a seznamů.


`npm ci` a `npm run dev` spustí místní verzi na cestě /nanakup/. `npm run build` vytvoří produkční soubory v dist.

Pro nasazení zapni Pages se zdrojem GitHub Actions. Ve Firebase zapni Google Authentication, přidej autorizovanou doménu reklubomir-creator.github.io a nasaď firestore.rules. Webový Firebase config patří do src/firebase-config.ts.

Push používá stávající plánovanou funkci `sendListUpdates` v regionu `europe-west3`. Test směrování se spouští příkazem `node --test functions/push-routing.test.js`.

Nasazení této verze nejprve aktualizuje Firebase pravidla a funkci. Produkční frontend smí následovat až po úspěšném nasazení obou:

```sh
npx --yes firebase-tools deploy --project nanakup-eab4d --only firestore:rules,functions:sendListUpdates
npx --yes firebase-tools functions:log --project nanakup-eab4d --only sendListUpdates
```

Seskupování čeká 60 sekund od poslední zaznamenané změny a plánovač kontroluje frontu každou minutu. Odznaky na pozadí jsou součástí viditelného Web Push oznámení. Vypnutí oznámení pro konkrétní seznam potlačí jeho zprávy a jejich aktualizaci odznaku na pozadí, při otevření se odznak sčítá ze všech aktivních seznamů.

## 0.9.20 – typy seznamů a počty

V možnostech seznamu lze jako vlastník zvolit Nákup, Připomínky nebo Balení. Typ se synchronizuje v dokumentu seznamu, bez přepisování položek nebo kategorií. Staré seznamy bez typu zůstanou nákupní, kromě přesného názvu „Sbalit s sebou“, který zobrazí režim Balení. Přepnout je možné zpět.

Počet neodškrtnutých položek používá stejnou kolekci i logiku jako detail seznamu a zachovává poslední zjištěný počet při opětovném připojení posluchače. Detail aktualizuje přehled stejným počtem.

Před nasazením frontendu nasaď aktualizovaná Firestore pravidla (zpětně kompatibilní):
```sh
npx --yes firebase-tools deploy --project nanakup-eab4d --only firestore:rules
```

Test: `node --test src/list-types.test.mjs functions/push-routing.test.js` (Node 24).

## 0.9.21 – hromadné vrácení položek

U potvrzených položek je tlačítko „Vrátit vše“. Po potvrzení pouze odškrtne dokončené položky v aktuálním seznamu (nákup, balení i připomínky). Množství, kategorie, pořadí a historie zůstávají zachovány. Změny sdíleného seznamu se synchronizují běžným způsobem; vymazání je samostatná akce. Bez změny Firebase pravidel nebo funkcí.

## 0.9.22 – hromadné odkliknutí

Nad nehotovými položkami je tlačítko „Odkliknout vše“. Po potvrzení označí všechny nehotové položky aktuálního seznamu jako hotové. Tlačítko „Vrátit vše“ zůstává u potvrzených položek. Obě akce mění jen stav odškrtnutí, platí pro každý typ seznamu i pro sdílené seznamy.

### 0.9.23 – import PDF
Ve vybraném seznamu je tlačítko **Import z PDF**. Soubor s textem zpracuje PDF.js přímo v prohlížeči; dodací listy Rohlíku rozpoznává včetně počtů kusů a součtů vážených balení. Obecné textové seznamy se zobrazí jako návrh k úpravě. Uložení přidá pouze vybrané položky, stávající položky nemění. Obrázkové skeny bez textové vrstvy se zatím nenačítají. Limit 20 MB, 30 stran, 150 položek na import.

### 0.9.24 – import fotky, fotoaparátu a schránky
Import položek podporuje výběr PDF, obrázku, zadní fotoaparát a vložení ze schránky (PDF nebo obrázek, pokud prohlížeč předá soubor, případně text). Rozpoznávání češtiny a angličtiny probíhá lokálně pomocí Tesseract.js; načítá se až při prvním použití, bez nahrávání fotky na server. U každé položky zůstává upravitelný náhled před uložením. Na iOS je přístup ke schránce omezený Safari; pokud soubor nelze vložit, použij výběr souboru nebo vložený text. Textová PDF zůstávají podporována; obrazové PDF lze vyfotit nebo převést na obrázek.

### 0.9.25 – akce a letáky
Nákupní seznamy ukazují shody neodškrtnutých položek s aktuálními akčními cenami z veřejného Cenového barometru letakovalupa.cz. Přehled se aktualizuje denně, zobrazuje cenu balení, cenu za kg/l, obchod, platnost a odkaz na zdroj. Umožňuje přidání další nabídky, nastavení oblíbených obchodů, přímé vyhledávání položek na Kupi.cz a přehled platných i budoucích letáků. Barometr pokrývá deset základních potravin, vynechává podmíněné ceny a není úplnou databází. Podrobnosti viz DEALS.md.

### 0.9.26 – oprava kopie účtenky
Při vložení zkopírovaných položek bez nadpisu rozpoznáme opakované řádky s množstvím a cenou jako účtenku. Ceny a souhrny se neimportují; velikost balení zůstane součástí názvu a skutečný počet nebo hmotnost se zobrazí jako množství. Řádky se zkontrolují před uložením. Stejná logika funguje při čtení PDF, fotky a textu ze schránky.

### 0.9.27 – akční doporučení přímo u položky
Samostatný blok Akce a letáky je odstraněn. U každé neodškrtnuté nákupní položky se zobrazí ověřená akční cena vybraného obchodu, balení, jednotková cena a platnost; odkaz vede přímo na zdroj. Bez ověřené ceny je dostupné vyhledání akcí k dané položce na Kupi.cz. Týká se pouze nákupních seznamů. Nastavení oblíbených obchodů a vypnutí funkce je v hlavním Nastavení, seznam se při automatickém vyhledávání nikam neodesílá. Odkaz na cenu neodškrtne položku.

### 0.9.28 – čisté řádky nákupního seznamu
Položky bez ověřené aktuální nabídky nemají žádný další řádek, ikonu ani odkaz. Ověřená akce je kompaktní text pod názvem položky. Ruční hledání akcí je dostupné v dialogu Upravit položku (tři tečky), bez ohledu na automatická doporučení.

### 0.9.29 – více vážených balení na stejném řádku
Při kopírování z PDF na iOS mohou být údaje o několika vážených baleních spojeny do jednoho řádku a celkové ceny na samostatný řádek. Import nyní rozpoznává každé množství, sčítá ho a další produkt již nelepí k názvu předchozího. Nečitelné cenové řádky se neimportují jako názvy, případné neznámé množství je označeno k ruční kontrole.

### 0.9.30 – hledání slov uvnitř názvů
Doporučení již nevyžaduje naprosto shodný název: zohledňuje celá slova v názvu zboží i názvu nabídky bez diakritiky a velikosti balení. U mléka a másla odmítá významově odlišné varianty a respektuje uvedené vlastnosti (např. bez laktózy, polotučné nebo trvanlivé). Doplňková ověřená nabídka mléka z letáku Albert je dostupná do skončení ověřené platnosti.

### 0.9.31 – kompaktní záhlaví seznamu
Tlačítko Import je vedle Sdílet v záhlaví seznamu. Otevírá stejný import PDF, fotek, fotoaparátu a textu ze schránky; při nedostatku místa se skupina tlačítek přesune na další řádek.

### 0.9.32 – import rukopisu
- Lokální druhý pokus se zvýrazněním modrého a zeleného inkoustu, náhled fotky a upravitelný OCR text. Nejisté řádky nejsou automaticky zaškrtnuty; textový seznam umí množství bez jednotky.

### 0.9.33 – volitelné AI rozpoznání fotky
- Cloudflare Workers AI Gemma 4, pouze po kliknutí, bez ukládání fotografií. Free účet, limit na uživatele, ověřený Firebase Google ID token; při vyčerpání zůstává místní OCR.
- Nasazení Worker: spojit původní proxy z worker/original-proxy.mjs s worker/ocr.mjs, route /ocr; bindings AI, OCR_LIMIT (5/60 s). Logy a traces vypnuté.

### 0.9.34 – dobrovolná podpora
- Nenápadný odkaz se srdíčkem v Nastavení otevře centrální stránku podpory v nové záložce; seznamy a přihlášení zůstávají beze změny.

### 0.9.35 – QR přímo v aplikaci
- Srdíčko v Nastavení otevře dialog s dobrovolným QR příspěvkem uvnitř aplikace. Údaje z centrální veřejné stránky se načítají pouze po otevření, bez přihlašovacích údajů; odkaz na samostatnou stránku zůstává jako záloha.

### 0.9.37 – věrnostní ceny
Možnost vybrat věrnostní aplikace v Nastavení, ověřené ceny s aplikací i bez ní a správné řazení podle ceny pro konkrétního zákazníka. Podrobnosti viz DEALS.md.

### 0.9.38 – oprava připojení widgetu
- Scriptable v1.2 předává všechny HTTP hlavičky najednou; původní identita zůstává stejná. Při nepovedeném párování ukazuje pouze posledních pět znaků identifikátoru, nikoli přihlašovací údaje.

### 0.9.39 – stránkování widgetu
- Widget v1.3: střední velikost 3 položky, velká 5. Šipky procházejí celý seznam v obou směrech, číslo stránky a celkový počet zůstávají viditelné; výběr stránky se uchovává lokálně. Malý widget nadále otevírá celý seznam. Párování a oprávnění zůstávají beze změny.

### 0.9.40 – dva sloupce velkého widgetu
- Widget v1.4: velká velikost má dva sloupce po pěti položkách, kompaktní záhlaví, delší názvy a množství ve dvou řádcích. Střední a malá velikost jsou beze změny.

### 0.9.41 – kompaktní iOS vzhled widgetu
- Widget v1.5: velká velikost má název seznamu vedle NaNákup, čas a počet položek dole. Dva sloupce po osmi položkách díky klepání na celý zaoblený řádek; při chybějící podpoře setAction zůstává pět řádků s původními tlačítky. Adaptivní barvy, symbol s fajfkou pro tónovaný režim, stránkování a párování zůstávají.

### 0.9.42 – využití výšky velkého widgetu
- Widget v1.6: až 10 řádků na sloupec na iPhonech od šířky 400 bodů, 9 řádků od 390 bodů, 8 na menších zařízeních. Původní vzhled, ovládání a párování zůstávají.
