// Testprogramma voor twee micro:bits V2 (uitleg: LEESMIJ.md).
// Na het opstarten (?): knop A = zender, knop B = ontvanger,
// A+B = wissel 1 / 2 Mbit/s (beide micro:bits hetzelfde kiezen).
// Zender:    A = volgend tempo (cijfer op het scherm, 6 = zo snel mogelijk),
//            B = wissel T tekeningen (1 pakket) / R ruw (2 pakketten).
// Ontvanger: A = wissel wat het scherm toont (S schermen/s, V verlies %, K kapot).
// Elke seconde een regel met alle meetwaarden via USB (seriële uitvoer, 115200).

const GROEP = 42
radiogroot.zetGroep(GROEP)
let tweeMbit = false            // 1 Mbit/s is de CODAL-standaard

const ZENDER = 1
const ONTVANGER = 2
let rol = 0                       // 0 = nog kiezen
basic.showString("?")

input.onButtonPressed(Button.A, function () {
    if (rol == 0) zender.start()
    else if (rol == ZENDER) zender.volgendTempo()
    else ontvanger.volgendeWeergave()
})
input.onButtonPressed(Button.B, function () {
    if (rol == 0) ontvanger.start()
    else if (rol == ZENDER) zender.wisselBeelden()
})
input.onButtonPressed(Button.AB, function () {
    if (rol != 0) return
    tweeMbit = !tweeMbit
    radiogroot.tweeMbitPerSeconde(tweeMbit)
    basic.showNumber(tweeMbit ? 2 : 1)
    basic.showString("?")
})

/* Meldt de gekozen rol en instellingen via USB. */
function meldStart(naam: string) {
    serial.writeLine(naam + ", groep " + GROEP + ", " + (tweeMbit ? 2 : 1) + " Mbit/s")
}

namespace zender {
    // Schermen per seconde per tempo; 0 = zo snel mogelijk.
    const TEMPO = [10, 20, 50, 100, 200, 0]
    let tempo = 0
    let verstuurd = 0
    let pakketten = 0
    let laatstePauze = 0
    // T: tekeningen met <= 32 kleuren (hoofdtest), R: ruw (> 32 kleuren).
    const SOORTEN = [
        [testschermen.HART, testschermen.REGENBOOG, testschermen.VERLOOP],
        [testschermen.PATROON, testschermen.RUIS]]
    const SOORT_LETTER = "TR"
    let beelden = 0

    export function start() {
        rol = ZENDER
        meldStart("zender")
        meldGroottes()
        basic.showNumber(tempo + 1)
        control.inBackground(zendLus)
        control.inBackground(meetLus)
    }

    export function volgendTempo() {
        tempo = (tempo + 1) % TEMPO.length
        basic.showNumber(tempo + 1)
    }

    export function wisselBeelden() {
        beelden = (beelden + 1) % SOORTEN.length
        basic.showString(SOORT_LETTER.charAt(beelden))
        meldGroottes()
        basic.showNumber(tempo + 1)
    }

    /* Meldt per soort testscherm het aantal kleuren en de pakketgrootte. */
    function meldGroottes() {
        for (const soort of SOORTEN[beelden]) {
            const b = testschermen.maak(0, soort)
            const ingepakt = radiogroot.inpakken(b)
            serial.writeLine(testschermen.NAMEN[soort] + ": " + (ingepakt
                ? ingepakt[0] + " kleuren, 1 pakket van " + (2 + ingepakt.length) + " bytes"
                : "meer dan 32 kleuren, 2 pakketten van 130 bytes"))
        }
    }

    /* Stuurt steeds het volgende testscherm, op het gekozen tempo. */
    function zendLus() {
        let nr = 0
        let volgende = control.millis()
        while (true) {
            const lijst = SOORTEN[beelden]
            pakketten += radiogroot.stuurScherm(testschermen.maak(nr, lijst[nr % lijst.length]))
            nr = (nr + 1) & 0xFF
            verstuurd++
            volgende = wacht(volgende)
        }
    }

