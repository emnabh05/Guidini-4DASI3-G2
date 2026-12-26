import { decoder } from './fonds';

describe('Tracé de la route', () => {
  it('décode l’exemple officiel du format', () => {
    expect(decoder('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
    expect(decoder('')).toEqual([]);
  });
});
