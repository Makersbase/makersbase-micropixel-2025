// Eigen blokken van de Makersbase: de oranje categorie microPixel.
// Let op: verander geen functienamen, anders breken projecten die deze
// extensie al gebruiken. De tekst op een blok mag wel anders.

//% color="#FFA500" weight=110
namespace microPixel {

    /* Zet alle kleuren in de juiste volgorde in een lijst.
       16 kleuren: in een tekening 0-9 en daarna A-F (hexadecimaal), dus één
       teken per pixel en precies een half byte per kleur.
       A donkerrood, B cyaan, C lichtblauw, D bruin, E grijs, F warm wit. */
    const kleuren = [0x000000, 0xFFFFFF, 0xFF0000, 0xFF00FF, 0xFFA500, 0xFFFF00, 0x8a2be2, 0x00FF00, 0x0000FF, 0x4b0082,
                     0x400000, 0x00FFFF, 0x2080FF, 0x501800, 0x202020, 0xFF9040];
    let strip       = neopixel.create(DigitalPin.P0, 256, NeoPixelMode.RGB);
    let plaatje     = {};
    let snelheid    = 20;
    let radiokanaal = 11;
    let schermenx   = 1;
    let schermeny   = 1;
    let pixelkleur  = 1;
    /* Het huidige beeld: per pixel het kleurnummer 0-255 (zie kleuren256)
       dat nu op het scherm staat. Elke functie die tekent werkt hem bij,
       zodat vervagen, schuiven en helderheid256 verder kunnen vanaf wat er
       staat. De kleuren 0-15 zijn dezelfde als de 16 vaste kleuren. */
    let huidig      = pins.createBuffer(256);
    let kladblok    = pins.createBuffer(256);   // hulpbuffer voor het schuiven
    radio.setTransmitPower(7);

    //% block
    export function clearSccreen() {
        strip.clear()
        huidig.fill(0)
        strip.show()
    }

    /* Maakt de functie die het plaatje erin zet */
    //% block 
    //% weight=900
    export function makePicture(tekst: string) {
        tekenVerschoven(tekst, 0)
    }

    /* Zet één teken om naar een kleurnummer 0-15: '0'-'9' -> 0-9,
       'A'-'F' en 'a'-'f' -> 10-15. Een ongeldig of ontbrekend teken -> 0 (zwart).
       Alleen vergelijken en aftrekken: even snel als met alleen cijfers. */
    function kleurVan(teken: number) {
        if (teken >= 48 && teken <= 57) return teken - 48       // '0'-'9'
        if (teken >= 65 && teken <= 70) return teken - 55       // 'A'-'F'
        if (teken >= 97 && teken <= 102) return teken - 87      // 'a'-'f'
        return 0
    }

    /* Tekent de 256 tekens, verschoven met een aantal rijen (voor scrollUp).
       charCodeAt leest het teken direct, zonder per pixel een nieuw stukje
       tekst te maken. & 255 laat de rijen rondlopen: na de onderste komt de
       bovenste. */
    function tekenVerschoven(tekst: string, rijen: number) {
        for (let i = 0; i < 256; i++) {
            const k = kleurVan(tekst.charCodeAt((i + rijen * 16) & 255))
            huidig[i] = k
            strip.setPixelColor(pixelConvert(i), kleuren[k])
        }
        strip.show()
    }

    /* Zet de pixel van de string om naar de pixel op de neopixel grid.
       Het scherm loopt zigzag: even rijen (0, 2, ...) van rechts naar links,
       oneven rijen van links naar rechts. >> 4 is delen door 16, & 15 is de
       rest: sneller dan Math.trunc en delen. */
    function pixelConvert(i: number) {
        const rij = i >> 4
        const kolom = i & 15
        return (rij & 1) ? i : (rij << 4) + 15 - kolom
    }

    
    // Verstuurd de data voor 1 pixel
    // Nog niet af!!!
    //% kleur.min=1 kleur.max=15
    //% kleur.defl=1
    //% kanaal.min=0 kanaal.max=99
    //% kanaal.defl=0
    //% block 
    //% weight=500
    export function pixelRadio(x: number, y: number, kleur: number) {
        radio.setGroup(krijgScherm(x, y))
        
        //radio.sendNumber(krijgPixelNummer((x - 1) % 16, (y - 1) % 16))       
        radio.sendNumber((kleur * 1000) +((((x - 1) % 16)) * 16) + ((y - 1) % 16))
        radio.setGroup(radiokanaal)
        basic.pause(snelheid)
   }
    
