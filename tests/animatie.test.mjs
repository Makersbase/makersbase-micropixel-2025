// Test van de animatiefuncties in micropixel.ts, in Node.
// Draaien: node tests/animatie.test.mjs   (Node 22.13 of nieuwer)
// De test leest micropixel.ts zelf, haalt de TypeScript-typen eruit en draait
// precies die code. Het scherm, de radio en de klok zijn nagemaakt: het
// nep-scherm onthoudt elke show(), de klok loopt alleen door bij pauzes.
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import assert from 'node:assert/strict'

const bron = readFileSync(new URL('../micropixel.ts', import.meta.url), 'utf8')
const js = stripTypeScriptTypes(bron, { mode: 'transform' })

// Buffer zoals in MakeCode: write(plek, bron) kopieert een andere buffer.
class PxtBuffer extends Uint8Array {
    write(plek, src) { this.set(src.subarray(0, Math.min(src.length, this.length - plek)), plek) }
}
const buffer = (lijst) => { const b = new PxtBuffer(256); b.set(lijst.slice(0, 256)); return b }

// Nagemaakte klok: pauze laat de tijd lopen. showKost = ms per show().
let nu = 0
let showKost = 0
const basic = { pause: (ms) => { nu += ms } }
const control = { millis: () => nu, micros: () => nu * 1000, waitMicros() {} }

// Nagemaakte strip, met dezelfde helderheidsrekensom als neopixel.ts.
const strip = {
    helder: 128, pixels: new Array(256).fill(0), shows: [],
    setBrightness(b) { this.helder = b & 0xff },
    setPixelColor(p, rgb) {
        if (p < 0 || p >= 256) return
        let r = (rgb >> 16) & 255, g = (rgb >> 8) & 255, b = rgb & 255
        if (this.helder < 255) { r = (r * this.helder) >> 8; g = (g * this.helder) >> 8; b = (b * this.helder) >> 8 }
        this.pixels[p] = (r << 16) | (g << 8) | b
    },
    clear() { this.pixels.fill(0) },
    show() { this.shows.push(this.pixels.slice()); nu += showKost },
}
const neopixel = { create: () => strip }
const radio = { setTransmitPower() {}, onReceivedString() {}, onReceivedNumber() {}, setGroup() {}, sendNumber() {}, sendString() {}, onReceivedBuffer() {}, sendBuffer() {} }
// Het radiodeel (radio256.ts) doet hier niet mee: alleen een lege stand-in.
const beeldRadio = { Verzamelaar: class {}, maakPakketten: () => [] }
const pins = { createBuffer: (n) => new PxtBuffer(n) }
const MathPxt = Object.create(Math)
MathPxt.idiv = (a, b) => Math.trunc(a / b) | 0
MathPxt.randomRange = (a, b) => a

const microPixel = new Function(
    'neopixel', 'radio', 'pins', 'basic', 'control', 'Math', 'DigitalPin', 'NeoPixelMode', 'convertToText', 'beeldRadio',
    js + '\nreturn microPixel')(neopixel, radio, pins, basic, control, MathPxt, { P0: 0 }, { RGB: 1 }, String, beeldRadio)

// mengKleur los, rechtstreeks uit de bron geknipt.
function knip(naam) {
    const begin = js.indexOf('function ' + naam + '(')
    let diepte = 0
    for (let i = js.indexOf('{', begin); i < js.length; i++) {
        if (js[i] == '{') diepte++
        else if (js[i] == '}' && --diepte == 0) return js.slice(begin, i + 1)
    }
}
const mengKleur = new Function(knip('mengKleur') + '\nreturn mengKleur')()

// Zigzag zoals beschreven: even rijen van rechts naar links, oneven van links naar rechts.
const zigzag = (i) => { const r = i >> 4, k = i & 15; return r & 1 ? i : r * 16 + 15 - k }
// Wat er op het scherm staat, per pixel van de tekening (rij * 16 + kolom).
const scherm = (shot = strip.pixels) => Array.from({ length: 256 }, (_, i) => shot[zigzag(i)])
const laatste = () => scherm(strip.shows[strip.shows.length - 1])

let zaad = 4242
const rnd = (n) => Math.floor((zaad = (zaad * 1103515245 + 12345) >>> 0) / 4294967296 * n)
const ruis = () => buffer(Array.from({ length: 256 }, () => rnd(256)))

