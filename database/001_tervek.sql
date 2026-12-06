-- 001: a tervek táblája. A tervező SAJÁT adatbázisában (nem a CRM-ében).
-- Ezt az 1. lépésnél már lefuttattad; új telepítésnél kell csak.
CREATE TABLE IF NOT EXISTS furniture_projects (
    id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name            VARCHAR(190) NOT NULL,
    customer_id     INT UNSIGNED NULL COMMENT 'CRM ügyfél azonosító',
    customer_name   VARCHAR(190) NULL,
    data            LONGTEXT     NOT NULL,
    created_by      INT UNSIGNED NULL COMMENT 'CRM felhasználó azonosító',
    updated_by      INT UNSIGNED NULL,
    updated_by_name VARCHAR(120) NULL,
    created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_fp_customer (customer_id),
    KEY idx_fp_updated (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
