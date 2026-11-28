# Student House: pravidlá úplnej evidencie (production)

Pri akejkoľvek úprave portálu zachovaj všetky pôvodné hárky, riadky, stĺpce, hodnoty a poznámky importovaného Excelu. Prázdny alebo nedostupný údaj z profilu nikdy nesmie vymazať platný pôvodný údaj. Údaje neprepisuj v pôvodnom importe; spájaj ich pri čítaní a exporte. Zachovaj aj nulu a false.

- Prepoj profil iba podľa jednoznačnej identity (meno, e-mail, izba, číslo zmluvy, začiatok pobytu). Nezlučuj rôzne pobyty. Neobsadzuj voľnú izbu domnienkou.
- Zobraz všetky dostupné údaje: osobné a kontaktné údaje, školu, IBAN, doklady, typ izby, začiatok a koniec pobytu, skutočný príchod, dodatky, depozit, poplatky, nájom po mesiacoch, poznámky a stav dokumentov. Stĺpec PRÍCHOD je historický zdroj skutočného príchodu; plánovaný príchod ho nesmie prepísať.
- Interný dotazník nahratý recepciou musí mať dôveryhodný záznam schválenia recepciou; externý dotazník študenta vyžaduje kontrolu. Nikdy nevytváraj fiktívny čas odoslania študentom. Chýbajúce údaje nevymýšľaj.
- Dodatok predlžuje aktuálny pobyt, nemení originál zmluvy. Nepridávaj nový depozit ani duplicitné poplatky. Evidovaná suma nie je automaticky nová pohľadávka ani potvrdená úhrada.
- Ak jeden zdroj zlyhá, ostatné dostupné zdroje a pôvodné bunky sa musia zobraziť; chýbajúce finančné dáta sa nesmú zobraziť ako nulový dlh či nulová úhrada.
- Webová tabuľka a export používajú rovnaké hodnoty. Zachovaj výber bunky a navigáciu. Osobné údaje nikdy neukladaj do GitHubu, testovacích fixture ani verejných logov; testy používajú vymyslené údaje.
- Pred označením opravy za hotovú spusti testy úplnosti, existujúce regresné testy a over produkčnú administráciu. Neobchádzaj neúspešné testy ani uzamknuté dokumenty. GitHub commit sám osebe nepotvrdzuje nasadenie.

## Aktuálna etapa: interná recepcia
Študentské účty zatiaľ neaktivovať, neposielať pozvánky ani e-maily študentom. Existujúcich študentov s interne schváleným dotazníkom evidovať ako historickú Excel evidenciu, nie ako novú registráciu. Ak nemajú databázové predpisy, zobraz stav nepreneseného splátkového plánu; nevytváraj predpisy ani úhrady bez overených podkladov. Zobraz pôvodný aj aktuálny koniec pobytu; neznáme číslo alebo dátum dodatku nevymýšľaj.
