// Runs in every test worker. global-setup.ts has already checked that
// DATABASE_URL_TEST is set and is not the dev/prod database, so pointing
// DATABASE_URL at it makes lib/db/client (and anything using it) hit the test branch.
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;
