type PunchOutItem = {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  imageUrl: string | null;
};

type PunchOutPayload = {
  currency: string;
  items: PunchOutItem[];
};

export const buildPunchOutOrderMessage = (payload: PunchOutPayload): string => {
  const ts = new Date().toISOString();
  const total = payload.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const itemsXml = payload.items
    .map(
      (i) => `
      <ItemIn quantity="${i.quantity}">
        <ItemID>
          <SupplierPartID>${escapeXml(i.id)}</SupplierPartID>
        </ItemID>
        <ItemDetail>
          <UnitPrice><Money currency="${payload.currency}">${i.unitPrice.toFixed(2)}</Money></UnitPrice>
          <Description xml:lang="en">${escapeXml(i.name)}</Description>
        </ItemDetail>
        ${i.imageUrl ? `<Extrinsic name="image_url">${escapeXml(i.imageUrl)}</Extrinsic>` : ""}
      </ItemIn>`
    )
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<cXML payloadID="${crypto.randomUUID()}" timestamp="${ts}">
  <Message>
    <PunchOutOrderMessage>
      <PunchOutOrderMessageHeader operationAllowed="create">
        <Total><Money currency="${payload.currency}">${total.toFixed(2)}</Money></Total>
      </PunchOutOrderMessageHeader>
      ${itemsXml}
    </PunchOutOrderMessage>
  </Message>
</cXML>`;
};

const escapeXml = (str: string) =>
  str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

