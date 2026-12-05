<?php

declare(strict_types=1);

namespace App\Settings;

use PDO;

/**
 * The settings of Ajustes that follow a person to every device. Each setting is stored with the moment it was chosen, so a change
 * wins over an older one whatever device made it, and a device that changed another setting while offline loses nothing.
 */
final class SettingsRepository
{
    /** A device whose clock is ahead cannot pin a setting forever: a moment further than this in the future is refused */
    private const MAX_AHEAD_MS = 86_400_000;

    private const INSTRUMENTS = ['guitar', 'ukulele', 'piano', 'mandolin', 'banjo'];

    public function __construct(private readonly PDO $pdo)
    {
    }

    /** @return array<string, array{value: mixed, updatedAt: int}> */
    public function all(string $userId): array
    {
        return $this->decode($this->read($userId));
    }

    /**
     * Applies what the device sends: a setting is replaced only by a later choice of it. Returns what the server holds after.
     *
     * @param array<mixed> $changes setting => ['value' => …, 'updatedAt' => epoch ms]
     * @return array<string, array{value: mixed, updatedAt: int}>
     * @throws InvalidSettings when a setting is unknown or its value is not one the app can have
     */
    public function apply(string $userId, array $changes, int $now): array
    {
        $checked = [];
        foreach ($changes as $key => $change) {
            if (!is_string($key) || !is_array($change) || !array_key_exists('value', $change)) {
                throw new InvalidSettings('Un ajuste no tiene el formato esperado.');
            }
            $stamp = $change['updatedAt'] ?? null;
            if (!is_int($stamp) || $stamp <= 0 || $stamp > $now + self::MAX_AHEAD_MS) {
                throw new InvalidSettings('El ajuste «' . $key . '» trae una fecha que no es válida.');
            }
            $checked[$key] = ['v' => $this->validate($key, $change['value']), 't' => $stamp];
        }

        $this->pdo->beginTransaction();
        try {
            $raw = $this->read($userId);
            $stored = $raw === null ? [] : $this->rows($raw);
            foreach ($checked as $key => $next) {
                if (!isset($stored[$key]) || $next['t'] > $stored[$key]['t']) {
                    $stored[$key] = $next;
                }
            }
            $json = json_encode($stored, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
            if ($raw === null) {
                $this->pdo->prepare('INSERT INTO user_settings (user_id, data) VALUES (?, ?)')->execute([$userId, $json]);
            } else {
                $this->pdo->prepare('UPDATE user_settings SET data = ? WHERE user_id = ?')->execute([$json, $userId]);
            }
            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }

        return $this->decode(json_encode($stored, JSON_THROW_ON_ERROR));
    }

    private function validate(string $key, mixed $value): mixed
    {
        switch ($key) {
            case 'notation':
                if ($value === 'latin' || $value === 'english') {
                    return $value;
                }
                break;
            case 'colors':
                // The id of a pair of colours; which ones exist is the app's business (a newer app may have more)
                if (is_string($value) && preg_match('/^[a-z0-9-]{1,40}$/', $value) === 1) {
                    return $value;
                }
                break;
            case 'keepAwake':
            case 'chordDiagrams':
                if (is_bool($value)) {
                    return $value;
                }
                break;
            case 'instruments':
                if (
                    is_array($value) && array_is_list($value) && $value !== []
                    && count($value) === count(array_unique($value))
                    && array_diff($value, self::INSTRUMENTS) === []
                ) {
                    return $value;
                }
                break;
            default:
                throw new InvalidSettings('El ajuste «' . $key . '» no existe.');
        }

        throw new InvalidSettings('El valor del ajuste «' . $key . '» no es válido.');
    }

    private function read(string $userId): ?string
    {
        $statement = $this->pdo->prepare('SELECT data FROM user_settings WHERE user_id = ?');
        $statement->execute([$userId]);
        $data = $statement->fetchColumn();

        return $data === false ? null : (string) $data;
    }

    /** @return array<string, array{v: mixed, t: int}> */
    private function rows(string $raw): array
    {
        $decoded = json_decode($raw, true);

        return is_array($decoded) ? $decoded : [];
    }

    /** @return array<string, array{value: mixed, updatedAt: int}> */
    private function decode(?string $raw): array
    {
        $out = [];
        foreach ($raw === null ? [] : $this->rows($raw) as $key => $row) {
            $out[$key] = ['value' => $row['v'], 'updatedAt' => $row['t']];
        }

        return $out;
    }
}