    function krijgScherm(x: number, y: number) {
        return ( ((Math.trunc((x-1) /16)+1)  * 10) +  (Math.trunc((y-1) / 16) + 1) )

    }


    function krijgPixelNummer(x: number, y: number) {
        return (x - 1) * 16 + (x % 2 === 1 ? 16 - y : y - 1);
    }

    // Zet een pixel op het scherm
    //% block 
    //% x.min=1 x.max=16
    //% y.min=1 y.max=16
    //% x.defl=1
    //% y.defl=1
    //% weight=800
    export function pixel(x: number, y: number) {
        huidig[(y - 1) * 16 + (x - 1)] = pixelkleur
        strip.setPixelColor(pixelConvert((y - 1) * 16 + (x - 1)), kleuren[pixelkleur])
        strip.show()
    }

    //% block
    //% x.min=0 x.max=255
    //% x.defl=60
    //% weight=400
    export function brightness(x: number) {
        strip.setBrightness(x)
    }

    //% block
    //% snelheid.min=0 snelheid.max=2000
    //% snelheid.defl=100
    //% weight=700
    export function scrollUp(tekst: string, snelheid: number) {
        /* Tekent dezelfde tekst steeds een rij verder, zonder nieuwe tekst
           van 256 tekens te maken: dat scheelt geheugen (belangrijk op V1). */
        for (let index = 0; index < 16; index++) {
            basic.pause(snelheid)
            tekenVerschoven(tekst, index + 1)
        }
    }

    // Verstuurd het plaatje
    //% block 
    //% weight=499
    export function sendPicture (tekst: string, microbit :number) {
        for (let index = 0; index < 16; ++index) {
            radio.sendString(splitImage(tekst, index))
            basic.pause(snelheid)
        }
    }

    // Zet het juist kanaal aan    
    //% block 
    //% microbit.min=0 microbit.max=99
    //% microbit.defl=0
    //% weight=300
    export function Channel(microbit: number) {
        radiokanaal = microbit;
        radio.setGroup(microbit)
    }   

    // Zet de juiste kleur 
    //% block 
    //% kleur.min=0 kleur.max=15
    //% kleur.defl=1
    //% weight=250
    export function colorPixel(kleur: number) {
        pixelkleur = kleur;
    }


    // Verander de snelheid voor het versturen   
    //% block 
    //% hoesnel.min=5 hoesnel.max=100
    //% hoesnel.defl=10
    //% weight=200
    export function RadioSpeed(hoesnel: number) {
        snelheid = hoesnel
    }

    /* maakt een deeltje van het hele plaatje */
    function splitImage(tekst: string, deel :number ) {
        return tekst.substr((deel*16),16) + convertToText(deel);
    }



    /* print de lijn */
    function maakLijn(tekst: string) {
        
        let rij = parseInt(tekst.substr(16,2)) * 16       
        for (let index = 0 ; index < 16; ++index) {
            /* Zet de juiste kleur op de juiste plek*/
            const k = kleurVan(tekst.charCodeAt(index))
            huidig[index + rij] = k
            strip.setPixelColor(pixelConvert(index+rij), kleuren[k])
        }
        /* Laat alles zien */
        
            strip.show()
        
    }

    /* Ontvang de lijn en print deze op het scherm */
    radio.onReceivedString(function(receivedString: string) {
        maakLijn(receivedString)       
        }
    )

    /* ontvangt een pixxel */
    radio.onReceivedNumber(function(receivedNumber: number) {
        huidig[extractPositie(receivedNumber)] = extractKleur(receivedNumber)
        strip.setPixelColor(pixelConvert(extractPositie(receivedNumber)), kleuren[extractKleur(receivedNumber)])
        strip.show()
    })

    function extractKleur(getal: number) {
        return Math.trunc(getal / 1000)

    }

    function extractPositie(getal: number) {
        return getal-((extractKleur(getal)*1000))

    }

    /* ===== 256 kleuren: 1 byte per pixel =====
       Een tekening is een Buffer van 256 bytes, bijvoorbeeld hex`0012ff...`
       (512 hex-tekens). Zo'n hex-tekening staat in het flashgeheugen en kost
       geen werkgeheugen. Elke byte is een kleurnummer 0-255:
         0-15    de 16 vaste kleuren (zelfde als 0-9/A-F hierboven)
         16-31   grijsreeks van zwart naar wit
         32-255  28 tinten x 8 varianten: 4 helderheden en 4 pastels
       De tabel wordt bij het opstarten één keer berekend met een formule;
       per pixel is het daarna alleen kleuren256[byte]: één keer opzoeken.
       LET OP: de site (micropixel.mbinfo.nl, javascript.js) rekent met
       precies dezelfde formule. Verander je hier iets, verander het daar ook. */

