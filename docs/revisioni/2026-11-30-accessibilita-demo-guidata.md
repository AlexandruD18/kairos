# Accessibilità WCAG 2.1 AA: demo guidata

Audit indipendente fatto da un agente separato il 30 novembre 2026, sul branch `feat/demo-guidata`. Metodo: lettura del codice, albero di accessibilità, tastiera dall'inizio alla fine della demo, osservazione delle regioni live, contrasti calcolati, viewport 1440, 390 e 320 px, `prefers-reduced-motion`. Non sono stati usati NVDA o VoiceOver veri.

## Verdetto prima delle correzioni

Non conforme AA. Bloccavano la conformità il focus perso in due momenti (2.4.3), le regioni live ripetute (4.1.3) e alcune informazioni delle card affidate solo al colore (1.4.1).

Passavano già: contrasto del testo (tutto sopra 4.5:1), pattern ARIA delle schede, riflusso a 320 px, `prefers-reduced-motion`, controlli principali da 44 px.

## Problemi

| # | Gravità | Criterio | Problema | Correzione proposta |
|---|---|---|---|---|
| 1 | Alto | 2.4.3 | Il focus va su `<body>` quando la demo parte e quando finisce | Spostare il focus in modo esplicito: invio, titolo finale, pulsante di avvio |
| 2 | Alto | 4.1.3 | `<output>` live, nome del pulsante che cambia, tool e "Claude sta rispondendo" annunciati più volte | Una sola regione live (il log); nome fisso del pulsante; tool e indicatore nascosti agli screen reader con un riassunto |
| 3 | Medio | 1.4.1 | Categoria, pallini U/E e "Da valutare" nelle card piccole solo a colori; verde e arancio a 1.03:1 tra loro | Lettere nei pallini, testo anche nelle card corte |
| 4 | Medio | 2.4.7, 1.4.1 | Anello dell'evidenziazione identico al focus | Segnale diverso per l'evidenziazione |
| 5 | Medio | 2.4.3, 4.1.3 | "Guarda nel calendario" non sposta il focus | Focus sulla card dopo lo scroll |
| 6 | Medio | 1.3.1, 4.1.2 | Stato "evidenziato" o "modificato" non esposto | Stato nel nome accessibile della card |
| 7 | Medio | 1.3.1, 2.4.6 | Nomi delle card senza giorno | Giorno nel nome accessibile |
| 8 | Basso | progetto | Link finale, "Ricomincia" e voci della risposta sotto i 44 px | `min-height: 44px` |
| 9 | Basso | 2.4.4 | Scopo delle voci solo nel `title` | Testo nascosto ", mostra nel calendario" |
| 10 | Basso | 1.3.1 | Salto da h1 a h3 | h2 |
| 11 | Basso | 2.3.3 | Transizione della barra non ridotta | `transition-duration` nel blocco reduced-motion |

## Contrasti misurati

| Elemento | Colori | Rapporto | Esito |
|---|---|---|---|
| Testo secondario | #4a5b78 / #fff | 6.87 | ok |
| Testo dell'introduzione | #33475f / #fff | 9.51 | ok |
| Nomi dei tool | #1d4ed8 / #e0eaff | 5.55 | ok |
| Fumetto dell'utente | #fff / #0b2545 | 15.39 | ok |
| Icona di invio | #fff / #2563eb | 5.17 | ok |
| Anello del focus | #2563eb / #fff | 5.17 | ok |
| Strisce delle categorie | da 3.19 a 4.83 sul bianco | | ok singolarmente, non come unico segnale |

## Esito delle correzioni

Tutti gli 11 punti sono stati corretti sul branch `feat/demo-guidata`. Dove si poteva, sono coperti da test automatici in `frontend-next/test/demoChat.test.tsx`.

| # | Correzione |
|---|---|
| 1 | Focus spostato in modo esplicito: all'avvio sul pulsante di invio, alla fine sul titolo "Fine della demo", dopo "Ricomincia" sul pulsante di avvio |
| 2 | Una sola regione live (il log); nome del pulsante sempre "Invia la domanda a Claude", stato solo in `aria-disabled`; tool e indicatore di attesa nascosti, con un riassunto ("Claude usa 3 tool del server MCP") |
| 3 | Lettere A/M/B nei pallini, "?" e "Da valutare" anche nelle card corte, categoria nel nome accessibile |
| 4 | L'evidenziazione usa sfondo azzurro, bordo navy e badge "Citato da Claude"; l'outline blu resta solo al focus |
| 5 | Dopo lo scroll il focus va sulla card |
| 6 | "citato da Claude" e "modificato da Claude" nel nome accessibile della card |
| 7 | Giorno nel nome accessibile ("martedì 1, 09:00") |
| 8 | Link finali, "Ricomincia" e voci della risposta a 44 px |
| 9 | Testo nascosto ", mostra nel calendario" al posto del `title` |
| 10 | Titoli della demo come h2 |
| 11 | `transition-duration` ridotta nel blocco `prefers-reduced-motion` |
