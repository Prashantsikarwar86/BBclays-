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
    const sharedSecret = sender?.SharedSecret;

    if (sharedSecret !== EXPECTED_SECRET) {
      return res.status(401).send('Unauthorized: Invalid Shared Secret');
    }

    const orderReq = cxml.Request.OrderRequest;
    const orderId = orderReq.OrderRequestHeader?.["@_orderID"];
    
    // We would parse LineItems here and create an order in Supabase.
    // For now, this is a skeleton that acknowledges receipt of the order.
    // A complete implementation would map cXML item IDs back to Supabase product UUIDs.

    console.log("Received Order:", orderId);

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