    /* Ons oog ziet licht niet recht evenredig: halve stroom door een led lijkt
       veel feller dan half. De formule werkt daarom met "zoals je het ziet"
       (0-1) en zet dat om naar de waarde voor de led met macht 2,2. */
    function naarLed(gezien: number) {
        return Math.round(255 * Math.pow(gezien, 2.2))
    }

    /* Tint (0-1 rond de kleurencirkel), verzadiging en helderheid (0-1)
       naar een led-kleur 0xRRGGBB. Standaard HSV-formule. */
    function hsvNaarLed(tint: number, verz: number, helder: number) {
        const h = (tint * 6) % 6
        const sector = Math.floor(h)
        const f = h - sector
        const p = helder * (1 - verz)
        const q = helder * (1 - verz * f)
        const t = helder * (1 - verz * (1 - f))
        let r = helder, g = t, b = p
        if (sector == 1) { r = q; g = helder; b = p }
        else if (sector == 2) { r = p; g = helder; b = t }
        else if (sector == 3) { r = p; g = q; b = helder }
        else if (sector == 4) { r = t; g = p; b = helder }
        else if (sector == 5) { r = helder; g = p; b = q }
        return (naarLed(r) << 16) | (naarLed(g) << 8) | naarLed(b)
    }

    /* De 8 varianten per tint: 4 helderheden (vol verzadigd), dan 4 pastels
       (vol licht, steeds meer wit erbij). */
    const VARIANT_HELDER = [0.3, 0.5, 0.75, 1, 1, 1, 1, 1]
    const VARIANT_VERZ = [1, 1, 1, 1, 0.7, 0.5, 0.3, 0.15]

    function bouwPalet256() {
        const tabel: number[] = []
        for (let k = 0; k < 16; k++) tabel.push(kleuren[k])
        for (let k = 0; k < 16; k++) {
            const v = naarLed(k / 15)
            tabel.push((v << 16) | (v << 8) | v)
        }
        for (let i = 0; i < 224; i++) {
            tabel.push(hsvNaarLed((i >> 3) / 28, VARIANT_VERZ[i & 7], VARIANT_HELDER[i & 7]))
        }
        return tabel
    }
    const kleuren256 = bouwPalet256()

    /* ===== Animatie: verder vanaf het huidige beeld =====
       Alles hieronder werkt met huidig (bovenaan): wat er nu op het scherm
       staat. Getest in Node: tests/animatie.test.mjs. */

    /* Tekent huidig op het scherm, met één show(). */
    function tekenHuidig() {
        for (let i = 0; i < 256; i++) {
            strip.setPixelColor(pixelConvert(i), kleuren256[huidig[i]])
        }
        strip.show()
    }

    /* Mengt twee led-kleuren 0xRRGGBB, per kanaal lineair.
       gewicht 0 = helemaal a, 256 = helemaal b. Alleen gehele getallen:
       a + (b - a) * gewicht / 256, waarbij >> 8 het delen door 256 is.
       Bij 0 en 256 komt er precies a en b uit, daartussen blijft het
       tussen a en b (ook als b kleiner is dan a). Mengen in led-waarden is
       natuurkundig juist: licht telt lineair op. */
    function mengKleur(a: number, b: number, gewicht: number) {
        const ra = (a >> 16) & 255, ga = (a >> 8) & 255, ba = a & 255
        const r = ra + (((((b >> 16) & 255) - ra) * gewicht) >> 8)
        const g = ga + (((((b >> 8) & 255) - ga) * gewicht) >> 8)
        const bl = ba + ((((b & 255) - ba) * gewicht) >> 8)
        return (r << 16) | (g << 8) | bl
    }

    /* Schuift bron naar doel, met rondlopen: pixel (rij, kolom) in doel
       krijgt de kleur van (rij + dy, kolom + dx) in bron. & 15 laat het
       rondlopen: na de rand komt de andere kant. bron en doel moeten
       verschillende buffers zijn. */
    function schuifBeeld(bron: Buffer, doel: Buffer, dx: number, dy: number) {
        for (let i = 0; i < 256; i++) {
            doel[i] = bron[((((i >> 4) + dy) & 15) << 4) | (((i & 15) + dx) & 15)]
        }
    }

