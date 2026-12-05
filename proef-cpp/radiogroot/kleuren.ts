/**
 * Inpakken met een kleurtabel: een scherm met hoogstens 32 kleuren past in
 * ÉÉN pakket.
 *
 * DATA (na volgnummer en soort): [n, n kleuren, 160 bytes pixels]
 *   n        aantal kleuren in de tabel (1-32)
 *   kleuren  n bytes: de kleuren (0-255) uit het 256-palet
 *   pixels   256 x 5 bits = 160 bytes; per pixel het nummer in de tabel (0-31).
 *            Pixel i staat op bit i*5, van laag naar hoog (bit 0 = laagste
 *            bit van byte 0); een pixel kan over twee bytes lopen.
 * Totaal max. 1 + 32 + 160 = 193 bytes, met de kop 195 (past in 247).
 *
 * Alleen [i], .length, .fill, .write en control.createBuffer, zodat de test
 * (test/groot.test.mjs) precies deze code in Node kan draaien.
 */
namespace radiogroot {
    const MAX_KLEUREN = 32
    const PIXELBYTES = 160            // 256 * 5 / 8

    let nummerVan: Buffer = null      // kleur -> nummer in de tabel + 1 (0 = nog niet)
    let kleuren: Buffer = null
    let pixels: Buffer = null

    /* Zet de 5 bits van pixel i in bits (die vooraf op 0 moet staan). */
    function zet5(bits: Buffer, i: number, waarde: number) {
        const plek = i * 5
        const byte = plek >> 3
        const schuif = plek & 7
        bits[byte] |= (waarde << schuif) & 0xFF
        if (schuif > 3) bits[byte + 1] |= waarde >> (8 - schuif)
    }

    /* Leest de 5 bits van pixel i. */
    function lees5(bits: Buffer, begin: number, i: number): number {
        const plek = i * 5
        const byte = begin + (plek >> 3)
        const schuif = plek & 7
        let waarde = bits[byte] >> schuif
        if (schuif > 3) waarde |= bits[byte + 1] << (8 - schuif)
        return waarde & 31
    }

    /* Pakt een scherm (256 bytes) in. Geeft null bij meer dan 32 kleuren:
       dan moet het scherm ruw (in twee helften). */
    export function inpakken(beeld: Buffer): Buffer {
        if (!nummerVan) {
            nummerVan = control.createBuffer(256)
            kleuren = control.createBuffer(MAX_KLEUREN)
            pixels = control.createBuffer(PIXELBYTES)
        }
        nummerVan.fill(0)
        pixels.fill(0)
        let n = 0
        for (let i = 0; i < 256; i++) {
            const kleur = beeld[i]
            let nr = nummerVan[kleur]
            if (nr == 0) {
                if (n == MAX_KLEUREN) return null       // kleur 33: past niet
                kleuren[n] = kleur
                n++
                nummerVan[kleur] = n
                nr = n
            }
            zet5(pixels, i, nr - 1)
        }
        const data = control.createBuffer(1 + n + PIXELBYTES)
        data[0] = n
        for (let k = 0; k < n; k++) data[1 + k] = kleuren[k]
        data.write(1 + n, pixels)
        return data
    }

    /* Pakt data uit naar doel (256 bytes). Controleert eerst de lengte en
       daarna elk pixelnummer, zodat een raar pakket nooit buiten een buffer
       leest of schrijft. Geeft false als het niet klopt (doel is dan half
       beschreven: alleen bij true gebruiken). */
    export function uitpakken(data: Buffer, doel: Buffer): boolean {
        if (data.length < 1) return false
        const n = data[0]
        if (n < 1 || n > MAX_KLEUREN || data.length != 1 + n + PIXELBYTES) return false
        const begin = 1 + n
        for (let i = 0; i < 256; i++) {
            const nr = lees5(data, begin, i)
            if (nr >= n) return false
            doel[i] = data[1 + nr]
        }
        return true
    }
}