    /* Wacht tot het volgende scherm aan de beurt is; geeft dat tijdstip terug.
       We rekenen vanaf een vast tijdstip, zodat het tempo gemiddeld klopt. */
    function wacht(volgende: number): number {
        const perSeconde = TEMPO[tempo]
        if (perSeconde > 0) {
            volgende += 1000 / perSeconde
            const nu = control.millis()
            if (volgende > nu) {
                basic.pause(volgende - nu)
                laatstePauze = control.millis()
                return volgende
            }
            if (nu - volgende > 100) volgende = nu   // achter: niet inhalen
        }
        // Zo snel mogelijk, of achter op schema: toch af en toe even pauzeren,
        // anders krijgen knoppen, scherm en de meting nooit een beurt.
        if (control.millis() - laatstePauze > 100) {
            basic.pause(1)
            laatstePauze = control.millis()
        }
        return volgende
    }

    /* Elke seconde: hoeveel schermen en pakketten er echt verstuurd zijn,
       en hoe lang inpakken en uitpakken duren. */
    function meetLus() {
        let begin = control.millis()
        while (true) {
            basic.pause(1000)
            const nu = control.millis()
            const schermen = Math.round(verstuurd * 1000 / (nu - begin))
            const pps = Math.round(pakketten * 1000 / (nu - begin))
            verstuurd = 0
            pakketten = 0
            begin = nu
            serial.writeLine("zender tempo " + (tempo + 1) + " " + SOORT_LETTER.charAt(beelden) + ": " +
                schermen + " schermen/s, " + pps + " pakketten/s, " + meetTijden())
        }
    }

    /* Meet inpakken en uitpakken van het verloop (32 kleuren, het zwaarste geval). */
    function meetTijden(): string {
        const b = testschermen.maak(0, testschermen.VERLOOP)
        const doel = control.createBuffer(256)
        const t0 = control.micros()
        const ingepakt = radiogroot.inpakken(b)
        const t1 = control.micros()
        radiogroot.uitpakken(ingepakt, doel)
        const t2 = control.micros()
        return "inpakken " + (t1 - t0) + " us, uitpakken " + (t2 - t1) + " us"
    }
}

namespace ontvanger {
    let weergave = 0                // 0 schermen/s, 1 verlies %, 2 kapot
    const LETTERS = "SVK"
    let kapot = 0
    let laatste = [0, 0, 0]         // laatste meting, per weergave

    export function start() {
        rol = ONTVANGER
        meldStart("ontvanger")
        radiogroot.opScherm(function (beeld: Buffer) {
            if (!testschermen.klopt(beeld)) kapot++
        })
        control.inBackground(meetLus)
        control.inBackground(toonLus)
    }

    export function volgendeWeergave() {
        weergave = (weergave + 1) % LETTERS.length
    }

    /* Elke seconde: tellers uitlezen, op 0 zetten en de meting melden. */
    function meetLus() {
        radiogroot.resetTellers()
        let begin = control.millis()
        while (true) {
            basic.pause(1000)
            const nu = control.millis()
            meet(nu - begin)
            begin = nu
        }
    }

    function meet(ms: number) {
        // Eerst alles lezen en op 0 zetten; writeLine kan wachten, en intussen
        // komen er pakketten binnen die anders verloren gaan in de telling.
        const t: number[] = []
        for (let s = 0; s <= RadioTeller.WachtrijVol; s++) t.push(radiogroot.teller(s))
        const k = kapot
        radiogroot.resetTellers()
        kapot = 0

        const binnen = t[RadioTeller.Ontvangen]
        const gemist = t[RadioTeller.Gemist]
        const schermen = Math.round(t[RadioTeller.Compleet] * 1000 / ms)
        const verlies = binnen + gemist > 0 ? Math.round(gemist * 100 / (binnen + gemist)) : 0
        laatste = [schermen, verlies, k]
        serial.writeLine("schermen/s " + schermen + "  verlies " + verlies + "%  kapot " + k +
            "  halve-weg " + t[RadioTeller.Weggegooid] + "  ongeldig " + t[RadioTeller.Ongeldig] +
            "  wachtrij-vol " + t[RadioTeller.WachtrijVol] + "  pakketten " + binnen)
    }

    /* Toont steeds de gekozen meetwaarde, met eerst de letter. */
    function toonLus() {
        while (true) {
            basic.showString(LETTERS.charAt(weergave))
            basic.showNumber(laatste[weergave])
            basic.pause(300)
        }
    }
}
