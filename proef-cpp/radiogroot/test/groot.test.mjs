// Simulatie van groot.ts in Node (zonder micro:bit).
// Draaien: node proef-cpp/radiogroot/test/groot.test.mjs   (Node 23.2 of nieuwer)
// De test leest groot.ts zelf, haalt de TypeScript-typen eruit en draait
// precies die code. De C++-functies (stuur, lees, opOntvangst) en de
// MakeCode-Buffer maken we hier na. Een nep-radio laat pakketten vallen,
// geeft ze dubbel, of laat de zender opnieuw opstarten.
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import assert from 'node:assert/strict'

// MakeCode-Buffer: slice(begin, lengte) en write(plek, buffer).
class MBuf extends Uint8Array {
    slice(begin = 0, lengte = this.length - begin) {
        const r = new MBuf(Math.max(0, Math.min(lengte, this.length - begin)))
        r.set(this.subarray(begin, begin + r.length))
        return r
    }
    write(plek, bron) {
        this.set(bron.subarray(0, Math.min(bron.length, this.length - plek)), plek)
    }
}
const control = { createBuffer: (n) => new MBuf(n) }

// Laadt een verse kopie van groot.ts (eigen toestand) met een eigen radio.
function laad(radio) {
    const bron = readFileSync(new URL('../groot.ts', import.meta.url), 'utf8')
    const js = stripTypeScriptTypes(bron, { mode: 'transform' })
    const radio0 = { setGroup: (g) => { radio.hardwareGroep = g } }
    const f = new Function('control', 'radio', 'stuur', 'lees', 'opOntvangst', 'zetGroepByte',
        'wachtrijVol', 'wisWachtrijVol',
        js + '\nreturn { radiogroot, RadioTeller }')
    return f(control, radio0,
        (p) => { radio.lucht.push(MBuf.from(p)); return 0 },
        () => radio.binnen.shift() || null,
        (body) => { radio.body = body },
        (g) => { radio.groepByte = g },
        () => radio.vol || 0, () => { radio.vol = 0 })
}

// Vaste willekeur, zodat een fout altijd terugkomt.
let zaad = 12345
const rnd = () => ((zaad = (Math.imul(zaad, 1103515245) + 12345) >>> 0) / 4294967296)

// Scherm k: bytes 0-1 = k, de rest hangt af van k en de plek.
function testScherm(k) {
    const b = new MBuf(256)
    for (let i = 0; i < 256; i++) b[i] = (k * 7 + i * 13) & 0xFF
    b[0] = k & 0xFF
    b[1] = k >> 8
    return b
}

let tests = 0
function test(naam, f) { f(); tests++; console.log('ok  ', naam) }

// Zendt `aantal` schermen door een nep-radio en controleert alles.
function proef({ aantal, val = 0, dubbel = 0, herstartBij = -1 }) {
    const radio = { lucht: [], binnen: [] }
    let zender = laad(radio)
    const ontvanger = laad(radio)
    const getoond = []
    ontvanger.radiogroot.opScherm((b) => getoond.push(b[0] + (b[1] << 8)))
    let verwacht = []         // schermen waarvan beide helften aankwamen
    let gevallen = 0
    const lot = []           // per pakket: aangekomen ja/nee
    for (let k = 0; k < aantal; k++) {
        if (k == herstartBij) zender = laad(radio)    // volgnummer weer 0
        zender.radiogroot.stuurScherm(testScherm(k))
        const aangekomen = []
        for (const p of radio.lucht.splice(0)) {
            const weg = rnd() < val
            lot.push(!weg)
            if (weg) { gevallen++; continue }
            radio.binnen.push(p)
            if (rnd() < dubbel) radio.binnen.push(MBuf.from(p))
            aangekomen.push(p[1])
        }
        if (aangekomen.includes(0) && aangekomen.includes(1)) verwacht.push(k)
        // Soms de ontvanger pas na een paar pakketten laten lezen (wachtrij).
        if (rnd() < 0.5 || k == aantal - 1) radio.body()
    }
    // Elk getoond scherm moet precies kloppen (geen gemengde helften).
    const T = ontvanger.RadioTeller, t = (s) => ontvanger.radiogroot.teller(s)
    // Alleen gaten TUSSEN aangekomen pakketten zijn te zien (niet aan begin of eind).
    const tussen = lot.slice(lot.indexOf(true), lot.lastIndexOf(true) + 1).filter((x) => !x).length
    return { radio, getoond, verwacht, gevallen, tussen, t, T, ontvanger }
}

test('zonder verlies: alles compleet, niets gemist', () => {
    const r = proef({ aantal: 1000 })          // 2000 pakketten: volgnummer loopt vaak rond
    assert.deepEqual(r.getoond, r.verwacht)
    assert.equal(r.getoond.length, 1000)
    assert.equal(r.t(r.T.Gemist), 0)
    assert.equal(r.t(r.T.Weggegooid), 0)
    assert.equal(r.t(r.T.Ontvangen), 2000)
})

for (const val of [0.01, 0.1, 0.3, 0.6]) {
    test(`verlies ${val * 100}%: alleen hele schermen, tellers kloppen`, () => {
        const r = proef({ aantal: 3000, val })
        assert.deepEqual(r.getoond, r.verwacht)
        assert.equal(r.t(r.T.Gemist), r.tussen)
        assert.equal(r.t(r.T.Ontvangen), 6000 - r.gevallen)
        // Elk ontvangen pakket is deel van een compleet scherm of weggegooid
        // (op de laatste wachtende eerste helft na).
        const rest = r.t(r.T.Ontvangen) - 2 * r.t(r.T.Compleet) - r.t(r.T.Weggegooid)
        assert.ok(rest == 0 || rest == 1, `rest ${rest}`)
        assert.equal(r.t(r.T.Ongeldig), 0)
    })
}

test('dubbele pakketten worden genegeerd', () => {
    const r = proef({ aantal: 2000, val: 0.1, dubbel: 0.2 })
    assert.deepEqual(r.getoond, r.verwacht)
    assert.equal(r.t(r.T.Gemist), r.tussen)
})

test('zender start opnieuw: nooit gemengde schermen', () => {
    const r = proef({ aantal: 500, val: 0.05, herstartBij: 237 })
    // Na een herstart kan het gemist-getal niet kloppen (sprong in nummers),
    // maar elk getoond scherm moet nog steeds heel zijn.
    for (const k of r.getoond) assert.ok(r.verwacht.includes(k))
    assert.ok(r.getoond.length >= r.verwacht.length - 1)
})

test('rare pakketten: ongeldig, geen crash', () => {
    const radio = { lucht: [], binnen: [] }
    const o = laad(radio)
    const getoond = []
    o.radiogroot.opScherm((b) => getoond.push(1))
    radio.binnen.push(new MBuf(0), MBuf.from([5]), MBuf.from([6, 0, 1, 2]), MBuf.from([7, 9]),
        new MBuf(247), MBuf.from([8, 1, ...new Array(128).fill(3)]))
    radio.body()
    assert.equal(getoond.length, 0)
    assert.equal(o.radiogroot.teller(o.RadioTeller.Compleet), 0)
    assert.ok(o.radiogroot.teller(o.RadioTeller.Ongeldig) >= 4)
})

test('resetTellers zet alles op 0', () => {
    const r = proef({ aantal: 100, val: 0.2 })
    r.ontvanger.radiogroot.resetTellers()
    for (const s of [0, 1, 2, 3, 4, 5]) assert.equal(r.t(s), 0)
})

console.log(`${tests} tests geslaagd`)
