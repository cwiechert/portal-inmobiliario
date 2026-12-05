import { describe, expect, it } from 'vitest';
import { fold } from './text';

describe('fold', () => {
  it('drops accents and upper case', () => {
    expect(fold('Ñuñoa')).toBe('nunoa');
    expect(fold('Depto. en Vitacura, AMPLIA TERRAZA')).toBe('depto. en vitacura, amplia terraza');
    expect(fold('José María Caro 1234')).toBe('jose maria caro 1234');
  });

  it('leaves plain text as it is', () => {
    expect(fold('3d + servicio')).toBe('3d + servicio');
    expect(fold('')).toBe('');
  });
});
