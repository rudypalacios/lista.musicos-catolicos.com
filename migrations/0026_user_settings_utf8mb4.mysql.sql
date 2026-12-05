-- MySQL only: the table of 0025 is made with the database's default charset, which on a host whose database was made as
-- plain "utf8" has 3 bytes per character (see 0003).
ALTER TABLE user_settings CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