let geslaagd = 0
function test(naam, f) { f(); geslaagd++; console.log('ok  ' + naam) }

microPixel.helderheid256(255)

// Het palet zoals het scherm het toont: P[k] = led-kleur van kleurnummer k.
microPixel.makePicture256(buffer(Array.from({ length: 256 }, (_, i) => i)))
const P = laatste()
const verwacht = (b) => Array.from(b, (k) => P[k])

test('zigzag: pixel(x, y) komt op de goede led', () => {
    microPixel.colorPixel(1)
    for (let y = 1; y <= 16; y++) for (let x = 1; x <= 16; x++) {
        microPixel.clearSccreen()
        microPixel.pixel(x, y)
        const aan = strip.pixels.map((p, n) => (p ? n : -1)).filter((n) => n >= 0)
        assert.deepEqual(aan, [zigzag((y - 1) * 16 + (x - 1))])
    }
})

test('palet: 0-15 zijn de 16 vaste kleuren', () => {
    assert.deepEqual(P.slice(0, 3), [0x000000, 0xffffff, 0xff0000])
    assert.equal(P[15], 0xff9040)
})

test('mengKleur: gewicht 0 en 256 geven precies a en b, daartussen blijft het ertussen', () => {
    for (let a = 0; a < 256; a++) for (let b = 0; b < 256; b++) {
        const ka = (a << 16) | (b << 8) | a, kb = (b << 16) | (a << 8) | (255 - b)
        assert.equal(mengKleur(ka, kb, 0), ka)
        assert.equal(mengKleur(ka, kb, 256), kb)
        for (const w of [1, 64, 128, 200, 255]) {
            const m = mengKleur(ka, kb, w)
            for (const s of [16, 8, 0]) {
                const x = (m >> s) & 255, lo = Math.min((ka >> s) & 255, (kb >> s) & 255), hi = Math.max((ka >> s) & 255, (kb >> s) & 255)
                assert.ok(x >= lo && x <= hi, `kanaal ${s}: ${x} niet tussen ${lo} en ${hi}`)
            }
        }
    }
})

test('makePicture256 tekent en een korte buffer geeft zwart erachter', () => {
    const B = ruis()
    microPixel.makePicture256(B)
    assert.deepEqual(laatste(), verwacht(B))
    const kort = new PxtBuffer(10); kort.fill(1)
    microPixel.makePicture256(kort)
    assert.deepEqual(laatste(), verwacht([...kort, ...new Array(246).fill(0)]))
})

test('schuiven: 16 stappen geeft weer het origineel, in elke richting', () => {
    const B = ruis()
    for (const f of ['schuifOmhoog', 'schuifOmlaag', 'schuifLinks', 'schuifRechts']) {
        microPixel.makePicture256(B)
        const n = strip.shows.length
        microPixel[f](16, 0)
        assert.equal(strip.shows.length - n, 16, f + ': één show per stap')
        assert.deepEqual(laatste(), verwacht(B), f)
    }
})

test('schuiven: één pixel gaat de goede kant op, ook over de rand', () => {
    const k = 2   // rood, op zwart
    const gevallen = [
        ['schuifOmhoog', 7, 7, 6, 7], ['schuifOmhoog', 0, 5, 15, 5],
        ['schuifOmlaag', 7, 7, 8, 7], ['schuifOmlaag', 15, 5, 0, 5],
        ['schuifLinks', 7, 7, 7, 6], ['schuifLinks', 3, 0, 3, 15],
        ['schuifRechts', 7, 7, 7, 8], ['schuifRechts', 3, 15, 3, 0],
    ]
    for (const [f, r, c, r2, c2] of gevallen) {
        const B = new PxtBuffer(256); B[r * 16 + c] = k
        microPixel.makePicture256(B)
        microPixel[f](1, 0)
        const E = new PxtBuffer(256); E[r2 * 16 + c2] = k
        assert.deepEqual(laatste(), verwacht(E), `${f} vanaf (${r},${c})`)
    }
})