    /* Schuift huidig een aantal stappen en tekent na elke stap; daarna
       wacht hij ms (ook na de laatste stap, dus herhalen loopt gelijkmatig). */
    function schuif(dx: number, dy: number, stappen: number, ms: number) {
        for (let s = 0; s < stappen; s++) {
            schuifBeeld(huidig, kladblok, dx, dy)
            const oud = huidig
            huidig = kladblok
            kladblok = oud
            tekenHuidig()
            basic.pause(ms)
        }
    }

    /* Gaat in ms milliseconden vloeiend over van het huidige beeld naar
       naar (Buffer van 256 bytes). Ongeveer elke 20 ms een tussenbeeld.
       De menging hangt af van de verstreken tijd, dus het duurt ongeveer
       ms, ook als een tussenbeeld wat langer duurt. Pixels die niet
       veranderen worden alleen in het eerste tussenbeeld gezet. */
    //% group="Animatie" weight=60
    export function vervaagNaar(naar: Buffer, ms: number) {
        const begin = control.millis()
        let eerste = true
        while (true) {
            const beeldBegin = control.millis()
            const verstreken = beeldBegin - begin
            if (verstreken >= ms) break
            const gewicht = Math.idiv(verstreken * 256, ms)
            for (let i = 0; i < 256; i++) {
                const a = kleuren256[huidig[i]]
                const b = kleuren256[naar[i]]
                if (a != b) strip.setPixelColor(pixelConvert(i), mengKleur(a, b, gewicht))
                else if (eerste) strip.setPixelColor(pixelConvert(i), a)
            }
            strip.show()
            eerste = false
            // Wacht de rest van de 20 ms; minstens 1 ms, zodat de radio en
            // andere taken tussendoor ook aan de beurt komen.
            basic.pause(Math.max(1, 20 - (control.millis() - beeldBegin)))
        }
        makePicture256(naar)   // precies het eindbeeld, en huidig = naar
    }

    // Schuif het scherm omhoog. Wat er boven afvalt, komt onder terug.
    //% block="schuif omhoog $stappen stappen, wacht $ms ms per stap"
    //% stappen.defl=1 ms.defl=100
    //% group="Animatie" weight=59
    export function schuifOmhoog(stappen: number, ms: number) {
        schuif(0, 1, stappen, ms)
    }

    // Schuif het scherm omlaag. Wat er onder afvalt, komt boven terug.
    //% block="schuif omlaag $stappen stappen, wacht $ms ms per stap"
    //% stappen.defl=1 ms.defl=100
    //% group="Animatie" weight=58
    export function schuifOmlaag(stappen: number, ms: number) {
        schuif(0, -1, stappen, ms)
    }

    // Schuif het scherm naar links. Wat er links afvalt, komt rechts terug.
    //% block="schuif links $stappen stappen, wacht $ms ms per stap"
    //% stappen.defl=1 ms.defl=100
    //% group="Animatie" weight=57
    export function schuifLinks(stappen: number, ms: number) {
        schuif(1, 0, stappen, ms)
    }

    // Schuif het scherm naar rechts. Wat er rechts afvalt, komt links terug.
    //% block="schuif rechts $stappen stappen, wacht $ms ms per stap"
    //% stappen.defl=1 ms.defl=100
    //% group="Animatie" weight=56
    export function schuifRechts(stappen: number, ms: number) {
        schuif(-1, 0, stappen, ms)
    }

    // Zet de helderheid (0-255) en tekent het beeld meteen opnieuw.
    // (brightness() werkt pas bij de volgende tekening.)
    //% block="helderheid $waarde, meteen"
    //% waarde.min=0 waarde.max=255 waarde.defl=60
    //% group="Animatie" weight=55
    export function helderheid256(waarde: number) {
        strip.setBrightness(Math.max(0, Math.min(255, waarde)))
        tekenHuidig()
    }

    // Maakt het hele scherm zwart.
    //% block="scherm leeg"
    //% group="Animatie" weight=54
    export function schermLeeg256() {
        strip.clear()
        huidig.fill(0)
        strip.show()
    }

