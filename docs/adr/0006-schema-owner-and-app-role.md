# 0006: The database owner creates the table; the app cannot

## Decision

`docs/schema.sql` is run once by the Neon project owner. The API connects as `snag_api`, a role with read and write access to rows in `public` and no right to create or alter tables.

## Consequences

A bug or injection in the API cannot change the schema or drop the table. Schema changes are a deliberate step done by a person.
