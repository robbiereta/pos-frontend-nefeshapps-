// HTML del recibo que imprime el POS.
//
// Renderiza la plantilla del tenant (GET /api/ticket-template) con los datos de
// la venta ya persistida. La API siembra esa plantilla con valores demo la
// primera vez que se consulta, así que las secciones de texto que sigan en
// defaults se sustituyen por la config del emisor: nadie imprime "Negocio Demo"
// ni un RFC inventado por no haber abierto el Diseñador de Ticket.

const DEMO_HEADER_LINES = ['Negocio Demo', 'Av. Principal 123, Centro', 'Tel: 555-0100', 'RFC: DEMO000000000'];
const DEMO_FOOTER_LINES = ['¡Gracias por su compra!', 'Devoluciones dentro de los 30 días con ticket.'];

const PAPER_WIDTH = { '58mm': '58mm', '80mm': '80mm', letter: '8.5in' };

const FORMA_PAGO = {
  '01': 'Efectivo',
  '02': 'Cheque nominativo',
  '03': 'Transferencia electrónica',
  '04': 'Tarjeta de crédito',
  '28': 'Tarjeta de débito',
  '99': 'Por definir',
};

const METODO_PAGO = { PUE: 'Pago único', PPD: 'Pago diferido' };

const RFC_GENERICO = 'XAXX010101000';

const money = (n) => `$${(Number(n) || 0).toFixed(2)}`;

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

const linesKey = (lines) => (Array.isArray(lines) ? lines : []).map((l) => String(l ?? '').trim()).filter(Boolean).join('|');

const isDemo = (lines, demo) => {
  const key = linesKey(lines);
  return key === '' || key === linesKey(demo);
};

const emisorHeader = (emisor) => {
  if (!emisor) return [];
  const address = [emisor.calle, emisor.numeroExterior].filter(Boolean).join(' ');
  const city = [emisor.ciudad, emisor.estado].filter(Boolean).join(', ');
  return [
    emisor.nombreComercial,
    emisor.nombre !== emisor.nombreComercial ? emisor.nombre : '',
    emisor.rfc ? `RFC: ${emisor.rfc}` : '',
    emisor.regimenFiscal ? `Régimen: ${emisor.regimenFiscal}` : '',
    address,
    emisor.colonia,
    city,
    emisor.codigoPostal ? `CP: ${emisor.codigoPostal}` : '',
    emisor.telefonoFacturacion ? `Tel: ${emisor.telefonoFacturacion}` : '',
    emisor.emailFacturacion,
  ];
};

const emisorFooter = (emisor) => [emisor?.receiptMessage || '¡Gracias por su compra!'];

function itemBlock(item, cols) {
  const name = esc(item.descripcion || item.nombre || 'Producto');
  const qty = esc(item.cantidad);
  const unit = money(item.precioUnitario ?? item.valorUnitario);
  const amount = cols.showLineTotal !== false ? `<span>${money(item.importe)}</span>` : '';

  if (cols.layout === 'compact') {
    const detail = [
      cols.showQty !== false ? qty : '',
      cols.showUnitPrice !== false ? unit : '',
    ].filter(Boolean).join(' × ');
    return `<div class="item"><div>${name}</div>`
      + `<div class="row sub"><span>${detail}</span>${amount}</div></div>`;
  }

  return `<div class="item"><div>${name}</div><div class="row sub">`
    + (cols.showQty !== false ? `<span class="qty">${qty}</span>` : '')
    + `<span class="unit">${cols.showUnitPrice !== false ? unit : ''}</span>`
    + `${amount}</div></div>`;
}

/**
 * Convierte una venta (documento persistido o payload del POS) al formato que
 * consume buildReceiptHtml. El efectivo viaja en `metadata` porque el schema de
 * SalesData no tiene campos propios para recibido/cambio.
 */
