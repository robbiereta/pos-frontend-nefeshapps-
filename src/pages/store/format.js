export const formatMoney = (value) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(
    Number(value) || 0
  );

export const formatQty = (n) => new Intl.NumberFormat('es-MX').format(Number(n) || 0);
