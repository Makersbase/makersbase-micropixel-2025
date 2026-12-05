// Simulatie van kleuren.ts en groot.ts in Node (zonder micro:bit).
// Draaien: node proef-cpp/radiogroot/test/groot.test.mjs   (Node 23.2 of nieuwer)
// De test leest de .ts-bestanden zelf, haalt de TypeScript-typen eruit en
// draait precies die code. De C++-functies (stuur, lees, opOntvangst, ...) en
// de MakeCode-Buffer maken we hier na. Een nep-radio laat pakketten vallen,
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
const js = (naam) => stripTypeScriptTypes(readFileSync(new URL('../' + naam, import.meta.url), 'utf8'), { mode: 'transform' })
const KLEUREN_JS = js('kleuren.ts')
const GROOT_JS = js('groot.ts')

// Laadt verse kopieën van kleuren.ts en groot.ts (eigen toestand) met een eigen radio.
function laad(radio) {
    const k = new Function('control', KLEUREN_JS + '\nreturn radiogroot')(control)
    const radio0 = { setGroup: (g) => { radio.hardwareGroep = g } }
    const f = new Function('control', 'radio', 'stuur', 'lees', 'opOntvangst', 'zetGroepByte',
        'wachtrijVol', 'wisWachtrijVol', 'inpakken', 'uitpakken',
        GROOT_JS + '\nreturn { radiogroot, RadioTeller }')
    return f(control, radio0,
        (p) => { radio.lucht.push(MBuf.from(p)); return 0 },
        () => radio.binnen.shift() || null,
        (body) => { radio.body = body },
        (g) => { radio.groepByte = g },
        () => radio.vol || 0, () => { radio.vol = 0 },
        k.inpakken, k.uitpakken)
}
const { inpakken, uitpakken } = new Function('control', KLEUREN_JS + '\nreturn radiogroot')(control)

// Vaste willekeur, zodat een fout altijd terugkomt.
let zaad = 12345
const rnd = () => ((zaad = (Math.imul(zaad, 1103515245) + 12345) >>> 0) / 4294967296)
const rndInt = (n) => Math.floor(rnd() * n)

// Scherm met (hoogstens) c verschillende kleuren; c = 256 is ruis.
function scherm(c) {
    const palet = []
    while (palet.length < c) { const k = rndInt(256); if (!palet.includes(k)) palet.push(k) }
    const b = new MBuf(256)
    for (let i = 0; i < 256; i++) b[i] = palet[i < c ? i : rndInt(c)]   // elke kleur minstens 1x
    return b
}
const telKleuren = (b) => new Set(b).size

// Buffer die een fout geeft bij lezen of schrijven buiten de grenzen.
function streng(buf) {
    return new Proxy(buf, {
        get(t, k) {
            if (typeof k == 'string' && /^\d+$/.test(k) && +k >= t.length) throw new Error('lezen buiten buffer: ' + k)
            const v = Reflect.get(t, k); return typeof v == 'function' ? v.bind(t) : v
        },
        set(t, k, v) {
            if (typeof k == 'string' && /^\d+$/.test(k) && +k >= t.length) throw new Error('schrijven buiten buffer: ' + k)
            t[k] = v; return true
        },
    })
}

let tests = 0
function test(naam, f) { f(); tests++; console.log('ok  ', naam) }

// ---------- inpakken / uitpakken ----------

test('heen en terug: 1-32 kleuren in 1 pakket, exact gelijk', () => {
    for (let t = 0; t < 3000; t++) {
        const c = 1 + (t % 32)
        const b = scherm(c)
        const d = inpakken(b)
        assert.ok(d, `null bij ${c} kleuren`)
        assert.equal(d[0], telKleuren(b))
        assert.equal(d.length, 1 + d[0] + 160)
        assert.ok(2 + d.length <= 195)
        const uit = new MBuf(256)
        assert.ok(uitpakken(streng(d), streng(uit)))
        assert.deepEqual(uit, b)
    }
})

