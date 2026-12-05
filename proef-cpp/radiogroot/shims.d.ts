// Auto-generated. Do not edit.
declare namespace radiogroot {

    /**
     * Grootste aantal bytes per pakket.
     */
    //% shim=radiogroot::maxBytes
    function maxBytes(): int32;

    /**
     * Verstuur een buffer (tot maxBytes) in één radiopakket.
     * Geeft 0 bij succes, anders een CODAL-foutcode.
     */
    //% shim=radiogroot::stuur
    function stuur(data: Buffer): int32;

    /**
     * Haal het oudste ontvangen pakket op (of null als er niets is).
     */
    //% shim=radiogroot::lees
    function lees(): Buffer;

    /**
     * Start met luisteren; body draait bij elk ontvangen pakket.
     */
    //% shim=radiogroot::opOntvangst
    function opOntvangst(body: () => void): void;

    /**
     * Zet 2 Mbit/s aan of uit. Alle micro:bits in de groep moeten hetzelfde hebben.
     */
    //% shim=radiogroot::tweeMbitPerSeconde
    function tweeMbitPerSeconde(aan: boolean): void;
}

// Auto-generated. Do not edit. Really.
