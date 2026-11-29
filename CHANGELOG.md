# Changelog

Le modifiche rilevanti di Kairos. Il formato segue [Keep a Changelog](https://keepachangelog.com/it-IT/1.1.0/) e le versioni seguono il [Semantic Versioning](https://semver.org/lang/it/).

## [0.1.0] - 2026-11-29

Prima versione pubblica: il prototipo dell'hackathon del 26 novembre 2026, sistemato per la pubblicazione.

### Aggiunto

- Server MCP con 11 tool e il prompt `weekly_review`, in stdio per Claude Desktop e in HTTP per claude.ai e l'app mobile.
- Backend Express con connettori Google Calendar, ICS e mock, slot liberi, voti di utilità ed effort, riepilogo per quadrante.
- Previsione di utilità ed effort per i meeting non ancora valutati e suggerimento di a chi delegare dall'organigramma.
- Web app in Next.js: calendario settimanale, dettaglio evento, impact dei prossimi meeting, suggerimenti e attività di Claude in tempo reale.
- Workflow di GitHub Actions per database, backend e server MCP, accanto a quello della web app.
- Dependabot per le dipendenze npm e le GitHub Actions.
- Licenza MIT.

### Modificato

- Il progetto si chiama Kairos: nomi dei pacchetti, server MCP, variabile `KAIROS_DB_PATH` e file `kairos.db`.
- I dati della demo si spostano sulla settimana corrente, nella web app, nel connettore mock e nel seed del database, così la demo non resta vuota.
- README riscritto per chi scopre il progetto, con screenshot, architettura e limiti noti.

### Sicurezza

- Il backend e il server MCP in HTTP ascoltano solo su `127.0.0.1`.
- Il backend non manda più header CORS e rifiuta le richieste con un header Host diverso da localhost, contro il DNS rebinding.
- `PATCH /events/:id` accetta solo `title`, `start`, `end` e `attendees`: prima si potevano sovrascrivere campi come `readonly` e `id`.

### Rimosso

- `backend/example-data/organigramma.json`, copia identica di `backend/data/organigramma.json`.
- `frontend-next/AGENTS.md`, generato automaticamente da Next.js.

[0.1.0]: https://github.com/AlexandruD18/kairos/releases/tag/v0.1.0