export function saleToReceipt(sale = {}) {
  const cash = sale.metadata || {};
  return {
    folio: sale.folio,
    fecha: new Date(sale.createdAt || sale.saleDate || Date.now()),
    cliente: sale.customer,
    items: (sale.items || []).map((item) => ({
      cantidad: item.cantidad,
      descripcion: item.descripcion,
      precioUnitario: item.valorUnitario,
      importe: item.importe,
    })),
    subtotal: sale.subtotal,
    iva: sale.totalImpuestosTrasladados,
    total: sale.total,
    metodoPago: sale.metodoPago,
    formaPago: sale.formaPago,
    recibido: cash.recibido,
    cambio: cash.cambio,
    uuid: sale.invoiceUuid || sale.invoiceId?.uuid,
  };
}

/** Impresión directa en la térmica, sin abrir pestaña. */
export function printReceiptHtml(receiptHtml) {
  const iframe = document.createElement('iframe');
  iframe.style.display = 'none';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument;
  doc.open();
  doc.write(receiptHtml);
  doc.close();

  // Si el logo o el QR todavía no cargaron, print() los saca en blanco.
  const pending = [...doc.images].map(
    (img) => (img.complete ? null : new Promise((done) => { img.onload = done; img.onerror = done; })),
  );

  Promise.all(pending.filter(Boolean)).then(() => {
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    setTimeout(() => iframe.remove(), 1000);
  });
}

/**
 * @param {object} params
 * @param {object|null} params.template Plantilla del tenant tal como la devuelve la API.
 * @param {object|null} params.emisor   Config del emisor (Settings) — respaldo de header/footer/papel.
 * @param {object} params.sale          Venta persistida: folio, fecha, cliente, items, totales, pago.
 */
