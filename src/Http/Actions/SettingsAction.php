<?php

declare(strict_types=1);

namespace App\Http\Actions;

use App\Auth\User;
use App\Http\Json;
use App\Http\Middleware\RequireUser;
use App\Settings\InvalidSettings;
use App\Settings\SettingsRepository;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;

/**
 * The settings of Ajustes that follow the person to every device.
 *
 * GET /api/settings → 200 {settings: {notation: {value, updatedAt}, …}}: what the account holds (a setting never chosen is missing).
 * PUT /api/settings {changes: {notation: {value, updatedAt}, …}} → 200 {settings}: a setting is replaced only by a later choice of it;
 * the answer is what the account holds after, so the device learns what won. 400 for a setting that does not exist or a value it cannot take.
 */
final class SettingsAction
{
    public function __construct(private readonly SettingsRepository $settings)
    {
    }

    public function read(ServerRequestInterface $request, ResponseInterface $response): ResponseInterface
    {
        $user = $request->getAttribute(RequireUser::ATTRIBUTE);
        if (!$user instanceof User) {
            return Json::error($response, 401, 'unauthenticated', 'Inicia sesión para continuar.');
        }

        return Json::respond($response, ['settings' => (object) $this->settings->all($user->id)]);
    }

    public function change(ServerRequestInterface $request, ResponseInterface $response): ResponseInterface
    {
        $user = $request->getAttribute(RequireUser::ATTRIBUTE);
        if (!$user instanceof User) {
            return Json::error($response, 401, 'unauthenticated', 'Inicia sesión para continuar.');
        }
        $body = $request->getParsedBody();
        $changes = is_array($body) ? ($body['changes'] ?? null) : null;
        if (!is_array($changes)) {
            return Json::error($response, 400, 'invalid_request', 'Faltan los ajustes que cambiaron.');
        }
        try {
            $settings = $this->settings->apply($user->id, $changes, (int) (microtime(true) * 1000));
        } catch (InvalidSettings $e) {
            return Json::error($response, 400, 'invalid_request', $e->getMessage());
        }

        return Json::respond($response, ['settings' => (object) $settings]);
    }
}
