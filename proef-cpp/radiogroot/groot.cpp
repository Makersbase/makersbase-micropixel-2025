#include "pxt.h"

// Proef: grote radiopakketten op micro:bit V2 (CODAL).
//
// - De pakketgrootte komt uit pxt.json (yotta.config MICROBIT_RADIO_MAX_PACKET_SIZE).
//   Dat stelt de hele CODAL-radio in: zenden, ontvangen (PCNF1.MAXLEN) en buffers.
// - Eigen protocolnummer (niet 1 = datagram, niet 2 = eventbus). Daardoor komen
//   onze pakketten NIET in de wachtrij van de gewone radio-blokken, en zien
//   gewone radio-blokken ze niet.
// - Bruikbaar: MAX - 3 bytes (length-veld telt version/group/protocol mee,
//   MAXLEN = MAX; zie codal-microbit-v2 issue #383).

#if MICROBIT_RADIO_MAX_PACKET_SIZE < 250
#error "MICROBIT_RADIO_MAX_PACKET_SIZE is niet 250: de config uit pxt.json kwam niet door"
#endif

#define GROOT_PROTOCOL 7
#define GROOT_MAX (MICROBIT_RADIO_MAX_PACKET_SIZE - 3)
// Wachtrij: 16 plekken x 247 bytes = 3952 bytes RAM (van de 128 KB; de
// MakeCode-heap houdt ~106 KB over). Dat is 8 schermen van 2 pakketten, of 16
// ingepakte schermen. Meer helpt niet: als de ontvanger blijvend trager is
// dan de zender, loopt elke wachtrij vol.
// LET OP: CODAL heeft er nog een wachtrij VOOR: 4 pakketten
// (MICROBIT_RADIO_MAXIMUM_RX_BUFFERS, vast in MicroBitRadio.h, niet in te
// stellen). Die wordt alleen geleegd als de processor niets te doen heeft
// (idle-fiber). Rekent het programma langer door zonder te wachten, dan gooit
// CODAL pakket 5 en verder stil weg: dat telt als gemist, niet als wachtrijVol.
// Onze 16 plekken helpen dus als het programma wacht (pause, tekenen met
// wachten), niet als het aan één stuk rekent.
#define GROOT_WACHTRIJ 16
#define GROOT_EVT_ID 0x4D50   // eigen event-bron voor "pakket ontvangen"

