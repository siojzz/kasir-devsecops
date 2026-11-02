CREATE TABLE transactions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    transaction_code TEXT NOT NULL UNIQUE,
    idempotency_key TEXT NOT NULL UNIQUE,
    cashier_id BIGINT NOT NULL REFERENCES users(id),
    total_price NUMERIC(14,2) NOT NULL CHECK (total_price >= 0),
    payment NUMERIC(14,2) NOT NULL CHECK (payment >= 0),
    change NUMERIC(14,2) NOT NULL CHECK (change >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT transaction_payment_check
        CHECK (payment >= total_price),

    CONSTRAINT transaction_change_check
        CHECK (change = payment - total_price)
);


CREATE TABLE transaction_details (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    transaction_id BIGINT NOT NULL
        REFERENCES transactions(id) ON DELETE CASCADE,
    product_id BIGINT NOT NULL REFERENCES products(id),
    product_name_snapshot TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    price NUMERIC(14,2) NOT NULL CHECK (price >= 0),
    subtotal NUMERIC(14,2) NOT NULL CHECK (subtotal >= 0),

    CONSTRAINT transaction_detail_subtotal_check
        CHECK (subtotal = quantity * price)
);


CREATE INDEX idx_transactions_cashier
    ON transactions (cashier_id);

CREATE INDEX idx_transactions_created_at
    ON transactions (created_at DESC);

CREATE INDEX idx_transaction_details_transaction
    ON transaction_details (transaction_id);

CREATE INDEX idx_transaction_details_product
    ON transaction_details (product_id);