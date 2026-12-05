// Snel een tekening van 256 kleuren (Buffer van 256 bytes) via de radio.
// Dit bestand bevat alleen rekenwerk: inpakken, knippen, verzamelen en
// uitpakken. Het zenden en tekenen staat in micropixel.ts.
// Er wordt hier alleen met [i], .length en control.createBuffer gewerkt,
// zodat de test (tests/codering.test.mjs) precies deze code in Node kan
// draaien.
//
// PAKKET (max. 19 bytes, de grens van radio.sendBuffer):
//   byte 0   beeld-id (0-255, loopt op per beeld)
//   byte 1   bovenste 4 bits: pakketnummer (0-15)
//            onderste 4 bits: aantal pakketten - 1 (0-15)
//   byte 2   soort: 0xA1 = run-length, 0xA0 = ruw (herkenteken + vlag)
//   byte 3+  data, 16 bytes per pakket; alleen het laatste mag korter zijn
//
// RUN-LENGTH: paren (aantal - 1, kleur), dus een rij van 1-256 dezelfde
// kleuren kost 2 bytes. Wordt dat 256 bytes of meer, dan gaat het beeld ruw.

namespace beeldRadio {
    export const KOP = 3            // bytes kopje per pakket
    export const DATA = 16          // databytes per pakket
    export const SOORT_RUW = 0xA0
    export const SOORT_RLE = 0xA1

    /* Run-length-codering. Geeft null als de paren niet korter zijn dan
       het ruwe beeld (256 bytes): dan stuur je ruw. Eerst tellen, dan pas
       een buffer van precies de goede maat maken. */
    export function codeer(beeld: Buffer): Buffer {
        let runs = 0
        let i = 0
        while (i < 256) {
            let j = i + 1
            while (j < 256 && beeld[j] == beeld[i]) j++
            runs++
            i = j
        }
        if (runs * 2 >= 256) return null
        const uit = control.createBuffer(runs * 2)
        let p = 0
        i = 0
        while (i < 256) {
            let j = i + 1
            while (j < 256 && beeld[j] == beeld[i]) j++
            uit[p] = j - i - 1
            uit[p + 1] = beeld[i]
            p += 2
            i = j
        }
        return uit
    }

    /* Pakt de paren uit in doel (256 bytes). Geeft false als het niet
       precies 256 pixels oplevert: dan is er iets mis en tekenen we niet. */
    export function decodeer(data: Buffer, lengte: number, doel: Buffer): boolean {
        if (lengte & 1) return false
        let pos = 0
        for (let p = 0; p < lengte; p += 2) {
            const aantal = data[p] + 1
            if (pos + aantal > 256) return false
            const kleur = data[p + 1]
            for (let k = 0; k < aantal; k++) doel[pos + k] = kleur
            pos += aantal
        }
        return pos == 256
    }

    /* Knipt een beeld in pakketten met kopje. Gecodeerd als dat korter is,
       anders ruw. */
    export function maakPakketten(beeld: Buffer, id: number): Buffer[] {
        let data = codeer(beeld)
        let soort = SOORT_RLE
        if (!data) {
            data = beeld
            soort = SOORT_RUW
        }
        const lengte = data.length
        const aantal = Math.idiv(lengte + DATA - 1, DATA)
        const pakketten: Buffer[] = []
        for (let nr = 0; nr < aantal; nr++) {
            const begin = nr * DATA
            const stuk = Math.min(DATA, lengte - begin)
            const pakket = control.createBuffer(KOP + stuk)
            pakket[0] = id & 255
            pakket[1] = (nr << 4) | (aantal - 1)
            pakket[2] = soort
            for (let k = 0; k < stuk; k++) pakket[KOP + k] = data[begin + k]
            pakketten.push(pakket)
        }
        return pakketten
    }

    /* Verzamelt de pakketten van de ontvanger. ontvang() geeft het complete
       beeld (256 bytes) terug zodra alle pakketten van één beeld-id binnen
       zijn, en anders null.
       - Een ander beeld-id dan het lopende: het halve beeld vervalt en we
         beginnen opnieuw. Radio van één zender komt op volgorde binnen, dus
         een ander id is altijd een nieuw beeld (ook na een herstart van de
         zender, als die weer bij 0 begint).
       - Hetzelfde id als het laatst getoonde beeld: oud of dubbel (2x sturen),
         dus negeren.
       - Een pakket dat al binnen is: negeren. */
    export class Verzamelaar {
        data: Buffer            // gecodeerde (of ruwe) data, max. 256 bytes
        beeld: Buffer           // het uitgepakte beeld
        id: number              // lopend beeld-id, -1 = geen
        getoond: number         // id van het laatst complete beeld, -1 = geen
        aantal: number
        soort: number
        binnen: number          // bitmasker: welke pakketten er al zijn
        lengte: number          // totale datalengte, bekend na het laatste pakket

        constructor() {
            this.data = control.createBuffer(256)
            this.beeld = control.createBuffer(256)
            this.id = -1
            this.getoond = -1
            this.aantal = 0
            this.soort = 0
            this.binnen = 0
            this.lengte = 0
        }

        /* true als dit pakket een nieuw beeld begint (voor de tijdmeting). */
        isNieuw(pakket: Buffer): boolean {
            return pakket.length > KOP && pakket[0] != this.id && pakket[0] != this.getoond
        }

        ontvang(pakket: Buffer): Buffer {
            const n = pakket.length
            if (n <= KOP || n > KOP + DATA) return null
            const soort = pakket[2]
            if (soort != SOORT_RUW && soort != SOORT_RLE) return null
            const id = pakket[0]
            const nr = pakket[1] >> 4
            const aantal = (pakket[1] & 15) + 1
            if (nr >= aantal) return null
            const stuk = n - KOP
            // Alleen het laatste pakket mag korter zijn dan 16 bytes.
            if (nr < aantal - 1 && stuk != DATA) return null
            if (id == this.getoond) return null
            if (id != this.id) {
                this.id = id
                this.aantal = aantal
                this.soort = soort
                this.binnen = 0
                this.lengte = 0
            } else if (aantal != this.aantal || soort != this.soort) {
                // Klopt niet met de eerdere pakketten van dit id: weggooien.
                this.id = -1
                return null
            }
            const bit = 1 << nr
            if (this.binnen & bit) return null
            this.binnen |= bit
            const begin = nr * DATA
            for (let k = 0; k < stuk; k++) this.data[begin + k] = pakket[KOP + k]
            if (nr == aantal - 1) this.lengte = begin + stuk
            if (this.binnen != (1 << aantal) - 1) return null

            // Compleet: uitpakken.
            this.id = -1
            this.getoond = id
            if (soort == SOORT_RUW) {
                if (this.lengte != 256) return null
                for (let k = 0; k < 256; k++) this.beeld[k] = this.data[k]
            } else if (!decodeer(this.data, this.lengte, this.beeld)) {
                return null
            }
            return this.beeld
        }
    }
}