test('33 of meer kleuren: null (ruw versturen)', () => {
    for (const c of [33, 34, 50, 100, 256]) assert.equal(inpakken(scherm(c)), null)
})

test('rare kleurpakketten: nooit buiten de buffer, meestal afgekeurd', () => {
    const uit = new MBuf(256)
    for (let lengte = 0; lengte <= 247; lengte++) {
        for (let t = 0; t < 50; t++) {
            const d = new MBuf(lengte)
            for (let i = 0; i < lengte; i++) d[i] = rndInt(256)
            if (lengte > 0 && t % 2) d[0] = 1 + rndInt(32)    // vaak een geldige n
            const ok = uitpakken(streng(d), streng(uit))
            if (ok) assert.equal(lengte, 1 + d[0] + 160)
        }
    }
    // Pixelnummer >= n wordt afgekeurd.
    const d = inpakken(scherm(5))
    d[1 + 5] = 0xFF                    // eerste pixelbyte: nummers 31 en hoger
    assert.equal(uitpakken(d, uit), false)
})

test('testschermen (main.ts): tekeningen in 1 pakket, ruw in 2', () => {
    const ts = new Function('control', js('testschermen.ts') + '\nreturn testschermen')(control)
    for (let soort = 0; soort < ts.NAMEN.length; soort++) {
        const maten = new Set()
        for (let nr = 0; nr < 256; nr++) {
            const d = inpakken(ts.maak(nr, soort))
            maten.add(d ? 2 + d.length : 0)
        }
        const ruw = soort == ts.PATROON || soort == ts.RUIS
        assert.equal(maten.has(0), ruw, ts.NAMEN[soort])
        if (!ruw) assert.ok(!maten.has(0))
        console.log('     ', ts.NAMEN[soort], ruw ? '2 pakketten van 130 bytes' : 'pakket van ' + [...maten].sort().join('/') + ' bytes')
    }
})

// ---------- zenden en ontvangen ----------

// Zendt `aantal` schermen door een nep-radio en controleert alles.
// kansRuw: deel van de schermen met ruis (>32 kleuren, dus 2 pakketten).
function proef({ aantal, val = 0, dubbel = 0, herstartBij = -1, kansRuw = 0.5 }) {
    const radio = { lucht: [], binnen: [] }
    let zender = laad(radio)
    const ontvanger = laad(radio)
    const getoond = []
    ontvanger.radiogroot.opScherm((b) => getoond.push(MBuf.from(b)))
    const verwacht = []      // schermen waarvan alle pakketten aankwamen
    const lot = []           // per pakket: aangekomen ja/nee
    let gevallen = 0, pakketten = 0, ruw = 0
    for (let k = 0; k < aantal; k++) {
        if (k == herstartBij) zender = laad(radio)    // volgnummer weer 0
        const b = rnd() < kansRuw ? scherm(256) : scherm(1 + rndInt(32))
        const n = zender.radiogroot.stuurScherm(b)
        assert.equal(n, radio.lucht.length)
        pakketten += n
        if (n == 2) ruw++
        let allemaal = true
        for (const p of radio.lucht.splice(0)) {
            const weg = rnd() < val
            lot.push(!weg)
            if (weg) { gevallen++; allemaal = false; continue }
            radio.binnen.push(p)
            if (rnd() < dubbel) radio.binnen.push(MBuf.from(p))
        }
        if (allemaal) verwacht.push(b)
        // Soms de ontvanger pas na een paar pakketten laten lezen (wachtrij).
        if (rnd() < 0.5 || k == aantal - 1) radio.body()
    }
    const T = ontvanger.RadioTeller, t = (s) => ontvanger.radiogroot.teller(s)
    // Alleen gaten TUSSEN aangekomen pakketten zijn te zien (niet aan begin of eind).
    const tussen = lot.slice(lot.indexOf(true), lot.lastIndexOf(true) + 1).filter((x) => !x).length
    return { getoond, verwacht, gevallen, tussen, pakketten, ruw, t, T, ontvanger }
}

