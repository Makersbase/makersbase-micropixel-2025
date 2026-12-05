# Radiotest met twee micro:bits V2

Meet hoe goed schermen (256 bytes) via de radio overkomen. Geen ledscherm nodig.

## Klaarzetten

1. Zet `test.hex` op **twee** micro:bits V2 (slepen naar de MICROBIT-schijf).
2. Beide tonen `?`. Wil je 2 Mbit/s: druk op **beide** op **A+B** (toont 2;
   nog eens A+B = terug naar 1). Standaard is 1 Mbit/s.
3. Druk op de ene op **A**: dat is de **zender**.
4. Druk op de andere op **B**: dat is de **ontvanger**.

Andere rol of Mbit/s kiezen: resetknop (achterkant), dan opnieuw kiezen.

Groep 42. Andere micro:bits in de klas (andere groep) storen niet.

## Zender

- Het cijfer is het tempo. **A** = volgend tempo:
  1 = 10, 2 = 20, 3 = 50, 4 = 100, 5 = 200 schermen/s, 6 = zo snel mogelijk.
- **B** = wissel soort testschermen (letter T of R):
  - **T** tekeningen met hoogstens 32 kleuren (hart, regenboog, verloop):
    1 pakket per scherm (kleurtabel, 166-195 bytes). Dit is de hoofdtest.
  - **R** ruw: patroon en ruis (meer dan 32 kleuren): 2 pakketten van 130 bytes.
- Via USB (seriële uitvoer, 115200 baud):
  - bij de start en na B: per testscherm het aantal kleuren en de pakketgrootte;
  - elke seconde: echt verstuurde schermen/s en pakketten/s, en hoe lang
    inpakken en uitpakken van een scherm met 32 kleuren duren (in µs).

## Ontvanger

- Het scherm toont om de beurt een letter en een getal. **A** = wissel:
  - **S** schermen/s (complete schermen)
  - **V** verlies in % (gemiste pakketten)
  - **K** kapotte schermen (inhoud klopt niet; hoort altijd 0 te zijn)
- Via USB elke seconde een regel met alles, bv.
  `schermen/s 98  verlies 1%  kapot 0  halve-weg 2  ongeldig 0  wachtrij-vol 0  pakketten 198`
  - `halve-weg`: losse helften die zijn weggegooid
  - `wachtrij-vol`: pakketten kwijt omdat onze wachtrij (16) vol was
  - Let op: CODAL heeft daarvoor nog een eigen wachtrij van 4 pakketten. Rekent
    de ontvanger te lang achter elkaar door, dan vallen daar pakketten stil weg;
    die tellen als verlies, niet als wachtrij-vol. Verlies is dus niet altijd
    verlies in de lucht: kijk of het verlies daalt bij een lager tempo.

Seriële uitvoer lezen: MakeCode (Gegevens weergeven), of bv. PuTTY/Arduino-monitor.

## Meten

- Begin bij tempo 1 en ga omhoog; kijk wanneer verlies of wachtrij-vol oploopt.
- Tempo 6 geeft het maximum aantal schermen/s. Let op: testschermen maken
  (zender) en controleren (ontvanger) kost zelf ook tijd.
- Afstand en obstakels veranderen: kijk naar verlies.

## Zelf bouwen

Zie de git-log van `proef-cpp` (Docker-image `Dockerfile.lokaal`, script `bouw.sh`).
Test van de ontvangerlogica zonder micro:bit: `node proef-cpp/radiogroot/test/groot.test.mjs`.
