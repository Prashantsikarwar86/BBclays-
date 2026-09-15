import { XMLBuilder } from 'fast-xml-parser';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || ''; 
const supabase = createClient(supabaseUrl, supabaseKey);

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { sessionId, cartItems, total } = req.body;

  if (!sessionId || !cartItems || !cartItems.length) {
    return res.status(400).json({ error: 'Missing session ID or cart items' });
  }

  try {
    // 1. Fetch session from Supabase
    const { data: session, error } = await supabase
      .from('punchout_sessions')
      .select('*')
      .eq('id', sessionId)
      .single();

    if (error || !session) {
      return res.status(404).json({ error: 'Session not found or expired' });
    }

    // 1.5 Fetch current stock for cart items
    const productIds = cartItems.map((item: any) => item.id);
    const { data: stockData, error: stockError } = await supabase
      .from('products')
      .select('id, name, stock')
      .in('id', productIds);

    if (stockError) {
      return res.status(500).json({ error: 'Failed to verify inventory' });
    }

    // Check inventory
    for (const item of cartItems) {
      const product = stockData?.find(p => p.id === item.id);
      const stock = product?.stock || 0;
      if (stock <= 0 || item.quantity > stock) {
        return res.status(400).json({ error: `Not enough stock for ${item.name || product?.name || 'product'}. Available: ${stock}` });
      }
    }

    // 2. Construct PunchOutOrderMessage
    const items = cartItems.map((item: any, index: number) => ({
      ItemIn: {
        "@_quantity": item.quantity,
        ItemID: {
          SupplierPartID: item.id,
          SupplierPartAuxiliaryID: item.model || ''
        },
        ItemDetail: {
          UnitPrice: {
            Money: {
              "@_currency": "INR",
              "#text": item.price
            }
          },
          Description: {
            "@_xml:lang": "en",
            "#text": item.name
          },
          UnitOfMeasure: "EA",
          Classification: {
            "@_domain": "UNSPSC",
            "#text": item.category_id || "43211500" // Default to computers if none
          }
        }
      }
    }));

    const responseObj = {
      cXML: {
        "@_payloadID": `${Date.now()}@ditserv.com`,
        "@_timestamp": new Date().toISOString(),
        "@_version": "1.2.039",
        Header: {
          From: {
            Credential: {
              "@_domain": "NetworkID",
              Identity: "DevITServ"
            }
          },
          To: {
            Credential: {
              "@_domain": "NetworkID",
              Identity: "Barclays"
            }
          },
          Sender: {
            Credential: {
              "@_domain": "NetworkID",
              Identity: "DevITServ",
              SharedSecret: "" // Setup handles this
            },
            UserAgent: "DevITServ PunchOut"
          }
        },
        Message: {
          PunchOutOrderMessage: {
            BuyerCookie: session.buyer_cookie,
            PunchOutOrderMessageHeader: {
              "@_operationAllowed": "create",
              Total: {
                Money: {
                  "@_currency": "INR",
                  "#text": total
                }
              }
            },
            Extrinsic: {
              "@_name": "UniqueCartID",
              "#text": sessionId
            },
            // items will be injected below
          }
        }
      }
    };

    // Inject ItemIn array manually to ensure proper cXML structure
    responseObj.cXML.Message.PunchOutOrderMessage.ItemIn = items.map((i: any) => i.ItemIn);

    const builder = new XMLBuilder({
      ignoreAttributes: false,
      format: true,
      suppressEmptyNode: true
    });
    
    const xmlResponse = `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE cXML SYSTEM "http://xml.cxml.org/schemas/cXML/1.2.039/cXML.dtd">\n${builder.build(responseObj)}`;
    
    // Mark session as completed
    await supabase.from('punchout_sessions').update({ status: 'completed' }).eq('id', sessionId);

    // Return the CXML and the URL where the frontend should POST it
    return res.status(200).json({
      cxml: xmlResponse,
      browserFormPostUrl: session.browser_form_post_url
    });

  } catch (error) {
    console.error("Checkout Error:", error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}
