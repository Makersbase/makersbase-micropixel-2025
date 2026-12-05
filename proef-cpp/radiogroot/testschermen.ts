/**
 * Testschermen met bekende inhoud, voor het testprogramma (main.ts).
 * Byte 0 = schermnummer (0-255), byte 1 = soort testscherm. De ontvanger
 * maakt met die twee bytes hetzelfde scherm na en vergelijkt het.
 */
namespace testschermen {
    export const PATROON = 0

    /* Patroon: elke byte anders en afhankelijk van het nummer, zodat
       verschoven of gemengde helften altijd opvallen. */
    function patroon(nr: number): Buffer {
        const b = control.createBuffer(256)
        for (let i = 2; i < 256; i++) b[i] = (nr * 7 + i * 13) & 0xFF
        return b
    }

    /* Maakt testscherm `nr` van soort `soort`. */
    export function maak(nr: number, soort: number): Buffer {
        const b = patroon(nr)
        b[0] = nr & 0xFF
        b[1] = soort
        return b
    }

    /* true als het ontvangen scherm precies klopt. */
    export function klopt(beeld: Buffer): boolean {
        return beeld.length == 256 && beeld[1] == PATROON && beeld.equals(maak(beeld[0], beeld[1]))
    }
}
