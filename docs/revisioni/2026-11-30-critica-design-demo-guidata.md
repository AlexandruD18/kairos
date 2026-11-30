# Critica di design: demo guidata

Revisione indipendente fatta da un agente separato il 30 novembre 2026, sul branch `feat/demo-guidata`. Fonti: screenshot a 1440 e 390 px e codice di `DemoChat`, `SidePanel`, `lib/demo.ts`, `lib/scores.ts`, `globals.css`, `EventCard`. La colonna **Esito** dice cosa è stato fatto dopo la revisione.

## Sintesi

L'impianto regge: avviso onesto sempre visibile, domande già scritte, tool MCP con i nomi veri e un calendario che cambia davvero. Il problema principale era che il cambiamento nel calendario si notava poco: su desktop l'evidenziazione era debole, su telefono avveniva fuori dallo schermo. C'erano poi incoerenze piccole ma visibili: avanzamento sfasato, colori diversi dalla legenda, gerarchia sbagliata nello stato finale.

## Problemi

| # | Gravità | Problema | Esito |
|---|---|---|---|
| 1 | Alta | Su telefono la modifica al calendario avviene fuori dallo schermo | Riga "Nel calendario" con prima → dopo in ogni risposta; "Guarda nel calendario" come pulsante da 44 px; conversazione limitata a 40vh solo dopo l'avvio |
| 2 | Alta | Su desktop l'evidenziazione si confonde con lo stato "Futuro" | Spotlight: gli altri meeting si attenuano (testo sempre sopra 4.5:1); sfondo azzurro e badge "Citato da Claude"; il calendario cambia 300 ms prima della risposta |
| 3 | Alta | Eliminazione e spostamento non lasciano traccia | Traccia tratteggiata "Tolto da Claude" o "Spostato alle…" fino al passo successivo; riepilogo delle modifiche nella scheda finale |
| 4 | Alta | Etichetta del passo e barra contano cose diverse | "N di 5 risposte" in alto, "Domanda N di 5" nel compositore |
| 5 | Media | Colori dei pallini in chat diversi dalla legenda | Suggerimenti con i colori della legenda; tono medio neutro (grigio ardesia) in tutta l'app, il blu resta a "Futuro" |
| 6 | Media | Nello stato finale l'azione principale è "Ricomincia" | "Come collegarlo a Claude" è il pulsante principale; "Codice su GitHub" e "Ricomincia la demo" come link |
| 7 | Media | La riga della domanda sembra un campo di testo | Tutta la riga è il pulsante di invio |
| 8 | Media | La schermata iniziale spiega il meccanismo prima del valore | Titolo "Claude decide quali meeting valgono il tuo tempo"; pulsante subito sotto la lista; scheda attiva leggera |
| 9 | Media | "Le modifiche avvengono davvero" è ambiguo | "Il calendario cambia davvero, ma solo in questa pagina: ricaricando torna com'era"; il badge "MOCK" diventa "Demo" |
| 10 | Media | Il calendario cambia settimana senza avviso | La risposta dice "Ti mostro la settimana del…" e il titolo della settimana si accende |
| 11 | Bassa | Microcopy: "valuta" ambiguo, "(2 volte)" in coda, "rating" e "utilità" mescolati | "delegabile" al posto di "valuta"; conteggio nel titolo; "utilità 1/5, effort 4/5" |
| 12 | Bassa | Le voci cliccabili della risposta non lo sembrano | Freccia su ogni voce e riga "Tocca un meeting per vederlo nel calendario" |
| 13 | Bassa | Corpi del testo e spaziature fuori scala, colori fissi | Testo 11/12/13/16, spaziature in multipli di 4, token `--good-border` e `--blue-disabled` |
| 14 | Bassa | Stato di attesa debole e ripetuto | Indicatore che gira dentro il pulsante; il testo d'attesa arriva una volta sola agli screen reader |
| 15 | Bassa | "Ricomincia" troppo vicino al pulsante di invio | Link da 44 px, allineato a destra, lontano dal pulsante di invio |

Correzione emersa durante la verifica, oltre alla revisione: il passo del voto sceglie ora un meeting di oggi con l'utilità più bassa. Prima poteva capitare «Review Roadmap Q1 con il CEO», poco credibile come "inutile".

## Cosa funzionava già

- L'avviso fisso in alto, che non scorre via.
- I nomi veri dei tool MCP, in tono visivo più basso della risposta.
- Passi calcolati sui dati attuali e collegati tra loro: funziona in qualsiasi giorno.
- La scrittura di Claude è asciutta e concreta.
- `prefers-reduced-motion`, `role="log"`, target da 44 px e focus visibile già presenti.
- Il badge "Modificato da Claude" sulla card spostata.
