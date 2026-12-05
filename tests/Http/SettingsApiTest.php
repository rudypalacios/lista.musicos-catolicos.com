<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Auth\Authenticator;
use App\Config;
use App\Http\AppFactory;
use App\Http\SessionCookie;
use App\Settings\InvalidSettings;
use App\Settings\SettingsRepository;
use PDO;
use PHPUnit\Framework\TestCase;
use Psr\Http\Message\ResponseInterface;
use Slim\App;
use Slim\Psr7\Factory\ServerRequestFactory;
use Slim\Psr7\Factory\StreamFactory;
use Tests\Support\TestDatabase;

/** The settings of Ajustes that follow the person to every device: the latest choice of each wins, and only valid ones are kept */
final class SettingsApiTest extends TestCase
{
    private PDO $pdo;
    /** @var App<\Psr\Container\ContainerInterface|null> */
    private App $app;

    protected function setUp(): void
    {
        $this->pdo = TestDatabase::migrated();
        (new Authenticator($this->pdo))->seedOwner('owner@example.com', 'correct horse', null);
        $env = ['DB_DRIVER' => 'sqlite', 'DB_PATH' => ':memory:', 'APP_ENV' => 'production'];
        $this->app = AppFactory::create($this->pdo, Config::fromEnv($env, '/app'), TestDatabase::MIGRATIONS);
    }

    /**
     * @param array<string, mixed>|null $json
     * @param array<string, string> $cookies
     */
    private function call(string $method, ?array $json = null, array $cookies = []): ResponseInterface
    {
        $request = (new ServerRequestFactory())->createServerRequest($method, 'https://lista.test/api/settings', ['REMOTE_ADDR' => '3.3.3.3']);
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
    private function owner(): array
    {
        $request = (new ServerRequestFactory())->createServerRequest('POST', 'https://lista.test/api/login', ['REMOTE_ADDR' => '3.3.3.3'])
            ->withHeader('Content-Type', 'application/json')
            ->withBody((new StreamFactory())->createStream((string) json_encode(['email' => 'owner@example.com', 'password' => 'correct horse'])));
        $response = $this->app->handle($request);
        preg_match('~' . SessionCookie::NAME . '=([0-9a-f]+)~', $response->getHeaderLine('Set-Cookie'), $m);

        return [SessionCookie::NAME => $m[1]];
    }

    /** @return array<string, mixed> */
    /**
     * @param array<string, mixed> $changes
     * @param array<string, string> $cookies
     * @return array<string, mixed>
     */
    private function put(array $changes, array $cookies): array
    {
        $response = $this->call('PUT', ['changes' => $changes], $cookies);
        $this->assertSame(200, $response->getStatusCode(), (string) $response->getBody());

        return $this->body($response)['settings'];
    }

    public function testNeedsASession(): void
    {
        $this->assertSame(401, $this->call('GET')->getStatusCode());
        $this->assertSame(401, $this->call('PUT', ['changes' => []])->getStatusCode());
    }

    public function testAnAccountThatNeverChoseHoldsNothing(): void
    {
        $response = $this->call('GET', null, $this->owner());
        $this->assertSame(200, $response->getStatusCode());
        $this->assertSame('{"settings":{}}', (string) $response->getBody());
    }

    public function testKeepsWhatAnyDeviceChoseAndAnswersWithTheWhole(): void
    {
        $cookies = $this->owner();
        $now = (int) (microtime(true) * 1000);
        $this->put(['notation' => ['value' => 'english', 'updatedAt' => $now - 5000]], $cookies);
        $after = $this->put(['instruments' => ['value' => ['guitar', 'piano'], 'updatedAt' => $now - 4000]], $cookies);
        $this->assertSame(['value' => 'english', 'updatedAt' => $now - 5000], $after['notation']);
        $this->assertSame(['guitar', 'piano'], $after['instruments']['value']);
        $read = $this->body($this->call('GET', null, $cookies))['settings'];
        $this->assertSame($after, $read);
    }

    public function testTheLaterChoiceOfASettingWins(): void
    {
        $cookies = $this->owner();
        $now = (int) (microtime(true) * 1000);
        $this->put(['keepAwake' => ['value' => false, 'updatedAt' => $now - 1000]], $cookies);
        $after = $this->put(['keepAwake' => ['value' => true, 'updatedAt' => $now - 9000]], $cookies);
        $this->assertSame(['value' => false, 'updatedAt' => $now - 1000], $after['keepAwake'], 'an older choice does not replace a newer one');
        $after = $this->put(['keepAwake' => ['value' => true, 'updatedAt' => $now - 500]], $cookies);
        $this->assertSame(['value' => true, 'updatedAt' => $now - 500], $after['keepAwake']);
    }

    public function testTheMasterSwitchOfChordDiagramsFollowsTheAccount(): void
    {
        $cookies = $this->owner();
        $now = (int) (microtime(true) * 1000);
        $after = $this->put(['chordDiagrams' => ['value' => false, 'updatedAt' => $now - 100]], $cookies);
        $this->assertSame(['value' => false, 'updatedAt' => $now - 100], $after['chordDiagrams']);
        $this->assertSame($after, $this->body($this->call('GET', null, $cookies))['settings']);
    }

    public function testRefusesWhatTheAppCannotHaveAndKeepsNothingOfThatRequest(): void
    {
        $cookies = $this->owner();
        $now = (int) (microtime(true) * 1000);
        $bad = [
            ['lyricSize' => ['value' => 3, 'updatedAt' => $now]],
            ['notation' => ['value' => 'klingon', 'updatedAt' => $now]],
            ['colors' => ['value' => 'Rojo <b>', 'updatedAt' => $now]],
            ['keepAwake' => ['value' => 'yes', 'updatedAt' => $now]],
            ['chordDiagrams' => ['value' => 'no', 'updatedAt' => $now]],
            ['instruments' => ['value' => [], 'updatedAt' => $now]],
            ['instruments' => ['value' => ['guitar', 'guitar'], 'updatedAt' => $now]],
            ['instruments' => ['value' => ['lute'], 'updatedAt' => $now]],
            ['notation' => ['value' => 'latin', 'updatedAt' => 0]],
            ['notation' => ['value' => 'latin', 'updatedAt' => $now + 10 * 86_400_000]],
            ['notation' => ['value' => 'latin']],
        ];
        foreach ($bad as $changes) {
            $response = $this->call('PUT', ['changes' => $changes + ['keepAwake' => ['value' => false, 'updatedAt' => $now]]], $cookies);
            $this->assertSame(400, $response->getStatusCode(), json_encode($changes) ?: '');
        }
        $this->assertSame('{"settings":{}}', (string) $this->call('GET', null, $cookies)->getBody(), 'a request with a bad setting stores none of its settings');
        $this->assertSame(400, $this->call('PUT', [], $cookies)->getStatusCode());
    }

    public function testEachAccountHasItsOwn(): void
    {
        $settings = new SettingsRepository($this->pdo);
        $now = (int) (microtime(true) * 1000);
        $settings->apply('user-one', ['notation' => ['value' => 'english', 'updatedAt' => $now]], $now);

        $this->assertSame([], $settings->all('user-two'));
        $this->assertSame('english', $settings->all('user-one')['notation']['value']);
        $this->expectException(InvalidSettings::class);
        $settings->apply('user-two', ['nope' => ['value' => 1, 'updatedAt' => $now]], $now);
    }
}