export function buildReceiptHtml({ template, emisor, sale }) {
  const tpl = template || {};
  const cols = tpl.itemsColumns || {};
  const totalsCfg = tpl.totals || {};
  const paymentCfg = tpl.payment || {};
  const footerCfg = tpl.footer || {};
  const styles = tpl.styles || {};

  const headerIsDemo = isDemo(tpl.header?.lines, DEMO_HEADER_LINES);
  const footerIsDemo = isDemo(footerCfg.lines, DEMO_FOOTER_LINES);
  const pristine = headerIsDemo && footerIsDemo;

  const paper = pristine ? (emisor?.receiptWidth || '80mm') : (tpl.paperSize || '80mm');
  const width = PAPER_WIDTH[paper] || '80mm';
  const fontFamily = styles.fontFamily === 'sans'
    ? 'Inter, system-ui, sans-serif'
    : "'Courier New', ui-monospace, monospace";
  const fontSize = Math.min(20, Math.max(8, Number(styles.fontSize) || 12));
  const align = ['left', 'center', 'right'].includes(styles.alignment) ? styles.alignment : 'left';
  const headerWeight = styles.boldHeader === false ? 400 : 600;

  const logo = !headerIsDemo && tpl.header?.logo
    ? `<div class="logo"><img src="${esc(tpl.header.logo)}" alt="" /></div>`
    : '';

  const headerSource = (headerIsDemo ? emisorHeader(emisor) : tpl.header.lines).filter(Boolean);
  const headerLines = (headerSource.length ? headerSource : ['PUNTO DE VENTA'])
    .map((line) => `<div class="hline">${esc(line)}</div>`)
    .join('');

  const fecha = sale.fecha instanceof Date ? sale.fecha : new Date(sale.fecha || Date.now());
  const cliente = sale.cliente || {};
  const taxLabel = totalsCfg.taxLabel || 'IVA';

  const meta = [
    `<div class="folio">Ticket: ${esc(sale.folio || '')}</div>`,
    footerCfg.showDateTime !== false
      ? `<div class="muted">${esc(fecha.toLocaleString('es-MX'))}</div>`
      : '',
    cliente.nombre ? `<div class="muted">Cliente: ${esc(cliente.nombre)}</div>` : '',
    cliente.rfc && cliente.rfc !== RFC_GENERICO ? `<div class="muted">RFC: ${esc(cliente.rfc)}</div>` : '',
    cliente.email ? `<div class="muted">${esc(cliente.email)}</div>` : '',
  ].filter(Boolean).join('');

  const items = (sale.items || []).map((item) => itemBlock(item, cols)).join('');

  const totals = [
    totalsCfg.showSubtotal !== false
      ? `<div class="row"><span>Subtotal</span><span>${money(sale.subtotal)}</span></div>`
      : '',
    totalsCfg.showTax !== false
      ? `<div class="row"><span>${esc(taxLabel)}</span><span>${money(sale.iva)}</span></div>`
      : '',
    totalsCfg.showTotal !== false
      ? `<div class="row total"><span>TOTAL</span><span>${money(sale.total)}</span></div>`
      : '',
  ].filter(Boolean).join('');

  const payment = paymentCfg.showMethod !== false
    ? `<div class="sec">${[
      `<div>Pago: ${esc(FORMA_PAGO[sale.formaPago] || sale.formaPago || METODO_PAGO[sale.metodoPago] || '')}</div>`,
      sale.metodoPago ? `<div class="muted">Condición: ${esc(METODO_PAGO[sale.metodoPago] || sale.metodoPago)}</div>` : '',
      paymentCfg.showAmountReceived && Number(sale.recibido) > 0
        ? `<div>Recibido: ${money(sale.recibido)}</div>` : '',
      paymentCfg.showChange && Number(sale.recibido) > 0
        ? `<div>Cambio: ${money(sale.cambio)}</div>` : '',
    ].filter(Boolean).join('')}</div>`
    : '';

  const footerLines = (footerIsDemo ? emisorFooter(emisor) : footerCfg.lines)
    .filter(Boolean)
    .map((line) => `<div>${esc(line)}</div>`)
    .join('');

  // Sin venta timbrada no hay UUID ni QR que imprimir; el Diseñador los muestra
  // de ejemplo, pero en el ticket real no se inventan.
  const cfdi = [
    footerCfg.showCSD && sale.uuid ? `<div class="muted">UUID: ${esc(sale.uuid)}</div>` : '',
    footerCfg.showQR && sale.qrUrl ? `<div class="qr"><img src="${esc(sale.qrUrl)}" alt="QR CFDI" /></div>` : '',
  ].filter(Boolean).join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<title>Recibo ${esc(sale.folio || '')}</title>
<style>
  @page { size: ${width} auto; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${width}; }
  body {
    font-family: ${fontFamily};
    font-size: ${fontSize}px;
    line-height: 1.35;
    color: #000;
    text-align: ${align};
  }
  .receipt { width: ${width}; padding: 2mm; }
  .logo { text-align: center; margin-bottom: 1.5mm; }
  .logo img { max-width: 60%; max-height: 18mm; object-fit: contain; }
  .hline { font-weight: ${headerWeight}; }
  .sec { border-top: 1px dashed #000; margin-top: 1.5mm; padding-top: 1.5mm; }
  .folio { font-weight: 700; }
  .muted { font-size: 0.9em; }
  .item { margin-bottom: 1mm; }
  .row { display: flex; justify-content: space-between; gap: 2mm; }
  .row.sub { font-size: 0.9em; }
  .row .qty { min-width: 6ch; }
  .row .unit { flex: 1; text-align: right; }
  .total { font-weight: 700; font-size: 1.05em; margin-top: 1mm; }
  .qr { text-align: center; margin-top: 1.5mm; }
  .qr img { width: 22mm; height: 22mm; }
</style>
</head>
<body>
<div class="receipt">
  ${logo}
  <div class="header">${headerLines}</div>
  <div class="sec">${meta}</div>
  <div class="sec">${items}</div>
  <div class="sec">${totals}</div>
  ${payment}
  <div class="sec">${footerLines}${cfdi}</div>
</div>
</body>
</html>`;
}

export default buildReceiptHtml;
