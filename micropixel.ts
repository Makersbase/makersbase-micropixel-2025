// Eigen blokken van de Makersbase: de oranje categorie microPixel.
// Let op: verander geen functienamen, anders breken projecten die deze
// extensie al gebruiken. De tekst op een blok mag wel anders.

//% color="#FFA500" weight=110
namespace microPixel {

    /* Zet alle kleuren in de juiste volgorde in een lijst */
    const kleuren = [0x000000, 0xFFFFFF, 0xFF0000, 0xFF00FF, 0xFFA500, 0xFFFF00, 0x8a2be2, 0x00FF00, 0x0000FF, 0x4b0082];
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
        /* Gaat alle pixels 1 voor 1 af */
        for (let index = 0; index < 256; ++index) {
             /* Zet de juiste kleur op de juiste plek*/
            strip.setPixelColor(pixelConvert(index), kleuren[parseInt(tekst.substr(index, 1))])
        }
 
        /* Laat alles zien */
        strip.show()
        
    }

    /* Zet de pixel van de string om naar de pixel op de neopixel grid */
    function pixelConvert(positie: number) {
        return Math.trunc(positie / 16) % 2 === 0
            ? 15 - (positie % 16) + Math.trunc(positie / 16) * 16
            : positie;
    }

    
    // Verstuurd de data voor 1 pixel
    // Nog niet af!!!
    //% kleur.min=1 kleur.max=9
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
    export function pixel(x: number, y :number) {
        let positie
        strip.setPixelColor((y - 1) * 16 + (y % 2 === 1 ? 16 - x : x - 1), kleuren[1])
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
    export function scrollUp(tekst: string, snelheid :number) {
        for (let index = 0; index < 16; index++) {
            basic.pause(snelheid)
            makePicture(
                tekst.substr(index * 16 + 16, 240 - index * 16) + tekst.substr(0, index * 16 + 16)
            );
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
    //% microbit.min=0 microbit.max=9
    //% microbit.defl=0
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
            strip.setPixelColor(pixelConvert(index+rij), kleuren[parseInt(tekst.substr(index, 1))])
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
