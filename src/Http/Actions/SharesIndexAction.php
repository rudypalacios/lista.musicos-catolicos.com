<?php

declare(strict_types=1);

namespace App\Http\Actions;

use App\Auth\User;
use App\Http\Json;
use App\Http\Middleware\RequireUser;
use App\Share\ShareRepository;
use App\Share\SongShareRepository;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;

/**
 * GET /api/shares → 200 {lists: [...], songs: [...]}: every link the person has on now ("Compartidos → Por mí").
 * Only the person's own links, and only what the sheet of each already shows them: its code and what it carries.
 */
final class SharesIndexAction
{
    public function __construct(
        private readonly ShareRepository $lists,
        private readonly SongShareRepository $songs
    ) {
    }

    public function __invoke(ServerRequestInterface $request, ResponseInterface $response): ResponseInterface
    {
        $user = $request->getAttribute(RequireUser::ATTRIBUTE);
        if (!$user instanceof User) {
            return Json::error($response, 401, 'unauthenticated', 'Inicia sesión para continuar.');
        }

        return Json::respond($response, [
            'lists' => $this->lists->activeOf($user->id),
            'songs' => $this->songs->activeOf($user->id),
        ]);
    }
}
