<?php

declare(strict_types=1);

namespace App\Http\Actions;

use App\Auth\User;
use App\Http\Json;
use App\Http\Middleware\RequireUser;
use App\Share\OpenedShares;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;

/**
 * The links of others the signed-in person opened ("Compartidos → Conmigo"):
 * GET /api/opened → {opened: [...]}, PUT /api/opened/{code} keeps one, DELETE /api/opened/{code} takes it off.
 */
final class OpenedAction
{
    public function __construct(private readonly OpenedShares $opened)
    {
    }

    public function index(ServerRequestInterface $request, ResponseInterface $response): ResponseInterface
    {
        $user = $this->user($request);

        return $user === null ? $this->signedOut($response) : Json::respond($response, ['opened' => $this->opened->of($user->id)]);
    }

    /**
     * @param array<string, string> $args
     */
    public function remember(ServerRequestInterface $request, ResponseInterface $response, array $args): ResponseInterface
    {
        $user = $this->user($request);
        if ($user === null) {
            return $this->signedOut($response);
        }
        $code = $this->code($args);
        $kept = $code === null ? null : $this->opened->remember($user->id, $code, (int) (microtime(true) * 1000));
        if ($kept === null) {
            return Json::error($response, 404, 'not_found', 'Este enlace ya no existe.');
        }

        return Json::respond($response, ['kept' => $kept]);
    }

    /**
     * @param array<string, string> $args
     */
    public function forget(ServerRequestInterface $request, ResponseInterface $response, array $args): ResponseInterface
    {
        $user = $this->user($request);
        if ($user === null) {
            return $this->signedOut($response);
        }
        $code = $this->code($args);
        if ($code !== null) {
            $this->opened->forget($user->id, $code);
        }

        return Json::respond($response, ['kept' => false]);
    }

    private function user(ServerRequestInterface $request): ?User
    {
        $user = $request->getAttribute(RequireUser::ATTRIBUTE);

        return $user instanceof User ? $user : null;
    }

    private function signedOut(ResponseInterface $response): ResponseInterface
    {
        return Json::error($response, 401, 'unauthenticated', 'Inicia sesión para continuar.');
    }

    /** @param array<string, string> $args */
    private function code(array $args): ?string
    {
        $code = $args['code'] ?? '';

        return preg_match('~^[0-9a-f]{32}$~', $code) === 1 ? $code : null;
    }
}
