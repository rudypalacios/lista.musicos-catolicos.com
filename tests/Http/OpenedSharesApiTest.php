<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Config;
use App\Database\Query;
use App\Http\AppFactory;
use App\Http\SessionCookie;
use App\Share\OpenedShares;
use App\Share\ShareRepository;
use App\Share\SongShareRepository;
use App\Uuid;
use PDO;
use PHPUnit\Framework\TestCase;
use Psr\Http\Message\ResponseInterface;
use Slim\App;
use Slim\Psr7\Factory\ServerRequestFactory;
use Slim\Psr7\Factory\StreamFactory;
use Tests\Support\RecordingMailer;
use Tests\Support\TestDatabase;

/** The links of others a signed-in person opened ("Compartidos → Conmigo"): kept as codes, read from the link each time */
final class OpenedSharesApiTest extends TestCase
{
    private const LIST = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    private const SONG = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    private const SITE = 'https://lista.example.org';

    private PDO $pdo;
    private RecordingMailer $mailer;
    /** @var App<\Psr\Container\ContainerInterface|null> */
    private App $app;

    protected function setUp(): void
    {
        $this->pdo = TestDatabase::migrated();
        foreach (['ana@example.com', 'beto@example.com'] as $email) {
            $this->pdo
                ->prepare('INSERT INTO users (id, email, password_hash, created_at, email_verified_at) VALUES (?, ?, ?, ?, ?)')
                ->execute([Uuid::v4(), $email, password_hash('clave larga', PASSWORD_DEFAULT), gmdate('Y-m-d H:i:s'), 1]);
        }
        $this->mailer = new RecordingMailer();
        $env = ['DB_DRIVER' => 'sqlite', 'DB_PATH' => ':memory:', 'APP_ENV' => 'production', 'APP_URL' => self::SITE];
        $this->app = AppFactory::create($this->pdo, Config::fromEnv($env, '/app'), TestDatabase::MIGRATIONS, $this->mailer);
    }

    /**
     * @param array<string, mixed>|null $json
     * @param array<string, string> $cookies
     */
    private function call(string $method, string $uri, ?array $json = null, array $cookies = [], string $ip = '3.3.3.3'): ResponseInterface
    {
        $request = (new ServerRequestFactory())->createServerRequest($method, 'https://lista.test' . $uri, ['REMOTE_ADDR' => $ip]);
        if ($json !== null) {
            $body = (new StreamFactory())->createStream((string) json_encode($json));
            $request = $request->withHeader('Content-Type', 'application/json')->withBody($body);
        }

        return $this->app->handle($request->withCookieParams($cookies));
    }

    /** @return array<string, mixed> */
    private function body(ResponseInterface $response): array
    {
        $data = json_decode((string) $response->getBody(), true);
        $this->assertIsArray($data);

        return $data;
    }

    /** @return array<string, string> */
    private function login(string $email): array
    {
        $response = $this->call('POST', '/api/login', ['email' => $email, 'password' => 'clave larga']);
        $this->assertSame(200, $response->getStatusCode());
        preg_match('~' . SessionCookie::NAME . '=([0-9a-f]+)~', $response->getHeaderLine('Set-Cookie'), $m);

        return [SessionCookie::NAME => $m[1]];
    }

    /** @param array<string, string> $cookies */
    private function pushSong(array $cookies, string $title): void
    {
        $response = $this->call('POST', '/api/sync', [
            'songs' => [[
                'id' => self::SONG, 'title' => $title, 'author' => '', 'body' => '[C]x', 'updatedAt' => 1000, 'deleted' => false,
                'tags' => [],
            ]],
        ], $cookies);
        $this->assertSame(200, $response->getStatusCode());
    }

    /** @param array<string, string> $cookies */
    private function shareSong(array $cookies): string
    {
        return (string) $this->body($this->call('PUT', '/api/songs/' . self::SONG . '/share', [], $cookies))['code'];
    }

    /**
     * @param array<string, string> $cookies
     * @return list<array<string, mixed>>
     */
    private function opened(array $cookies): array
    {
        $rows = $this->body($this->call('GET', '/api/opened', null, $cookies))['opened'];
        $this->assertIsArray($rows);

        return $rows;
    }

    public function testItNeedsASession(): void
    {
        $this->assertSame(401, $this->call('GET', '/api/opened')->getStatusCode());
        $this->assertSame(401, $this->call('PUT', '/api/opened/' . str_repeat('a', 32), [])->getStatusCode());
        $this->assertSame(401, $this->call('DELETE', '/api/opened/' . str_repeat('a', 32), [])->getStatusCode());
    }

