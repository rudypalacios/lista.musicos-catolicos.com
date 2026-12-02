import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MASS_PARTS } from '../src/mass.ts';

describe('mass parts', () => {
    it('has the sign of peace as an optional slot that explains itself', () => {
        const peace = MASS_PARTS.find((part) => part.id === 'paz');

        assert.equal(peace?.optional, true);
        assert.match(peace?.note ?? '', /No es parte de la misa/);
        assert.match(peace?.note ?? '', /en algunas parroquias se incluye/);
    });

    it('marks as optional only the parts a Mass can do without', () => {
        assert.deepEqual(
            MASS_PARTS.filter((part) => part.optional).map((part) => part.id),
            ['salmo', 'memorial', 'amen', 'paz', 'accion-de-gracias'],
        );
    });

    it('gives every part a tag, in the order of the Missal', () => {
        assert.deepEqual(
            MASS_PARTS.map((part) => [part.id, part.tag]),
            [
                ['entrada', 'Entrada'], ['senor-ten-piedad', 'Señor ten piedad'], ['gloria', 'Gloria'], ['salmo', 'Salmo'],
                ['aclamacion', 'Aclamación'], ['ofertorio', 'Ofertorio'], ['santo', 'Santo'], ['memorial', 'Memorial'],
                ['amen', 'Amén'], ['padre-nuestro', 'Padre nuestro'], ['paz', 'Paz'], ['cordero', 'Cordero de Dios'],
                ['comunion', 'Comunión'], ['accion-de-gracias', 'Acción de gracias'], ['salida', 'Salida'],
            ],
        );
    });
});