namespace radiogroot {

static uint8_t wachtrij[GROOT_WACHTRIJ][GROOT_MAX];
static uint8_t lengtes[GROOT_WACHTRIJ];
static int kop = 0, aantal = 0;
static int volTeller = 0;    // pakketten weggegooid omdat de wachtrij vol was
static bool luistert = false;
static bool tweeMbit = false;
static uint8_t groep = 0;   // groepsbyte in de kop van elk pakket (zie zetGroepByte)

// Draait direct in de idle-callback van de radio: alleen kopiëren, niets meer.
static void ontvangen(Event) {
    FrameBuffer *p = uBit.radio.recv();
    if (p == NULL) return;
    if (p->group != groep) {   // andere groep: negeren
        delete p;
        return;
    }
    int len = p->length - (MICROBIT_RADIO_HEADER_SIZE - 1);
    if (len > 0 && len <= GROOT_MAX) {
        if (aantal == GROOT_WACHTRIJ) {
            volTeller++;
            delete p;
            return;
        }
        int plek = (kop + aantal) % GROOT_WACHTRIJ;
        memcpy(wachtrij[plek], p->payload, len);
        lengtes[plek] = len;
        aantal++;
        Event(GROOT_EVT_ID, 1);
    }
    delete p;
}

static void zetModus() {
    // Zelfde volgorde als MicroBitRadio::setFrequencyBand: radio uit, wijzigen, weer luisteren.
    NVIC_DisableIRQ(RADIO_IRQn);
    NRF_RADIO->EVENTS_DISABLED = 0;
    NRF_RADIO->TASKS_DISABLE = 1;
    while (NRF_RADIO->EVENTS_DISABLED == 0);

    NRF_RADIO->MODE = tweeMbit ? RADIO_MODE_MODE_Nrf_2Mbit : RADIO_MODE_MODE_Nrf_1Mbit;
    // 2 Mbit/s: 16-bit preamble (zoals Nordic ESB op nRF52); 1 Mbit/s: 8 bit (CODAL-standaard).
    NRF_RADIO->PCNF0 = (NRF_RADIO->PCNF0 & ~RADIO_PCNF0_PLEN_Msk) |
        ((tweeMbit ? RADIO_PCNF0_PLEN_16bit : RADIO_PCNF0_PLEN_8bit) << RADIO_PCNF0_PLEN_Pos);

    NRF_RADIO->EVENTS_READY = 0;
    NRF_RADIO->TASKS_RXEN = 1;
    while (NRF_RADIO->EVENTS_READY == 0);
    NRF_RADIO->EVENTS_END = 0;
    NRF_RADIO->TASKS_START = 1;
    NVIC_ClearPendingIRQ(RADIO_IRQn);
    NVIC_EnableIRQ(RADIO_IRQn);
}

static int aanzetten() {
    int r = uBit.radio.enable();
    if (r != DEVICE_OK) return r;
    if (!luistert) {
        uBit.messageBus.listen(DEVICE_ID_RADIO_DATA_READY, GROOT_PROTOCOL, ontvangen,
                               MESSAGE_BUS_LISTENER_IMMEDIATE);
        luistert = true;
    }
    if (tweeMbit && NRF_RADIO->MODE != RADIO_MODE_MODE_Nrf_2Mbit)
        zetModus();   // na radio.on() of slaap zet CODAL weer 1 Mbit/s
    return DEVICE_OK;
}

/**
 * Grootste aantal bytes per pakket.
 */
//%
int maxBytes() {
    return GROOT_MAX;
}

/**
 * Verstuur een buffer (tot maxBytes) in één radiopakket.
 * Geeft 0 bij succes, anders een CODAL-foutcode.
 */
//%
int stuur(Buffer data) {
    if (data == NULL || data->length > GROOT_MAX) return DEVICE_INVALID_PARAMETER;
    int r = aanzetten();
    if (r != DEVICE_OK) return r;
    FrameBuffer buf;
    buf.length = data->length + MICROBIT_RADIO_HEADER_SIZE - 1;
    buf.version = 1;
    buf.group = groep;
    buf.protocol = GROOT_PROTOCOL;
    memcpy(buf.payload, data->data, data->length);
    return uBit.radio.send(&buf);
}

/**
 * Zet het groepsbyte in de kop van elk pakket (0-255); pakketten met een
 * ander groepsbyte worden genegeerd. Gebruik radiogroot.zetGroep: die zet ook
 * de radiogroep (hardwarefilter), net als radio.setGroup.
 */
//%
void zetGroepByte(int g) {
    groep = g & 0xFF;
}

/**
 * Aantal pakketten dat wegviel omdat de wachtrij vol was.
 */
//%
int wachtrijVol() {
    return volTeller;
}

/**
 * Zet de teller van wachtrijVol op 0.
 */
//%
void wisWachtrijVol() {
    volTeller = 0;
}

/**
 * Haal het oudste ontvangen pakket op (of null als er niets is).
 */
//%
Buffer lees() {
    // Geen slot nodig: ontvangen() draait in de idle-fiber van CODAL, niet in
    // een interrupt, en fibers wisselen alleen bij wachten (coöperatief).
    if (aantal == 0) return NULL;
    Buffer b = mkBuffer(wachtrij[kop], lengtes[kop]);
    kop = (kop + 1) % GROOT_WACHTRIJ;
    aantal--;
    return b;
}

/**
 * Start met luisteren; body draait bij elk ontvangen pakket.
 */
//%
void opOntvangst(Action body) {
    aanzetten();
    registerWithDal(GROOT_EVT_ID, 1, body);
}

/**
 * Zet 2 Mbit/s aan of uit. Alle micro:bits in de groep moeten hetzelfde hebben.
 */
//%
void tweeMbitPerSeconde(bool aan) {
    tweeMbit = aan;
    if (aanzetten() == DEVICE_OK)
        zetModus();
}

}
