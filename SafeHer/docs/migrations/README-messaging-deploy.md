# Proposed messaging storage

The website ships with automatic messaging disabled. Its supported API is
`GET /api/messaging/config`. Neither the site release nor the account deletion
handler requires these optional tables. Keep these files out of automatic
production migrations.

## Rehearse with synthetic records

From SafeHer, run `bash tests/restore-drill.sh` with PostgreSQL 17 tools,
Bash and Python 3. The script creates a private disposable cluster and runs
the optional stage on a restored fixture. No production connection is needed.
To review the individual steps, use an isolated database with SafeHer's base
schema, server migrations, and equivalent application roles.

1. Check that the three optional tables are absent. Existing prototypes need
   a separate schema comparison and upgrade plan. IF NOT EXISTS cannot fix
   incompatible column types, missing ownership constraints or old grants.
2. Apply `messaging.sql` first in a transaction. It pairs each contact with
   its owner, restricts status values and prevents duplicate message claims.
3. Apply `messaging-receipts.sql`. The trigger records the initial delivery
   state and changes to status, attempts or cancellation in the same transaction.
   An unchanged callback adds no entry. The timestamp is local observation time.
   A history row alone cannot prove delivery.
4. Verify RLS, browser denial and the service grants. The service can select,
   insert and update consent and delivery rows. It can select and insert
   history rows. Test cross-account rejection, duplicate prevention, rollback
   and account deletion. User and contact deletion cascade through the foreign
   keys. The server needs no additional DELETE grants.
5. To suspend history in rehearsal, apply `messaging-receipts.rollback.sql`.
   It removes the trigger and function and revokes receipt inserts. History
   and its ownership constraint remain. Reapply the receipt proposal to record
   future changes. Intervening transitions cannot be reconstructed.

## Before any production change

Obtain separate approval. Verify an encrypted recovery point and a successful
isolated restore. Check table locks, volume, consent expiry, history retention,
purging and provider obligations. Use a protected connection configuration
and keep secrets out of command lines. Apply only a reviewed plan.
Database approval and provider activation are separate decisions.
