import { describe, expect, test } from 'vitest';
import { canSeal, keyId, makeKeyPair, seal, sharedKey, unseal } from './seal';

describe('private view sealing', () => {
  test('the phone opens what the TV sealed for it; an eavesdropper cannot', async () => {
    expect(canSeal()).toBe(true);
    const tv = await makeKeyPair(), phone = await makeKeyPair(), spy = await makeKeyPair();
    const view = { character: { secret: 'You poisoned the eggnog.' }, killer: true };
    const sealed = await seal(await sharedKey(tv.priv, phone.pub), tv.pub, view);
    const wire = JSON.stringify(sealed);
    expect(wire).not.toContain('eggnog');
    expect(wire).not.toContain('killer');
    expect(await unseal(await sharedKey(phone.priv, sealed.hpub), sealed)).toEqual(view);
    await expect(unseal(await sharedKey(spy.priv, sealed.hpub), sealed)).rejects.toBeTruthy();
  });

  test('keyId fingerprints a public key and ignores private parts', async () => {
    const a = await makeKeyPair();
    expect(keyId(a.pub)).toBe(keyId({ ...a.pub, d: 'secret' } as JsonWebKey));
    expect(keyId(null)).toBe('');
  });
});
