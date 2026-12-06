-- 002: anyag- és vasalatkönyvtár (2. lépés). A tervező SAJÁT adatbázisában, egyszer kell lefuttatni.
CREATE TABLE IF NOT EXISTS library_items (
    type        ENUM('material','hardware') NOT NULL,
    id          VARCHAR(64)  NOT NULL,
    data        TEXT         NOT NULL,
    sort_order  INT          NOT NULL DEFAULT 0,
    updated_by  INT UNSIGNED NULL COMMENT 'CRM felhasználó azonosító',
    updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (type, id),
    KEY idx_li_sort (sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
