# Kairos · database

SQLite integrato in Node (`node:sqlite`): niente installazioni native, funziona subito su Windows.
Il file del DB è `db/data/kairos.db` (non va su git).

```powershell
npm install
npm run reset      # svuota + ricarica i dati di esempio (da fare prima di ogni demo)
npm run seed       # aggiunge i dati di esempio (senza svuotare)
npm run typecheck
```

> L'avviso `ExperimentalWarning: SQLite is an experimental feature` è normale, si può ignorare.

## Voti dal calendario della demo

`npm run reset` carica i 18 meeting di esempio dello script della demo. Per usare invece i voti del
calendario completo della demo (utilità ed effort basso/medio/alto diventano 1/3/5):

```powershell
$env:SEED_FILE="../backend/example-data/calendario.json"; npm run reset
```

Va usato insieme a `MOCK_DATA_FILE` nel backend (vedi `backend/README.md`).

## File

- `schema.sql`: tabelle `events_cache` (fotografia degli eventi valutati) e `ratings` (rating + effort 1-5)
- `src/db.ts`: funzioni usate dal backend: `addRating`, `getRatings`, `getRatingsByEvent`, `getSummary`, `upsertEventSnapshot`, `clearAll`
- `src/seed.ts`: 18 meeting passati che coprono tutti e 4 i quadranti
- `src/reset.ts`: svuota e riesegue il seed
