-- Idempotency dikelola melalui sale_requests
ALTER TABLE transactions
DROP COLUMN idempotency_key;


CREATE TABLE sale_requests (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cashier_id BIGINT NOT NULL REFERENCES users(id),
    idempotency_key TEXT NOT NULL,
    request_hash CHAR(64) NOT NULL,
    transaction_id BIGINT UNIQUE REFERENCES transactions(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT sale_requests_cashier_key_unique
        UNIQUE (cashier_id, idempotency_key),

    CONSTRAINT sale_requests_hash_check
        CHECK (request_hash ~ '^[a-f0-9]{64}$')
);

CREATE INDEX idx_sale_requests_cashier_created
    ON sale_requests (cashier_id, created_at DESC);