const currency = value => new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
}).format(Number(value) || 0);

const formatDate = value => value
  ? new Intl.DateTimeFormat("pt-BR").format(new Date(value))
  : "—";

const lineTotal = sale => Number(sale.item.unitPrice) * Number(sale.item.quantity);

const escapeXml = value => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&apos;");

const columnName = index => {
  let name = "";
  for (let value = index + 1; value > 0; value = Math.floor((value - 1) / 26)) {
    name = String.fromCharCode(65 + ((value - 1) % 26)) + name;
  }
  return name;
};

function worksheetXml(rows, filterColumns = 0) {
  const sheetRows = rows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((cell, columnIndex) => {
    const address = `${columnName(columnIndex)}${rowIndex + 1}`;
    if (cell.type === "Number" && Number.isFinite(Number(cell.value))) {
      const style = cell.style === "Currency" ? ' s="2"' : "";
      return `<c r="${address}"${style}><v>${Number(cell.value)}</v></c>`;
    }
    const style = cell.style === "Header" || rowIndex === 0 ? ' s="1"' : "";
    return `<c r="${address}" t="inlineStr"${style}><is><t xml:space="preserve">${escapeXml(cell.value)}</t></is></c>`;
  }).join("")}</row>`).join("");
  const endColumn = columnName(Math.max(filterColumns - 1, 0));
  const filter = filterColumns ? `<autoFilter ref="A1:${endColumn}${Math.max(rows.length, 1)}"/>` : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData>${filter}</worksheet>`;
}

function makeExcelFiles(sales, periodLabel, metrics, adminView) {
  const summaryRows = [
    [{ value: "Relatório de vendas DTS", type: "String", style: "Header" }],
    [{ value: "Período" }, { value: periodLabel }],
    [{ value: "Faturamento confirmado" }, { value: metrics.revenue, type: "Number", style: "Currency" }],
    [{ value: "Pedidos confirmados" }, { value: metrics.orders, type: "Number" }],
    [{ value: "Itens vendidos" }, { value: metrics.units, type: "Number" }],
    [{ value: "Pedidos aguardando pagamento" }, { value: metrics.pendingOrders, type: "Number" }],
  ];

  const detailRows = [
    [...(adminView ? ["Vendedor"] : []), "Pedido", "Data", "Produto", "Quantidade", "Valor unitário", "Total", "Status", "Cidade", "UF"]
      .map(value => ({ value, type: "String", style: "Header" })),
    ...sales.map(sale => ([
      ...(adminView ? [{ value: sale.sellerName || "Vendedor" }] : []),
      { value: sale.orderId, type: "Number" },
      { value: sale.creationDate ? formatDate(sale.creationDate) : "—" },
      { value: sale.item.title },
      { value: sale.item.quantity, type: "Number" },
      { value: Number(sale.item.unitPrice), type: "Number", style: "Currency" },
      { value: lineTotal(sale), type: "Number", style: "Currency" },
      { value: sale.statusLabel },
      { value: sale.shippingCity || "—" },
      { value: sale.shippingState || "—" },
    ])),
  ];

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Resumo" sheetId="1" r:id="rId1"/><sheet name="Vendas" sheetId="2" r:id="rId2"/></sheets></workbook>`;
  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;R$&quot; #,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1D4ED8"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  return [
    ["[Content_Types].xml", contentTypes],
    ["_rels/.rels", rootRels],
    ["xl/workbook.xml", workbook],
    ["xl/_rels/workbook.xml.rels", workbookRels],
    ["xl/worksheets/sheet1.xml", worksheetXml(summaryRows)],
    ["xl/worksheets/sheet2.xml", worksheetXml(detailRows, adminView ? 10 : 9)],
    ["xl/styles.xml", styles],
  ];
}

