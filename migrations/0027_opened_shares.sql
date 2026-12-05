-- The links of other people that a signed-in person opened ("Compartidos → Conmigo", the owner decided on 2026-12-04): the
-- code of the link and when it was last opened, nothing about who shared it or what it shows (that is read from the link
-- itself every time, so a stopped link is just a code that leads nowhere). The person removes a row when they want; the
-- table is capped per person by the app (src/Share/OpenedShares.php). Written for MySQL and SQLite (the common subset).
CREATE TABLE IF NOT EXISTS opened_shares (
    user_id CHAR(36) NOT NULL,
    code CHAR(32) NOT NULL,
    opened_at BIGINT NOT NULL,
    PRIMARY KEY (user_id, code)
);
