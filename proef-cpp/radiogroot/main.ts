// Proefprogramma: bouwt alleen; echt zenden kan pas met twee micro:bits.
radiogroot.zetGroep(1)
radiogroot.tweeMbitPerSeconde(true)
radiogroot.opScherm(function (beeld: Buffer) {
    basic.showNumber(beeld[255])
})
const scherm = control.createBuffer(256)
for (let i = 0; i < 256; i++) scherm[i] = i
input.onButtonPressed(Button.A, function () {
    radiogroot.stuurScherm(scherm)
})
// Gewone radio-blokken blijven bestaan naast de grote pakketten.
radio.onReceivedNumber(function (n: number) {
    basic.showNumber(n)
})
input.onButtonPressed(Button.B, function () {
    radio.sendNumber(radiogroot.maxBytes())
    // Variant zonder eigen C++: de ruwe shims van de radio-bibliotheek zijn
    // ook vanuit TS te gebruiken (deelt wel de wachtrij met de radio-blokken).
    radio.sendRawPacket(control.createBuffer(200 + 4))
})
