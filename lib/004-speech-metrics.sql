BEGIN;
ALTER TABLE conversation_messages ADD COLUMN metrics TEXT;
PRAGMA user_version=4;
COMMIT;
