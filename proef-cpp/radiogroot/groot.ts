/**
 * Een heel scherm (256 bytes) via de grote radiopakketten.
 *
 * PAKKET: [volgnummer, soort, data...]
 *   volgnummer  0-255, +1 per pakket (rondlopend). Zo ziet de ontvanger
 *               welke pakketten onderweg zijn kwijtgeraakt.
 *   soort 0     eerste helft van een scherm (data = bytes 0-127)
 *   soort 1     tweede helft van een scherm (data = bytes 128-255)
 *   soort 2     heel scherm met kleurtabel, max. 32 kleuren (zie kleuren.ts)
 *
 * stuurScherm kiest zelf: past het scherm met een kleurtabel (<= 32 kleuren),
 * dan 1 pakket van max. 195 bytes; anders ruw in 2 pakketten (soort 0 en 1).
 *
 * Een scherm is alleen compleet als soort 0 en soort 1 met OPEENVOLGENDE
 * volgnummers binnenkomen. Een losse helft wordt weggegooid: we mengen nooit
 * helften van verschillende schermen.
 */
enum RadioTeller {
    //% block="ontvangen pakketten"
    Ontvangen,
    //% block="gemiste pakketten"
    Gemist,
    //% block="complete schermen"
    Compleet,
    //% block="weggegooide halve schermen"
    Weggegooid,
    //% block="ongeldige pakketten"
    Ongeldig,
    //% block="pakketten kwijt door volle wachtrij"
    WachtrijVol
}

namespace radiogroot {
    const HELFT = 128
    const KOP = 2                 // volgnummer + soort
    const SOORT_HELFT0 = 0
    const SOORT_HELFT1 = 1
    const SOORT_KLEUREN = 2

    /* Kies een groep (0-255), zodat micro:bits in een klas elkaar niet storen.
       Zender en ontvanger moeten dezelfde groep hebben.
       - radio.setGroup: de radio-hardware laat alleen deze groep door. Dit geldt
         ook voor de gewone radio-blokken (er is maar één radio).
       - zetGroepByte: dezelfde groep in de kop van elk pakket, als extra controle. */
    export function zetGroep(groep: number) {
        groep = groep & 0xFF
        radio.setGroup(groep)
        zetGroepByte(groep)
    }

    // ---------- zender ----------

    let volgnummer = 0

    /* Stuurt één pakket [volgnummer, soort, data] en telt het volgnummer op.
       Ook als zenden mislukt: dan telt de ontvanger het als gemist. */
    function stuurPakket(soort: number, data: Buffer) {
        const p = control.createBuffer(KOP + data.length)
        p[0] = volgnummer
        p[1] = soort
        p.write(KOP, data)
        volgnummer = (volgnummer + 1) & 0xFF
        stuur(p)
    }

    /* Stuurt een scherm van 256 bytes: met kleurtabel in 1 pakket als het
       kan, anders ruw in 2 pakketten. Geeft het aantal pakketten terug. */
    export function stuurScherm(beeld: Buffer): number {
        const ingepakt = inpakken(beeld)
        if (ingepakt) {
            stuurPakket(SOORT_KLEUREN, ingepakt)
            return 1
        }
        stuurPakket(SOORT_HELFT0, beeld.slice(0, HELFT))
        stuurPakket(SOORT_HELFT1, beeld.slice(HELFT, HELFT))
        return 2
    }

    // ---------- ontvanger ----------

    const tellers = [0, 0, 0, 0, 0]
    let vorigNr = -1              // volgnummer van het vorige pakket (-1 = nog geen)
    let helft0Nr = -1             // volgnummer van een wachtende eerste helft (-1 = geen)
    let werk: Buffer = null       // hier komen helften en uitgepakte schermen binnen
    let beeld: Buffer = null      // alleen een compleet scherm wordt hierheen gekopieerd
    let klaarFunctie: (beeld: Buffer) => void = null

    /* Telt hoeveel pakketten er tussen het vorige en dit pakket missen.
       & 0xFF regelt het rondlopen: na 255 komt 0. */
    function telGemist(nr: number) {
        if (vorigNr >= 0) tellers[RadioTeller.Gemist] += (nr - vorigNr - 1) & 0xFF
        vorigNr = nr
    }

    /* Een wachtende eerste helft hoort nergens meer bij: weggooien. */
    function gooiHelftWeg() {
        if (helft0Nr >= 0) tellers[RadioTeller.Weggegooid]++
        helft0Nr = -1
    }

    /* Kopieert het complete scherm naar beeld en meldt het. */
    function schermKlaar() {
        beeld.write(0, werk)
        tellers[RadioTeller.Compleet]++
        if (klaarFunctie) klaarFunctie(beeld)
    }

    function verwerkHelft0(nr: number, data: Buffer) {
        gooiHelftWeg()
        werk.write(0, data)
        helft0Nr = nr
    }

    function verwerkHelft1(nr: number, data: Buffer) {
        // Alleen samenvoegen als de eerste helft het pakket direct hiervoor was.
        if (helft0Nr >= 0 && nr == ((helft0Nr + 1) & 0xFF)) {
            helft0Nr = -1
            werk.write(HELFT, data)
            schermKlaar()
        } else {
            gooiHelftWeg()
            tellers[RadioTeller.Weggegooid]++   // deze losse tweede helft
        }
    }

    /* Een heel scherm in één pakket: een wachtende helft vervalt. */
    function verwerkKleuren(data: Buffer) {
        gooiHelftWeg()
        if (uitpakken(data, werk)) schermKlaar()
        else tellers[RadioTeller.Ongeldig]++
    }

    /* Verwerkt één ontvangen pakket. */
    function verwerk(p: Buffer) {
        if (p.length < KOP) {
            tellers[RadioTeller.Ongeldig]++
            return
        }
        const nr = p[0]
        if (nr == vorigNr) return             // dubbel pakket: negeren
        tellers[RadioTeller.Ontvangen]++
        telGemist(nr)
        const soort = p[1]
        const data = p.slice(KOP)
        if (soort == SOORT_HELFT0 && data.length == HELFT) verwerkHelft0(nr, data)
        else if (soort == SOORT_HELFT1 && data.length == HELFT) verwerkHelft1(nr, data)
        else if (soort == SOORT_KLEUREN) verwerkKleuren(data)
        else {
            gooiHelftWeg()
            tellers[RadioTeller.Ongeldig]++
        }
    }

    /* Start de ontvangst; klaar draait bij elk compleet scherm (256 bytes).
       Bewaar beeld niet: het wordt bij het volgende scherm overschreven. */
    export function opScherm(klaar: (beeld: Buffer) => void) {
        if (!werk) {
            werk = control.createBuffer(256)
            beeld = control.createBuffer(256)
        }
        klaarFunctie = klaar
        opOntvangst(function () {
            let p = lees()
            while (p) {
                verwerk(p)
                p = lees()
            }
        })
    }

    /* Geeft een teller van de ontvanger. */
    export function teller(soort: RadioTeller): number {
        if (soort == RadioTeller.WachtrijVol) return wachtrijVol()   // telt de C++-kant
        return tellers[soort]
    }

    /* Zet alle tellers op 0. */
    export function resetTellers() {
        for (let i = 0; i < tellers.length; i++) tellers[i] = 0
        wisWachtrijVol()
    }
}
