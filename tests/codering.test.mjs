// Test van radio256.ts (inpakken, knippen, verzamelen, uitpakken) in Node.
// Draaien: node tests/codering.test.mjs   (Node 23.2 of nieuwer)
// De test leest radio256.ts zelf, haalt de TypeScript-typen eruit en draait
// precies die code. control.createBuffer en Math.idiv bestaan in MakeCode;
// hier maken we ze na met Node-Buffers.
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import assert from 'node:assert/strict'

const bron = readFileSync(new URL('../radio256.ts', import.meta.url), 'utf8')
const js = stripTypeScriptTypes(bron, { mode: 'transform' })
const control = { createBuffer: (n) => Buffer.alloc(n) }
const MathPxt = Object.create(Math)
MathPxt.idiv = (a, b) => Math.trunc(a / b) | 0
const beeldRadio = new Function('control', 'Math', js + '\nreturn beeldRadio')(control, MathPxt)

// Vaste willekeur, zodat een fout altijd terugkomt.
let zaad = 12345
const rnd = () => ((zaad = (Math.imul(zaad, 1103515245) + 12345) >>> 0) / 4294967296)
const rndInt = (n) => Math.floor(rnd() * n)

const ruis = () => { const b = Buffer.alloc(256); for (let i = 0; i < 256; i++) b[i] = rndInt(256); return b }
const effen = (k) => Buffer.alloc(256, k)
function pixelArt() {
    // Achtergrond met een paar vlakken en losse pixels, zoals een tekening.
    const b = effen(rndInt(256))
    for (let v = 0; v < 4; v++) {
        const x0 = rndInt(12), y0 = rndInt(12), w = 2 + rndInt(5), h = 2 + rndInt(5), k = rndInt(256)
        for (let y = y0; y < Math.min(16, y0 + h); y++) for (let x = x0; x < Math.min(16, x0 + w); x++) b[y * 16 + x] = k
    }
    for (let p = 0; p < 6; p++) b[rndInt(256)] = rndInt(256)
    return b
}
function metRuns(runs) {
    // Precies `runs` stukken van dezelfde kleur.
    const b = Buffer.alloc(256)
    for (let i = 0; i < 256; i++) b[i] = Math.min(i, runs - 1) & 1 ? 7 : 3
    return b
}
// Een vaste "typische" pixel-art: hartje op zwarte achtergrond.
const hart = [
    '................', '................', '...RR.....RR....', '..RRRR...RRRR...',
    '.RRRRRR.RRRRRR..', '.RRWRRRRRRRRRR..', '.RRWRRRRRRRRRR..', '.RRRRRRRRRRRRR..',
    '..RRRRRRRRRRR...', '...RRRRRRRRR....', '....RRRRRRR.....', '.....RRRRR......',
    '......RRR.......', '.......R........', '................', '................']
const hartBeeld = Buffer.from(hart.join('').split('').map((c) => (c == 'R' ? 2 : c == 'W' ? 1 : 0)))

// Stuurt een beeld door een "radio" die pakketten kan laten vallen of dubbel geven.
function verstuur(v, beeld, id, { keer = 1, val = 0, dubbel = 0 } = {}) {
    const pakketten = beeldRadio.maakPakketten(beeld, id)
    for (const p of pakketten) assert.ok(p.length <= 19, 'pakket te lang')
    const getoond = []
    for (let k = 0; k < keer; k++) {
        for (const p of pakketten) {
            if (rnd() < val) continue
            const n = rnd() < dubbel ? 2 : 1
            for (let d = 0; d < n; d++) {
                const r = v.ontvang(Buffer.from(p))
                if (r) getoond.push(Buffer.from(r))
            }
        }
    }
    return { pakketten: pakketten.length, getoond }
}

let tests = 0
function test(naam, f) { f(); tests++; console.log('ok  ', naam) }

test('codeer/decodeer heen en terug', () => {
    for (let t = 0; t < 2000; t++) {
        const b = t % 3 == 0 ? ruis() : t % 3 == 1 ? pixelArt() : metRuns(1 + rndInt(200))
        const c = beeldRadio.codeer(b)
        if (c) {
            const uit = Buffer.alloc(256)
            assert.ok(beeldRadio.decodeer(c, c.length, uit))
            assert.deepEqual(uit, b)
            assert.ok(c.length < 256)
        }
    }
})

test('grens ruw/RLE: 127 runs gecodeerd, 128 runs ruw', () => {
    assert.equal(beeldRadio.codeer(metRuns(127)).length, 254)
    assert.equal(beeldRadio.codeer(metRuns(128)), null)
    assert.equal(beeldRadio.maakPakketten(metRuns(127), 1).length, 16)
    assert.equal(beeldRadio.maakPakketten(metRuns(128), 1)[0][2], beeldRadio.SOORT_RUW)
})

