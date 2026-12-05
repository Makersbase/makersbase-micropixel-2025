/**
 * Testschermen met bekende inhoud, voor het testprogramma (main.ts).
 * Byte 0 = schermnummer (0-255), byte 1 = soort testscherm. De ontvanger
 * maakt met die twee bytes hetzelfde scherm na en vergelijkt het.
 * De tekeningen schuiven elk scherm 1 pixel op, zodat elk scherm anders is.
 *
 *   soort      kleuren   gaat als
 *   HART       <= 5      1 pakket (kleurtabel)
 *   REGENBOOG  <= 18     1 pakket (kleurtabel)
 *   VERLOOP    <= 32     1 pakket (kleurtabel)
 *   PATROON    256       2 pakketten (ruw)
 *   RUIS       ~160      2 pakketten (ruw)
 */
namespace testschermen {
    export const HART = 0
    export const REGENBOOG = 1
    export const VERLOOP = 2
    export const PATROON = 3
    export const RUIS = 4
    export const NAMEN = ["hart", "regenboog", "verloop", "patroon", "ruis"]

    const HARTJE = [
        "................", "................", "...RR.....RR....", "..RRRR...RRRR...",
        ".RRRRRR.RRRRRR..", ".RRWRRRRRRRRRR..", ".RRWRRRRRRRRRR..", ".RRRRRRRRRRRRR..",
        "..RRRRRRRRRRR...", "...RRRRRRRRR....", "....RRRRRRR.....", ".....RRRRR......",
        "......RRR.......", ".......R........", "................", "................"]

    /* Kleur van pixel j (0-255) van een tekening (traag: alleen voor basis). */
    function tekening(soort: number, j: number): number {
        const x = j & 15
        const y = j >> 4
        if (soort == HART) {
            const c = HARTJE[y].charAt(x)
            return c == "R" ? 2 : c == "W" ? 1 : 0
        }
        if (soort == REGENBOOG) return 40 + ((x + y) & 15) * 3     // 16 kleuren
        return 100 + (x * 2 + y) % 30                              // 30 kleuren
    }

    /* De drie tekeningen, één keer uitgerekend (anders kost elk scherm veel tijd). */
    let basis: Buffer[] = null
    function basisTekening(soort: number): Buffer {
        if (!basis) {
            basis = []
            for (let s = HART; s <= VERLOOP; s++) {
                const b = control.createBuffer(256)
                for (let j = 0; j < 256; j++) b[j] = tekening(s, j)
                basis.push(b)
            }
        }
        return basis[soort]
    }

    /* Ruis: vaste reeks per schermnummer (zo kan de ontvanger hem namaken). */
    function ruis(b: Buffer, nr: number) {
        let s = nr + 1
        for (let i = 2; i < 256; i++) {
            s = (s * 75 + 74) % 65537
            b[i] = s & 0xFF
        }
    }

    /* Maakt testscherm `nr` van soort `soort`. */
    export function maak(nr: number, soort: number): Buffer {
        const b = control.createBuffer(256)
        if (soort == PATROON) {
            for (let i = 2; i < 256; i++) b[i] = (nr * 7 + i * 13) & 0xFF
        } else if (soort == RUIS) {
            ruis(b, nr)
        } else {
            const t = basisTekening(soort)
            for (let i = 2; i < 256; i++) b[i] = t[(i + nr) & 0xFF]
        }
        b[0] = nr & 0xFF
        b[1] = soort
        return b
    }

    /* true als het ontvangen scherm precies klopt. */
    export function klopt(beeld: Buffer): boolean {
        return beeld.length == 256 && beeld[1] <= RUIS && beeld.equals(maak(beeld[0], beeld[1]))
    }
}