test('schuiven: links + rechts en omhoog + omlaag heffen elkaar op; wachttijd per stap', () => {
    const B = ruis()
    microPixel.makePicture256(B)
    const t0 = nu
    microPixel.schuifLinks(3, 50); microPixel.schuifOmhoog(5, 10)
    assert.equal(nu - t0, 3 * 50 + 5 * 10)
    const E = Array.from({ length: 256 }, (_, i) => B[(((i >> 4) + 5) & 15) * 16 + (((i & 15) + 3) & 15)])
    assert.deepEqual(laatste(), verwacht(E))
    microPixel.schuifRechts(3, 0); microPixel.schuifOmlaag(5, 0)
    assert.deepEqual(laatste(), verwacht(B))
})

test('vervagen: begint bij het oude beeld, eindigt bij het nieuwe, ertussen geleidelijk', () => {
    for (const kost of [0, 8, 30]) {
        showKost = kost
        const A = ruis(), B = ruis()
        microPixel.makePicture256(A)
        const n = strip.shows.length, t0 = nu
        microPixel.vervaagNaar(B, 400)
        const beelden = strip.shows.slice(n).map((s) => scherm(s))
        assert.deepEqual(beelden[0], verwacht(A), 'eerste tussenbeeld = oud beeld')
        assert.deepEqual(beelden[beelden.length - 1], verwacht(B), 'laatste = nieuw beeld')
        assert.ok(nu - t0 >= 400 && nu - t0 <= 400 + 21 + 2 * kost, `duur ${nu - t0} ms bij show ${kost} ms`)
        if (kost == 0) assert.equal(beelden.length, 21, '400 ms / 20 ms + eindbeeld')
        // Per pixel en kanaal: stapjes alleen in de richting van het nieuwe beeld.
        for (let i = 0; i < 256; i++) for (const s of [16, 8, 0]) {
            const reeks = beelden.map((b) => (b[i] >> s) & 255)
            const omhoog = reeks[reeks.length - 1] >= reeks[0]
            for (let j = 1; j < reeks.length; j++) assert.ok(omhoog ? reeks[j] >= reeks[j - 1] : reeks[j] <= reeks[j - 1])
        }
    }
    showKost = 0
})

test('vervagen met 0 ms tekent meteen het nieuwe beeld; daarna is het het huidige beeld', () => {
    const B = ruis()
    const n = strip.shows.length
    microPixel.vervaagNaar(B, 0)
    assert.equal(strip.shows.length - n, 1)
    assert.deepEqual(laatste(), verwacht(B))
    microPixel.schuifOmhoog(16, 0)
    assert.deepEqual(laatste(), verwacht(B))
})

test('helderheid256 tekent meteen opnieuw met de nieuwe helderheid; 300 wordt 255', () => {
    const B = ruis()
    microPixel.makePicture256(B)
    const n = strip.shows.length
    microPixel.helderheid256(64)
    assert.equal(strip.shows.length - n, 1)
    const zacht = (c) => (((((c >> 16) & 255) * 64) >> 8) << 16) | (((((c >> 8) & 255) * 64) >> 8) << 8) | (((c & 255) * 64) >> 8)
    assert.deepEqual(laatste(), verwacht(B).map(zacht))
    microPixel.helderheid256(300)
    assert.deepEqual(laatste(), verwacht(B))
})

test('schermLeeg256 en clearSccreen: zwart, met show, en huidig leeg', () => {
    for (const f of ['schermLeeg256', 'clearSccreen']) {
        microPixel.makePicture256(ruis())
        const n = strip.shows.length
        microPixel[f]()
        assert.equal(strip.shows.length - n, 1, f + ' doet show')
        assert.ok(laatste().every((p) => p == 0))
        microPixel.helderheid256(255)
        assert.ok(laatste().every((p) => p == 0), f + ': huidig is leeg')
    }
})

test('makePicture (16 kleuren) en scrollUp werken huidig bij', () => {
    const tekst = Array.from({ length: 256 }, () => '0123456789ABCDEF'[rnd(16)]).join('')
    const B = Array.from(tekst, (c) => parseInt(c, 16))
    microPixel.makePicture(tekst)
    microPixel.helderheid256(255)
    assert.deepEqual(laatste(), verwacht(B))
    microPixel.scrollUp(tekst, 0)   // eindigt na 16 rijen weer bij het begin
    microPixel.schuifOmhoog(1, 0)
    assert.deepEqual(laatste(), verwacht(Array.from({ length: 256 }, (_, i) => B[(i + 16) & 255])))
})

console.log(`\n${geslaagd} tests geslaagd`)