    /* Toont een tekening met 256 kleuren (Buffer van 256 bytes). */
    export function makePicture256(beeld: Buffer) {
        // Korter dan 256 bytes: de rest wordt zwart.
        if (beeld.length < 256) huidig.fill(0)
        huidig.write(0, beeld)
        tekenHuidig()
    }

    /* ===== 256 kleuren snel via de radio =====
       Het inpakken en knippen staat in radio256.ts (namespace beeldRadio).
       Zender: sendPicture256 stuurt een beeld in pakketjes van max. 19 bytes,
       met een korte pauze ertussen. Ontvanger: de handler hieronder verzamelt
       de pakketjes en tekent pas als het beeld compleet is (één keer show).
       Tijden in ms, gemeten met control.micros (die loopt rond na ~18 min,
       vandaar & MICROS_MASKER). */
    const MICROS_MASKER = 0x3fffffff
    // Begin op een willekeurig id: na een herstart van de zender is de kans
    // klein dat het eerste beeld hetzelfde id heeft als het laatst getoonde.
    let beeldId = Math.randomRange(0, 255)
    let pauze256 = 3
    let dubbel256 = false
    let zendtijd = 0
    let ontvangBegin = 0
    let ontvangtijd = 0
    let tekentijd = 0
    let ontvangenBeelden = 0

    /* Stuurt een tekening van 256 kleuren (Buffer van 256 bytes) via de radio. */
    export function sendPicture256(beeld: Buffer) {
        const begin = control.micros()
        beeldId = (beeldId + 1) & 255
        const pakketten = beeldRadio.maakPakketten(beeld, beeldId)
        const keer = dubbel256 ? 2 : 1
        for (let k = 0; k < keer; k++) {
            for (let p = 0; p < pakketten.length; p++) {
                radio.sendBuffer(pakketten[p])
                // Wachten zonder de planner: precies, ook bij 1-3 ms.
                if (pauze256 > 0) control.waitMicros(pauze256 * 1000)
            }
        }
        zendtijd = ((control.micros() - begin) & MICROS_MASKER) / 1000
    }

    // Pauze na elk radiopakketje van een 256-kleurenbeeld (standaard 3 ms).
    //% block="radiopauze 256 kleuren %ms ms"
    //% ms.min=0 ms.max=20
    //% ms.defl=3
    //% weight=190
    export function radioPauze256(ms: number) {
        pauze256 = Math.max(0, ms)
    }

    // Stuur elk 256-kleurenbeeld twee keer: wat de eerste keer wegvalt,
    // komt de tweede keer alsnog binnen. Dubbel ontvangen is onschadelijk.
    //% block="stuur beelden twee keer %aan"
    //% aan.shadow="toggleOnOff"
    //% weight=185
    export function radioDubbel256(aan: boolean) {
        dubbel256 = aan
    }

    // Hoe lang het versturen van het laatste beeld duurde (zender).
    //% block="verzendtijd laatste beeld (ms)"
    //% weight=180
    export function zendtijd256(): number {
        return zendtijd
    }

    // Tijd van het eerste pakketje tot het complete beeld (ontvanger).
    //% block="ontvangtijd laatste beeld (ms)"
    //% weight=175
    export function ontvangtijd256(): number {
        return ontvangtijd
    }

    // Tijd voor uitpakken en tekenen van het laatste beeld (ontvanger).
    //% block="tekentijd laatste beeld (ms)"
    //% weight=170
    export function tekentijd256(): number {
        return tekentijd
    }

    // Hoeveel complete beelden de ontvanger heeft getoond.
    //% block="aantal ontvangen beelden"
    //% weight=165
    export function ontvangenBeelden256(): number {
        return ontvangenBeelden
    }

    /* Ontvanger: pakketjes verzamelen, pas tekenen als het beeld compleet is.
       Let op: er kan maar één onReceivedBuffer-handler zijn. Gebruikt een
       programma zelf ook "on radio received buffer", dan vervangt dat deze. */
    const verzamelaar = new beeldRadio.Verzamelaar()
    radio.onReceivedBuffer(function (pakket: Buffer) {
        if (verzamelaar.isNieuw(pakket)) ontvangBegin = control.micros()
        const beeld = verzamelaar.ontvang(pakket)
        if (!beeld) return
        const klaar = control.micros()
        ontvangtijd = ((klaar - ontvangBegin) & MICROS_MASKER) / 1000
        makePicture256(beeld)
        tekentijd = ((control.micros() - klaar) & MICROS_MASKER) / 1000
        ontvangenBeelden++
    })
}
