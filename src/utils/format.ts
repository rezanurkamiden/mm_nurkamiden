export const formatRp = (num: number, hidden = false): string => {
  if (hidden) return 'Rp •••••••';
  return 'Rp' + Math.round(num || 0).toLocaleString('id-ID');
};

export const formatRpPlain = (num: number): string =>
  'Rp' + Math.round(num || 0).toLocaleString('id-ID');