test('zonder verlies: alles compleet, niets gemist', () => {
    const r = proef({ aantal: 1000 })          // volgnummer loopt vaak rond
    assert.deepEqual(r.getoond, r.verwacht)
    assert.equal(r.getoond.length, 1000)
    assert.equal(r.t(r.T.Gemist), 0)
    assert.equal(r.t(r.T.Weggegooid), 0)
    assert.equal(r.t(r.T.Ontvangen), r.pakketten)
    assert.ok(r.ruw > 400 && r.ruw < 600)
})

for (const val of [0.01, 0.1, 0.3, 0.6]) {
    test(`verlies ${val * 100}%: alleen hele schermen, tellers kloppen`, () => {
        const r = proef({ aantal: 3000, val })
        assert.deepEqual(r.getoond, r.verwacht)     // inhoud én volgorde
        assert.equal(r.t(r.T.Gemist), r.tussen)
        assert.equal(r.t(r.T.Ontvangen), r.pakketten - r.gevallen)
        assert.equal(r.t(r.T.Ongeldig), 0)
        // Elk ontvangen pakket hoort bij een compleet scherm of is weggegooid
        // (op een laatste wachtende eerste helft na).
        const ruwHeel = r.getoond.filter((b) => telKleuren(b) > 32).length
        const rest = r.t(r.T.Ontvangen) - r.t(r.T.Compleet) - ruwHeel - r.t(r.T.Weggegooid)
        assert.ok(rest == 0 || rest == 1, `rest ${rest}`)
    })
}

test('dubbele pakketten worden genegeerd', () => {
    const r = proef({ aantal: 2000, val: 0.1, dubbel: 0.2 })
    assert.deepEqual(r.getoond, r.verwacht)
    assert.equal(r.t(r.T.Gemist), r.tussen)
})

test('zender start opnieuw: nooit gemengde schermen', () => {
    const r = proef({ aantal: 500, val: 0.05, herstartBij: 237, kansRuw: 1 })
    // Na een herstart kan het gemist-getal niet kloppen (sprong in nummers),
    // maar elk getoond scherm moet nog steeds heel zijn.
    const sleutel = (b) => Buffer.from(b).toString('hex')
    const goed = new Set(r.verwacht.map(sleutel))
    for (const b of r.getoond) assert.ok(goed.has(sleutel(b)))
    assert.ok(r.getoond.length >= r.verwacht.length - 1)
})

test('rare pakketten via de radio: ongeldig, geen crash, geen scherm', () => {
    const radio = { lucht: [], binnen: [] }
    const o = laad(radio)
    let getoond = 0
    o.radiogroot.opScherm(() => getoond++)
    for (let lengte = 0; lengte <= 247; lengte++) {
        const p = new MBuf(lengte)
        for (let i = 0; i < lengte; i++) p[i] = rndInt(256)
        if (lengte > 1) p[1] = 2 + rndInt(5)            // soort 2-6: kleuren of onbekend
        if (lengte > 2 && p[1] == 2) p[2] = 33 + rndInt(200)   // n te groot
        radio.binnen.push(p)
    }
    radio.binnen.push(MBuf.from([8, 1, ...new Array(128).fill(3)]))   // losse tweede helft
    radio.body()
    assert.equal(getoond, 0)
    assert.equal(o.radiogroot.teller(o.RadioTeller.Compleet), 0)
    assert.ok(o.radiogroot.teller(o.RadioTeller.Ongeldig) >= 240)
})

test('resetTellers zet alles op 0', () => {
    const r = proef({ aantal: 100, val: 0.2 })
    r.ontvanger.radiogroot.resetTellers()
    for (const s of [0, 1, 2, 3, 4, 5]) assert.equal(r.t(s), 0)
})

console.log(`${tests} tests geslaagd`)
