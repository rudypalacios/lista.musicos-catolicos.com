<?php

declare(strict_types=1);

namespace App\Share;

use PDO;

/**
 * The links of other people a signed-in person opened ("Compartidos → Conmigo"). Only the code and the moment are kept; what
 * a link is (a list or a song, its title) is read from the link every time, so a link its owner stopped shows as gone, and the
 * owner never learns who opened it. Own links are not kept: they are in "Por mí".
 */
final class OpenedShares
{
    /** A person keeps at most this many; opening one more forgets the oldest */
    public const MAX = 100;

    public function __construct(
        private readonly PDO $pdo,
        private readonly ShareRepository $lists,
        private readonly SongShareRepository $songs
    ) {
    }

    /**
     * Keeps the link as opened now: true when kept, false when it is the person's own link (it is in "Por mí", nothing is
     * kept) and null when the code is not a live link at all.
     */
    public function remember(string $userId, string $code, int $now): ?bool
    {
        $statement = $this->pdo->prepare(
            'SELECT user_id FROM shares WHERE code = ? AND revoked_at IS NULL '
            . 'UNION SELECT user_id FROM song_shares WHERE code = ? AND revoked_at IS NULL'
        );
        $statement->execute([$code, $code]);
        $owner = $statement->fetchColumn();
        if ($owner === false) {
            return null;
        }
        if ((string) $owner === $userId) {
            return false;
        }

        // Looked up first: MySQL counts only rows that changed, so an update in the same millisecond would look like a miss
        $known = $this->pdo->prepare('SELECT 1 FROM opened_shares WHERE user_id = ? AND code = ?');
        $known->execute([$userId, $code]);
        if ($known->fetchColumn() !== false) {
            $this->pdo
                ->prepare('UPDATE opened_shares SET opened_at = ? WHERE user_id = ? AND code = ?')
                ->execute([$now, $userId, $code]);
        } else {
            $this->pdo
                ->prepare('INSERT INTO opened_shares (user_id, code, opened_at) VALUES (?, ?, ?)')
                ->execute([$userId, $code, $now]);
            $this->prune($userId);
        }

        return true;
    }

    /** Takes the link off the person's list; twice, or one never kept, is fine */
    public function forget(string $userId, string $code): void
    {
        $this->pdo->prepare('DELETE FROM opened_shares WHERE user_id = ? AND code = ?')->execute([$userId, $code]);
    }

    /**
     * What the person opened, the latest first, each with what it is now; a link that leads nowhere any more has only its code.
     *
     * @return list<array<string, mixed>>
     */
    public function of(string $userId): array
    {
        $statement = $this->pdo->prepare(
            'SELECT code, opened_at FROM opened_shares WHERE user_id = ? ORDER BY opened_at DESC, code LIMIT ' . self::MAX
        );
        $statement->execute([$userId]);

        $rows = [];
        foreach ($statement->fetchAll() as $row) {
            $code = (string) $row['code'];
            $what = $this->lists->summary($code) ?? $this->songs->summary($code);
            $rows[] = ['code' => $code, 'openedAt' => (int) $row['opened_at'], 'available' => $what !== null] + ($what ?? []);
        }

        return $rows;
    }

    private function prune(string $userId): void
    {
        $statement = $this->pdo->prepare(
            'SELECT code FROM opened_shares WHERE user_id = ? ORDER BY opened_at DESC, code LIMIT 1000 OFFSET ' . self::MAX
        );
        $statement->execute([$userId]);
        foreach ($statement->fetchAll(PDO::FETCH_COLUMN) as $code) {
            $this->forget($userId, (string) $code);
        }
    }
}
