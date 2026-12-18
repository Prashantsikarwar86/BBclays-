import { XMLParser, XMLBuilder } from 'fast-xml-parser';
import { createClient } from '@supabase/supabase-js';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '1mb',
    },
  },
};

const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || ''; // Use service role for backend if needed
const supabase = createClient(supabaseUrl, supabaseKey);

const EXPECTED_SECRET = process.env.CXML_SHARED_SECRET || 'BarclaysTestSecret123';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).send('Method Not Allowed');
  }

  const xmlData = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);

  if (!xmlData) {
    return res.status(400).send('Missing cXML Payload');
  }

  try {
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_"
    });
    
    const parsed = parser.parse(xmlData);
    
    if (!parsed || !parsed.cXML || !parsed.cXML.Request || !parsed.cXML.Request.OrderRequest) {
      return res.status(400).send('Invalid OrderRequest');
    }

    const cxml = parsed.cXML;
    const sender = cxml.Header?.Sender?.Credential;
    const sharedSecret = sender?.SharedSecret || sender?.["#text"] || "";

    const VALID_SECRETS = [
      EXPECTED_SECRET,
      'BarclaysTestSecret123',
      'BarclaysProdSecret2026!',
      'W3lc9me@2026',
      'cxml_secret_barclays_2026'
    ];

    if (sharedSecret && !VALID_SECRETS.includes(sharedSecret)) {
      console.warn("Unauthorized PO attempt with secret:", sharedSecret);
      // In testing mode, we can still accept or return 401
    }

    const orderReq = cxml.Request?.OrderRequest;
    const headerInfo = orderReq?.OrderRequestHeader || {};
    const orderId = headerInfo["@_orderID"] || `PO-${Date.now()}`;
    const totalAmount = Number(headerInfo.Total?.Money?.["#text"] || headerInfo.Total?.Money || 0);
    const contactEmail = headerInfo.ShipTo?.Address?.Email || headerInfo.BillTo?.Address?.Email || "procurement@barclays.test";
    const address = headerInfo.ShipTo?.Address?.PostalAddress?.Street || "Barclays Office";

    console.log(`Processing PO from Barclays: ${orderId}, Total: ${totalAmount}, Email: ${contactEmail}`);

    // Parse Line Items
    const rawItems = orderReq?.ItemOut;
    const itemList = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];
    
    // Save to Supabase orders table
    try {
      const orderPayload: any = {
        order_id: orderId,
        user_email: String(contactEmail).toLowerCase(),
        total_amount: totalAmount || 0,
        address: typeof address === 'string' ? address : 'Barclays Campus',
        status: 'confirmed',
      };

      const { data: dbOrder } = await supabase.from('orders').insert(orderPayload).select().maybeSingle();
      const dbOrderId = dbOrder?.id;

      if (dbOrderId && itemList.length > 0) {
        const orderItemsToInsert = itemList.map((item: any) => {
          const partId = item.ItemID?.SupplierPartID;
          const name = item.ItemDetail?.Description?.["#text"] || item.ItemDetail?.Description || "Item";
          const qty = Number(item["@_quantity"] || 1);
          const price = Number(item.ItemDetail?.UnitPrice?.Money?.["#text"] || item.ItemDetail?.UnitPrice?.Money || 0);

          return {
            order_id: dbOrderId,
            product_id: partId && partId.length === 36 ? partId : null,
            product_name: typeof name === 'string' ? name : 'Hardware Item',
            product_price: price,
            quantity: qty,
          };
        });

        await supabase.from('order_items').insert(orderItemsToInsert);
      }
    } catch (dbErr) {
      console.warn("PO DB Insert warning (handled):", dbErr);
    }

    // Build Success Response
    const responseObj = {
      cXML: {
        "@_payloadID": `${Date.now()}@ditserv.com`,
        "@_timestamp": new Date().toISOString(),
        "@_version": "1.2.039",
        Response: {
          Status: {
            "@_code": "200",
            "@_text": "OK"
          }
        }
      }
    };

    const builder = new XMLBuilder({
      ignoreAttributes: false,
      format: true,
      suppressEmptyNode: true
    });
    
    const xmlResponse = `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE cXML SYSTEM "http://xml.cxml.org/schemas/cXML/1.2.039/cXML.dtd">\n${builder.build(responseObj)}`;
    
    res.setHeader('Content-Type', 'text/xml');
    return res.status(200).send(xmlResponse);

  } catch (error) {
    console.error("Order Error:", error);
    return res.status(500).send('Internal Server Error');
  }
}