test('slechtste geval (elke pixel anders) en ruis: ruw, 16 pakketten', () => {
    const b = Buffer.alloc(256); for (let i = 0; i < 256; i++) b[i] = i & 1
    for (const beeld of [b, ruis()]) {
        const v = new beeldRadio.Verzamelaar()
        const r = verstuur(v, beeld, 9)
        assert.equal(r.pakketten, 16)
        assert.equal(r.getoond.length, 1)
        assert.deepEqual(r.getoond[0], beeld)
    }
})

test('effen schermen, alle kleuren: 1 pakket', () => {
    const v = new beeldRadio.Verzamelaar()
    for (let k = 0; k < 256; k++) {
        const r = verstuur(v, effen(k), k)
        assert.equal(r.pakketten, 1)
        assert.deepEqual(r.getoond, [effen(k)])
    }
})

test('2x sturen zonder verlies: precies 1x tekenen', () => {
    const v = new beeldRadio.Verzamelaar()
    for (let id = 0; id < 300; id++) {
        const b = pixelArt()
        const r = verstuur(v, b, id & 255, { keer: 2 })
        assert.equal(r.getoond.length, 1)
        assert.deepEqual(r.getoond[0], b)
    }
})

test('wegvallen + dubbel + 2x sturen: nooit een fout beeld, nooit 2x', () => {
    for (const val of [0.05, 0.2, 0.5]) {
        let goed = 0, totaal = 0
        const v = new beeldRadio.Verzamelaar()
        for (let id = 0; id < 3000; id++) {
            const b = id % 2 ? pixelArt() : ruis()
            const r = verstuur(v, b, id & 255, { keer: 2, val, dubbel: 0.2 })
            assert.ok(r.getoond.length <= 1)
            if (r.getoond.length) { assert.deepEqual(r.getoond[0], b); goed++ }
            totaal++
        }
        console.log(`      ${Math.round(val * 100)}% verlies, 2x sturen: ${goed}/${totaal} beelden getoond`)
    }
})

test('half beeld + nieuw beeld: half beeld vervalt, nieuw komt goed door', () => {
    const v = new beeldRadio.Verzamelaar()
    const a = ruis(), b = ruis()
    const pa = beeldRadio.maakPakketten(a, 5)
    for (let i = 0; i < 8; i++) assert.equal(v.ontvang(pa[i]), null)
    const r = verstuur(v, b, 6)
    assert.deepEqual(r.getoond, [b])
    // De rest van het oude beeld daarna mag niets opleveren dat fout is.
    for (let i = 8; i < 16; i++) assert.equal(v.ontvang(pa[i]), null)
})

test('oud id (laatst getoond) wordt genegeerd', () => {
    const v = new beeldRadio.Verzamelaar()
    const a = pixelArt()
    assert.equal(verstuur(v, a, 40).getoond.length, 1)
    assert.equal(verstuur(v, pixelArt(), 40).getoond.length, 0)
})

test('zender herstart (id begint opnieuw): beelden komen gewoon door', () => {
    const v = new beeldRadio.Verzamelaar()
    for (let id = 200; id < 210; id++) assert.equal(verstuur(v, pixelArt(), id).getoond.length, 1)
    for (let id = 3; id < 10; id++) assert.equal(verstuur(v, pixelArt(), id).getoond.length, 1)
})

test('rommel (willekeurige buffers): geen fout, en de volgende tekening klopt', () => {
    const v = new beeldRadio.Verzamelaar()
    let getekend = 0
    for (let t = 0; t < 200000; t++) {
        const n = rndInt(21)
        const p = Buffer.alloc(n); for (let i = 0; i < n; i++) p[i] = rndInt(256)
        if (rnd() < 0.5 && n > 2) p[2] = 0xA0 + rndInt(2)
        if (v.ontvang(p)) getekend++
    }
    console.log(`      ${getekend} van 200000 rommelpakketten gaven toevallig een geldig beeld`)
    const b = pixelArt()
    assert.deepEqual(verstuur(v, b, 77, { keer: 2 }).getoond, [b])
})

// Aantal pakketten per soort beeld.
const gem = (f) => { let s = 0; for (let i = 0; i < 1000; i++) s += beeldRadio.maakPakketten(f(), 1).length; return (s / 1000).toFixed(1) }
console.log('\nPakketten per beeld:')
console.log('  effen scherm       ', beeldRadio.maakPakketten(effen(3), 1).length)
console.log('  hartje (pixel-art) ', beeldRadio.maakPakketten(hartBeeld, 1).length, `(${beeldRadio.codeer(hartBeeld).length} bytes)`)
console.log('  pixel-art (gem.)   ', gem(pixelArt))
console.log('  ruis               ', gem(ruis))
console.log(`\n${tests} tests geslaagd`)
