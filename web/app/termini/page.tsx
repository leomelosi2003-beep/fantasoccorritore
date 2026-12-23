import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { OWNER_EMAIL, OWNER_NAME, PRIVACY_VERSION, SITE_NAME } from "@/lib/legal";

export const metadata = { title: `Regolamento · ${SITE_NAME}` };

export default function Termini() {
  return (
    <LegalPage title="Regolamento del gioco" updated={PRIVACY_VERSION}>
      <h2>1. Il gioco</h2>
      <p>{SITE_NAME} è un gioco gestionale <b>gratuito e di fantasia</b>, gestito da {OWNER_NAME} a titolo personale e senza scopo di lucro.
        I soldi, i mezzi, i volontari e i servizi sono <b>virtuali</b>: non hanno valore reale, non si comprano con denaro vero e non si possono convertire in denaro.</p>

      <h2>2. Nessun legame con il soccorso reale</h2>
      <p>Il gioco <b>non è collegato</b> al Servizio Sanitario, al 118/112, alle Centrali Operative né ad alcuna associazione di volontariato reale.
        Le emergenze sono inventate. <b>In caso di emergenza vera chiama il 112.</b> Nomi di città, ospedali e strade servono solo ad ambientare il gioco.
        È vietato usare nomi, simboli o emblemi protetti (ad esempio l&apos;emblema e la denominazione della Croce Rossa) o spacciarsi per un&apos;associazione reale.</p>

      <h2>3. Iscrizione</h2>
      <ul>
        <li>Devi avere almeno 14 anni (sotto i 14 anni serve il consenso di un genitore).</li>
        <li>Un account a persona; tieni segreta la tua password.</li>
        <li>I tuoi dati sono trattati come spiegato nella <Link href="/privacy">informativa privacy</Link>.</li>
      </ul>

      <h2>4. Comportamento</h2>
      <ul>
        <li>Rispetta gli altri giocatori: niente insulti, minacce, discriminazioni, contenuti volgari o illegali in chat, nei nomi e nelle immagini.</li>
        <li>Non scrivere dati personali (tuoi o di altri) in chat o nei nomi.</li>
        <li>Non caricare immagini di cui non hai i diritti.</li>
        <li>Niente programmi automatici, attacchi al sito o sfruttamento volontario di errori: se trovi un errore segnalalo.</li>
      </ul>
      <p>Chi non rispetta le regole può ricevere un avviso, la rimozione dei contenuti, la sospensione o la chiusura dell&apos;account.</p>

      <h2>5. Gestione del gioco</h2>
      <p>Il gioco è in versione <b>BETA</b>. Il gestore può cambiare regole, premi e bilanciamento, organizzare eventi, tornei e bonus,
        correggere errori (anche rettificando punteggi, soldi o classifiche) e sospendere il servizio per manutenzione.
        Il servizio è offerto <b>così com&apos;è</b>, senza garanzia di funzionamento continuo; nei limiti di legge il gestore non risponde
        di perdite di progressi o dati di gioco.</p>

      <h2>6. Chiusura dell&apos;account</h2>
      <p>Puoi chiudere l&apos;account quando vuoi dalla pagina <Link href="/privacy">Privacy</Link> o scrivendo a <a href={`mailto:${OWNER_EMAIL}`}>{OWNER_EMAIL}</a>.</p>

      <h2>7. Legge applicabile</h2>
      <p>Si applica la legge italiana. Restano salvi i diritti che la legge riconosce ai consumatori.</p>
    </LegalPage>
  );
}
