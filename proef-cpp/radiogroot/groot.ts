/**
 * Een heel scherm (256 bytes) in 2 pakketten van [deel, 128 bytes].
 */
namespace radiogroot {
    const HELFT = 128

    export function stuurScherm(beeld: Buffer) {
        for (let deel = 0; deel < 2; deel++) {
            const p = control.createBuffer(1 + HELFT)
            p[0] = deel
            p.write(1, beeld.slice(deel * HELFT, HELFT))
            stuur(p)
        }
    }

    export function opScherm(klaar: (beeld: Buffer) => void) {
        const beeld = control.createBuffer(256)
        let binnen = 0
        opOntvangst(function () {
            let p = lees()
            while (p) {
                if (p.length == 1 + HELFT && p[0] < 2) {
                    beeld.write(p[0] * HELFT, p.slice(1))
                    binnen |= 1 << p[0]
                    if (binnen == 3) {
                        binnen = 0
                        klaar(beeld)
                    }
                }
                p = lees()
            }
        })
    }
}