    public function testOpeningASongOrListOfSomebodyElseKeepsItAndOpeningItAgainDoesNotRepeatIt(): void
    {
        $ana = $this->login('ana@example.com');
        $beto = $this->login('beto@example.com');
        $this->pushSong($beto, 'Canto de Beto');
        $songCode = $this->shareSong($beto);
        $this->call('POST', '/api/sync', ['setlists' => [[
            'id' => self::LIST, 'title' => 'Misa de Beto', 'eventDate' => '2026-11-01', 'notes' => '', 'items' => [],
            'parts' => [['id' => 'entrada', 'name' => 'Entrada']], 'starred' => false, 'updatedAt' => 1000, 'deleted' => false,
        ]]], $beto);
        $listCode = (string) $this->body($this->call('PUT', '/api/lists/' . self::LIST . '/share', ['withLyrics' => false], $beto))['code'];

        $this->assertSame(['kept' => true], $this->body($this->call('PUT', '/api/opened/' . $songCode, [], $ana)));
        usleep(3000); // the moment is kept in milliseconds
        $this->call('PUT', '/api/opened/' . $listCode, [], $ana);
        usleep(3000);
        $this->call('PUT', '/api/opened/' . $songCode, [], $ana);

        $rows = $this->opened($ana);
        $this->assertCount(2, $rows);
        $this->assertSame($songCode, $rows[0]['code'], 'the one opened last comes first');
        $this->assertEquals(
            ['kind' => 'song', 'title' => 'Canto de Beto', 'author' => '', 'available' => true],
            array_intersect_key($rows[0], array_flip(['kind', 'title', 'author', 'available']))
        );
        $this->assertEquals(
            ['kind' => 'list', 'title' => 'Misa de Beto', 'withLyrics' => false, 'available' => true],
            array_intersect_key($rows[1], array_flip(['kind', 'title', 'withLyrics', 'available']))
        );
        // Nothing says who shared it, and Beto's own list of what he has opened is his alone
        $this->assertArrayNotHasKey('userId', $rows[0]);
        $this->assertSame([], $this->opened($beto));
    }

    public function testOwnLinksAndCodesThatLeadNowhereAreNotKept(): void
    {
        $ana = $this->login('ana@example.com');
        $this->pushSong($ana, 'Canto de Ana');
        $own = $this->shareSong($ana);

        $this->assertSame(['kept' => false], $this->body($this->call('PUT', '/api/opened/' . $own, [], $ana)));
        $this->assertSame(404, $this->call('PUT', '/api/opened/' . str_repeat('a', 32), [], $ana)->getStatusCode());
        $this->assertSame(404, $this->call('PUT', '/api/opened/not-a-code', [], $ana)->getStatusCode());
        $this->assertSame([], $this->opened($ana));
    }

    public function testAStoppedLinkStaysAsGoneUntilThePersonRemovesIt(): void
    {
        $ana = $this->login('ana@example.com');
        $beto = $this->login('beto@example.com');
        $this->pushSong($beto, 'Canto de Beto');
        $code = $this->shareSong($beto);
        $this->call('PUT', '/api/opened/' . $code, [], $ana);

        $this->call('DELETE', '/api/songs/' . self::SONG . '/share', [], $beto);

        $this->assertSame([['code' => $code, 'available' => false]], array_map(
            static fn (array $row): array => array_intersect_key($row, ['code' => 0, 'available' => 0]),
            $this->opened($ana)
        ));
        $this->call('DELETE', '/api/opened/' . $code, [], $ana);
        $this->call('DELETE', '/api/opened/' . $code, [], $ana);
        $this->assertSame([], $this->opened($ana));
    }

    public function testAPersonKeepsAtMostTheLatestHundred(): void
    {
        $beto = $this->login('beto@example.com');
        $this->pushSong($beto, 'Canto de Beto');
        $ana = $this->login('ana@example.com');
        $anaId = (string) Query::scalar($this->pdo, "SELECT id FROM users WHERE email = 'ana@example.com'");
        $betoId = (string) Query::scalar($this->pdo, "SELECT id FROM users WHERE email = 'beto@example.com'");
        $opened = new OpenedShares($this->pdo, new ShareRepository($this->pdo), new SongShareRepository($this->pdo));
        for ($n = 1; $n <= OpenedShares::MAX + 1; $n++) {
            $code = str_pad((string) $n, 32, '0', STR_PAD_LEFT);
            $this->pdo
                ->prepare('INSERT INTO song_shares (code, user_id, song_id, created_at, revoked_at) VALUES (?, ?, ?, 1, NULL)')
                ->execute([$code, $betoId, self::SONG]);
            $this->assertTrue($opened->remember($anaId, $code, $n));
        }

        $rows = $this->opened($ana);
        $this->assertCount(OpenedShares::MAX, $rows);
        $this->assertSame(str_pad((string) (OpenedShares::MAX + 1), 32, '0', STR_PAD_LEFT), $rows[0]['code']);
        $this->assertSame(str_pad('2', 32, '0', STR_PAD_LEFT), $rows[OpenedShares::MAX - 1]['code'], 'the first one was forgotten');
    }
}
