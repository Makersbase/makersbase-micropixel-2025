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
     * Zet het groepsbyte in de kop van elk pakket (0-255); pakketten met een
     * ander groepsbyte worden genegeerd. Gebruik radiogroot.zetGroep: die zet ook
     * de radiogroep (hardwarefilter), net als radio.setGroup.
     */
    //% shim=radiogroot::zetGroepByte
    function zetGroepByte(g: int32): void;

    /**
     * Aantal pakketten dat wegviel omdat de wachtrij vol was.
     */
    //% shim=radiogroot::wachtrijVol
    function wachtrijVol(): int32;

    /**
     * Zet de teller van wachtrijVol op 0.
     */
    //% shim=radiogroot::wisWachtrijVol
    function wisWachtrijVol(): void;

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
