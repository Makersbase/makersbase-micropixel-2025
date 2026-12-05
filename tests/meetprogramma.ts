// Meetprogramma (niet in pxt.json): plak dit in main.ts op twee micro:bits.
// Zender: knop A stuurt 20 beelden achter elkaar en toont de verzendtijd (ms).
// A+B zet 2x sturen aan. Ontvanger: knop B toont aantal beelden,
// ontvangtijd en tekentijd (ms) van het laatste beeld.
const hart = hex`00000000000000000000000000000000000000000000000000000000000000000000000202000000000002020000000000000202020200000002020202000000000202020202020002020202020200000002020102020202020202020202000000020201020202020202020202020000000202020202020202020202020200000000020202020202020202020200000000000002020202020202020200000000000000000202020202020200000000000000000000020202020200000000000000000000000002020200000000000000000000000000000200000000000000000000000000000000000000000000000000000000000000000000000000000000`
microPixel.Channel(11)
microPixel.radioPauze256(3)
microPixel.radioDubbel256(false)
input.onButtonPressed(Button.A, function () {
    for (let i = 0; i < 20; i++) {
        microPixel.sendPicture256(hart)
    }
    basic.showNumber(Math.round(microPixel.zendtijd256()))
})
input.onButtonPressed(Button.AB, function () {
    microPixel.radioDubbel256(true)
})
input.onButtonPressed(Button.B, function () {
    basic.showNumber(microPixel.ontvangenBeelden256())
    basic.showNumber(Math.round(microPixel.ontvangtijd256()))
    basic.showNumber(Math.round(microPixel.tekentijd256()))
})
