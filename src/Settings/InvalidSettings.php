<?php

declare(strict_types=1);

namespace App\Settings;

use InvalidArgumentException;

/** A setting the app does not have, or a value it cannot take; the message says which, in the words the person reads */
final class InvalidSettings extends InvalidArgumentException
{
}
