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
    radio.setTransmitPower(7);

    //% block 
    export function clearSccreen() {
        strip.clear()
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
            strip.setPixelColor(pixelConvert(i), kleuren[kleurVan(tekst.charCodeAt((i + rijen * 16) & 255))])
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
            strip.setPixelColor(pixelConvert(index+rij), kleuren[kleurVan(tekst.charCodeAt(index))])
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
        strip.setPixelColor(pixelConvert(extractPositie(receivedNumber)), kleuren[extractKleur(receivedNumber)])
        strip.show()
    })

    function extractKleur(getal: number) {
        return Math.trunc(getal / 1000)

    }

    function extractPositie(getal: number) {
        return getal-((extractKleur(getal)*1000))

    }






}
