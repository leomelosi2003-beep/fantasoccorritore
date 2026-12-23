import LegalPage from "@/components/LegalPage";
import PrivacyTools from "@/components/PrivacyTools";
import { OWNER_EMAIL, OWNER_NAME, PRIVACY_VERSION, SITE_NAME } from "@/lib/legal";

export const metadata = { title: `Privacy · ${SITE_NAME}` };

export default function Privacy() {
  return (
    <LegalPage title="Informativa sulla privacy" updated={PRIVACY_VERSION}>
      <p>Questa informativa spiega quali dati personali raccoglie {SITE_NAME}, perché e quali diritti hai, come previsto dal
        Regolamento europeo 2016/679 (GDPR) e dal Codice privacy italiano (d.lgs. 196/2003).</p>

      <h2>1. Chi tratta i tuoi dati</h2>
      <p>Titolare del trattamento: <b>{OWNER_NAME}</b>, gestore del gioco a titolo personale e senza scopo di lucro.
        Contatto per qualsiasi richiesta sulla privacy: <a href={`mailto:${OWNER_EMAIL}`}>{OWNER_EMAIL}</a>.</p>

      <h2>2. Quali dati raccogliamo</h2>
      <ul>
        <li><b>Account</b>: indirizzo email e password (salvata solo in forma cifrata, nessuno può leggerla), data di iscrizione e dell&apos;ultimo accesso.</li>
        <li><b>Dati di gioco</b>: nome e stemma dell&apos;associazione, sedi, mezzi, volontari virtuali, soldi virtuali, classifiche e storico dei servizi.</li>
        <li><b>Contenuti che scrivi o carichi</b>: messaggi in chat, offerte, immagini caricate (stemmi, foto).</li>
        <li><b>Dati tecnici</b>: indirizzo IP e tipo di browser nel registro degli accessi (sicurezza) e, se il sito va in errore, la pagina e il messaggio d&apos;errore.</li>
      </ul>
      <p>Non chiediamo nome, indirizzo, telefono, dati sanitari o di pagamento. Non usiamo pubblicità, profilazione o vendita di dati.
        Ti chiediamo di non scrivere in chat dati personali tuoi o di altre persone.</p>

      <h2>3. Perché e su quale base</h2>
      <table><tbody>
        <tr><th>Finalità</th><th>Base giuridica (art. 6 GDPR)</th></tr>
        <tr><td>Creare l&apos;account e farti giocare (sedi, servizi, classifiche, chat)</td><td>Esecuzione del servizio che chiedi iscrivendoti (lett. b)</td></tr>
        <tr><td>Sicurezza, prevenzione di abusi e trucchi, correzione degli errori</td><td>Legittimo interesse del gestore (lett. f)</td></tr>
        <tr><td>Rispondere alle tue richieste</td><td>Obbligo di legge e servizio richiesto (lett. b e c)</td></tr>
      </tbody></table>

      <h2>4. Per quanto tempo</h2>
      <ul>
        <li>Account e dati di gioco: finché l&apos;account esiste; dopo una richiesta di cancellazione, entro 30 giorni.</li>
        <li>Messaggi della chat: cancellati automaticamente dopo un periodo limitato.</li>
        <li>Errori del sito: 30 giorni. Registro degli accessi (con indirizzo IP): 90 giorni.</li>
        <li>Copie di sicurezza (backup): sovrascritte a rotazione entro 14 giorni.</li>
      </ul>

      <h2>5. Dove sono e chi li vede</h2>
      <p>Il gioco e il database girano su un server dedicato di <b>Oracle Cloud Infrastructure</b> nella regione di <b>Torino (Italia)</b>.
        I dati non vengono venduti né ceduti. Per funzionare il sito usa questi fornitori, che ricevono solo i dati tecnici necessari
        (di solito l&apos;indirizzo IP del tuo dispositivo):</p>
      <ul>
        <li><b>Oracle</b> (hosting del server, Italia).</li>
        <li><b>Tailscale</b> (collegamento sicuro che rende il sito raggiungibile da internet; il traffico è cifrato fino al server). Società con sede negli USA:
          il trasferimento avviene con le garanzie previste dagli artt. 45-46 GDPR indicate dal fornitore.</li>
        <li><b>OpenStreetMap Foundation</b> (immagini della mappa) e <b>FOSSGIS / Project OSRM</b> (calcolo dei percorsi stradali): ricevono l&apos;indirizzo IP
          e le zone della mappa che guardi, non il tuo account.</li>
      </ul>
      <p>Gli altri giocatori vedono solo ciò che è pubblico nel gioco: nome e stemma dell&apos;associazione, sedi, mezzi, classifiche e messaggi in chat.
        Il gestore del gioco può accedere ai dati per manutenzione, sicurezza e assistenza.</p>

      <h2>6. Cookie e memoria del browser</h2>
      <p>Il sito usa solo memoria <b>tecnica</b> del browser (per restare collegato e ricordare impostazioni come tema, suoni e modalità leggera).
        Nessun cookie di profilazione o di terze parti a scopo pubblicitario o statistico: per questo non serve un banner di consenso
        (art. 122 Codice privacy e linee guida del Garante del 10/6/2021).</p>

      <h2>7. Età minima</h2>
      <p>Per iscriverti devi avere almeno <b>14 anni</b> (art. 2-quinquies Codice privacy). Se hai meno di 14 anni serve il consenso di un genitore:
        scrivici e cancelleremo l&apos;account creato senza consenso.</p>

      <h2>8. I tuoi diritti</h2>
      <p>Puoi chiedere in ogni momento di <b>vedere</b> i tuoi dati, <b>correggerli</b>, <b>cancellarli</b>, <b>limitarne</b> l&apos;uso,
        <b>riceverli in un file</b> (portabilità) e <b>opporti</b> al trattamento basato sul legittimo interesse (artt. 15-22 GDPR).
        Puoi farlo da qui sotto o scrivendo a <a href={`mailto:${OWNER_EMAIL}`}>{OWNER_EMAIL}</a>: rispondiamo entro un mese.
        Se ritieni che i tuoi dati siano trattati male puoi fare reclamo al <b>Garante per la protezione dei dati personali</b> (<a href="https://www.garanteprivacy.it" target="_blank" rel="noreferrer">garanteprivacy.it</a>).</p>

      <PrivacyTools />

      <h2>9. Sicurezza</h2>
      <p>Collegamento sempre cifrato (HTTPS), password cifrate, accesso al server riservato al gestore, copie di sicurezza giornaliere.
        Se dovesse succedere una violazione dei dati che ti riguarda, ti avviseremo e la segnaleremo al Garante come previsto dagli artt. 33-34 GDPR.</p>

      <h2>10. Modifiche</h2>
      <p>Se questa informativa cambia in modo importante te lo diremo nel gioco e ti chiederemo di leggerla di nuovo.</p>
    </LegalPage>
  );
}
