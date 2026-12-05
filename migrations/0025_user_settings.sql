-- The settings of Ajustes that follow the person to every device (the owner asked on 2026-12-05): notation, reading colours, keeping
-- the screen on and the instruments whose chord diagrams are shown. One row per account; `data` is a JSON object with a key per
-- setting, each {"v": value, "t": when it was chosen (epoch ms)}, so two devices that changed different settings while apart both
-- keep their change and, for the same setting, the later one wins. A new setting needs no migration. The lyrics size, fitting the
-- song to the screen and the columns are the device's and are not here.
-- Written for MySQL and SQLite (the common subset), see the notes in 0001.
CREATE TABLE IF NOT EXISTS user_settings (
    user_id CHAR(36) NOT NULL PRIMARY KEY,
    data TEXT NOT NULL
);
