CREATE TABLE categories (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(80) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT categories_name_not_empty
        CHECK (LENGTH(TRIM(name)) > 0)
);

CREATE UNIQUE INDEX idx_categories_name_lower
    ON categories (LOWER(name));


CREATE TABLE products (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_id BIGINT NOT NULL REFERENCES categories(id),
    name VARCHAR(120) NOT NULL,
    price NUMERIC(14,2) NOT NULL CHECK (price >= 0),
    stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT products_name_not_empty
        CHECK (LENGTH(TRIM(name)) > 0)
);

CREATE INDEX idx_products_category
    ON products (category_id);

CREATE INDEX idx_products_active
    ON products (is_active);


CREATE TABLE stock_movements (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id BIGINT NOT NULL REFERENCES products(id),
    actor_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    quantity_change INTEGER NOT NULL CHECK (quantity_change <> 0),
    stock_before INTEGER NOT NULL CHECK (stock_before >= 0),
    stock_after INTEGER NOT NULL CHECK (stock_after >= 0),
    reason VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT stock_movement_quantity_check
        CHECK (stock_after = stock_before + quantity_change),

    CONSTRAINT stock_movement_reason_not_empty
        CHECK (LENGTH(TRIM(reason)) > 0)
);

CREATE INDEX idx_stock_movements_product
    ON stock_movements (product_id, created_at DESC);