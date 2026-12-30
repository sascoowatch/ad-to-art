import assert from 'node:assert';
import { publicImageId } from '../tools/rights.mjs';

const record = (imageRights, textRights) => ({
  subject_of: [
    { digitally_carried_by: [{ access_point: [{ id: 'https://iiif.micr.io/AbC/full/max/0/default.jpg' }], referred_to_by: [{ content: imageRights }] }] },
    { digitally_carried_by: [{ access_point: [{ id: 'https://example.org/page' }], referred_to_by: [{ content: textRights }] }] },
  ],
});
const PD = 'https://creativecommons.org/publicdomain/mark/1.0/';
const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
const INC = 'https://rightsstatements.org/vocab/InC/1.0/';

assert.strictEqual(publicImageId(record(PD, INC)), 'AbC');
assert.strictEqual(publicImageId(record(CC0, INC)), 'AbC');
assert.strictEqual(publicImageId(record(INC, CC0)), null); // the Bep Rietveld case
assert.strictEqual(publicImageId({}), null);
console.log('rights: all assertions passed');