function makeZip(files) {
  const encoder = new TextEncoder();
  const crcTable = Array.from({ length: 256 }, (_, value) => {
    let crc = value;
    for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    return crc >>> 0;
  });
  const crc32 = bytes => {
    let crc = 0xffffffff;
    for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  };
  const parts = [];
  const centralParts = [];
  let offset = 0;
  const put16 = (view, index, value) => view.setUint16(index, value, true);
  const put32 = (view, index, value) => view.setUint32(index, value >>> 0, true);

  for (const [name, content] of files) {
    const nameBytes = encoder.encode(name);
    const data = encoder.encode(content);
    const checksum = crc32(data);
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const local = new DataView(localHeader.buffer);
    put32(local, 0, 0x04034b50); put16(local, 4, 20); put16(local, 6, 0x0800);
    put16(local, 8, 0); put16(local, 10, 0); put16(local, 12, 0);
    put32(local, 14, checksum); put32(local, 18, data.length); put32(local, 22, data.length);
    put16(local, 26, nameBytes.length); put16(local, 28, 0); localHeader.set(nameBytes, 30);
    parts.push(localHeader, data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const central = new DataView(centralHeader.buffer);
    put32(central, 0, 0x02014b50); put16(central, 4, 20); put16(central, 6, 20);
    put16(central, 8, 0x0800); put16(central, 10, 0); put16(central, 12, 0); put16(central, 14, 0);
    put32(central, 16, checksum); put32(central, 20, data.length); put32(central, 24, data.length);
    put16(central, 28, nameBytes.length); put16(central, 30, 0); put16(central, 32, 0);
    put16(central, 34, 0); put16(central, 36, 0); put32(central, 38, 0); put32(central, 42, offset);
    centralHeader.set(nameBytes, 46); centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  put32(endView, 0, 0x06054b50); put16(endView, 4, 0); put16(endView, 6, 0);
  put16(endView, 8, files.length); put16(endView, 10, files.length);
  put32(endView, 12, centralSize); put32(endView, 16, offset); put16(endView, 20, 0);
  return new Blob([...parts, ...centralParts, end], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

function winAnsiHex(value) {
  const special = new Map([["€", 0x80], ["‚", 0x82], ["ƒ", 0x83], ["„", 0x84], ["…", 0x85], ["†", 0x86], ["‡", 0x87], ["ˆ", 0x88], ["‰", 0x89], ["Š", 0x8a], ["‹", 0x8b], ["Œ", 0x8c], ["Ž", 0x8e], ["‘", 0x91], ["’", 0x92], ["“", 0x93], ["”", 0x94], ["•", 0x95], ["–", 0x96], ["—", 0x97], ["˜", 0x98], ["™", 0x99], ["š", 0x9a], ["›", 0x9b], ["œ", 0x9c], ["ž", 0x9e], ["Ÿ", 0x9f]]);
  return [...String(value)].map(character => {
    const code = character.codePointAt(0);
    if (special.has(character)) return special.get(character).toString(16).padStart(2, "0");
    if (code <= 0xff) return code.toString(16).padStart(2, "0");
    const ascii = character.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return ascii.length === 1 && ascii.charCodeAt(0) < 0x80
      ? ascii.charCodeAt(0).toString(16).padStart(2, "0")
      : "3f";
  }).join("").toUpperCase();
}

function makePdf(lines) {
  const pageLines = 48;
  const chunks = [];
  for (let index = 0; index < lines.length; index += pageLines) chunks.push(lines.slice(index, index + pageLines));
  if (!chunks.length) chunks.push(["Sem vendas no período selecionado."]);

  const objects = [];
  const addObject = value => { objects.push(value); return objects.length; };
  const catalogId = addObject("");
  const pagesId = addObject("");
  const fontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const pageIds = [];

  for (const chunk of chunks) {
    const pageId = objects.length + 1;
    const contentId = pageId + 1;
    pageIds.push(pageId);
    const commands = chunk.map((line, index) => {
      const fontSize = index === 0 ? 16 : index < 5 ? 10 : 8;
      const y = 795 - index * 15;
      return `BT /F1 ${fontSize} Tf 42 ${y} Td <${winAnsiHex(line)}> Tj ET`;
    }).join("\n");
    addObject(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`);
    addObject(`<< /Length ${commands.length} >>\nstream\n${commands}\nendstream`);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach(offset => { pdf += `${String(offset).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function fileDate(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function downloadSalesExcel(sales, periodLabel, metrics, adminView = false) {
  const files = makeExcelFiles(sales, periodLabel, metrics, adminView);
  download(makeZip(files), `relatorio-vendas-${fileDate()}.xlsx`);
}

export function downloadSalesPdf(sales, periodLabel, metrics, adminView = false) {
  const statusLabel = sale => sale.statusLabel;
  const lines = [
    "Relatorio de vendas DTS",
    `Periodo: ${periodLabel}`,
    `Faturamento confirmado: ${currency(metrics.revenue)}`,
    `Pedidos confirmados: ${metrics.orders} | Itens vendidos: ${metrics.units}`,
    `Pedidos aguardando pagamento: ${metrics.pendingOrders}`,
    "",
    `${adminView ? "VENDEDOR             " : ""}PEDIDO  DATA        PRODUTO                         QTD  UNITARIO     TOTAL       STATUS`,
    "-".repeat(adminView ? 116 : 96),
    ...sales.map(sale => {
      const title = String(sale.item.title).replace(/\s+/g, " ").slice(0, 30).padEnd(30);
      const orderId = String(sale.orderId).padEnd(7);
      const date = formatDate(sale.creationDate).padEnd(11);
      const quantity = String(sale.item.quantity).padStart(3);
      const unit = currency(sale.item.unitPrice).padStart(12);
      const total = currency(lineTotal(sale)).padStart(12);
      const seller = adminView ? `${String(sale.sellerName || "Vendedor").replace(/\s+/g, " ").slice(0, 20).padEnd(20)} ` : "";
      return `${seller}${orderId} ${date} ${title} ${quantity} ${unit} ${total} ${statusLabel(sale)}`;
    }),
  ];
  download(makePdf(lines), `relatorio-vendas-${fileDate()}.pdf`);
}
