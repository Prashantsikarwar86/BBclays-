import { XMLBuilder } from 'fast-xml-parser';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { orderId, invoiceNumber, invoiceDate, totalAmount, lineItems, isProduction } = req.body;

  const targetInvoiceUrl = isProduction
    ? (process.env.VITE_COUPA_INVOICE_URL || 'https://barclays.coupahost.com/cxml/invoices')
    : (process.env.VITE_COUPA_TEST_INVOICE_URL || 'https://barclays-test.coupahost.com/cxml/invoices');

  const sharedSecret = isProduction
    ? (process.env.CXML_PROD_SHARED_SECRET || 'BarclaysProdSecret2026!')
    : (process.env.CXML_SHARED_SECRET || 'BarclaysTestSecret123');

  const items = (lineItems || []).map((item: any, idx: number) => ({
    InvoiceDetailItem: {
      "@_invoiceLineNumber": idx + 1,
      InvoiceDetailItemReference: {
        "@_lineNumber": idx + 1,
        ItemID: {
          SupplierPartID: item.id || `ITEM-${idx + 1}`
        },
        Description: {
          "@_xml:lang": "en",
          "#text": item.name || "Item"
        }
      },
      UnitPrice: {
        Money: {
          "@_currency": "INR",
          "#text": Number(item.price || 0)
        }
      },
      GrossAmount: {
        Money: {
          "@_currency": "INR",
          "#text": Number(item.price || 0) * Number(item.quantity || 1)
        }
      },
      NetAmount: {
        Money: {
          "@_currency": "INR",
          "#text": Number(item.price || 0) * Number(item.quantity || 1)
        }
      }
    }
  }));

  const invoiceObj = {
    cXML: {
      "@_payloadID": `INV-${Date.now()}@ditserv.com`,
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
            SharedSecret: sharedSecret
          },
          UserAgent: "DevITServ cXML Invoicing Engine"
        }
      },
      Request: {
        InvoiceDetailRequest: {
          InvoiceDetailRequestHeader: {
            "@_invoiceID": invoiceNumber || `INV-${Date.now()}`,
            "@_invoiceDate": invoiceDate || new Date().toISOString(),
            "@_purpose": "standard",
            "@_operation": "new",
            InvoiceDetailHeaderIndicator: {},
            InvoiceDetailLineIndicator: {},
            InvoicePartner: [
              {
                Contact: {
                  "@_role": "billTo",
                  Name: {
                    "@_xml:lang": "en",
                    "#text": "Barclays Bank PLC"
                  }
                }
              },
              {
                Contact: {
                  "@_role": "remitTo",
                  Name: {
                    "@_xml:lang": "en",
                    "#text": "Dev IT Serv Pvt Ltd"
                  }
                }
              }
            ],
            InvoiceDetailPaymentTerm: {
              "@_payInNumberOfDays": "30"
            }
          },
          InvoiceDetailOrder: {
            InvoiceDetailOrderInfo: {
              OrderReference: {
                DocumentReference: {
                  "@_payloadID": orderId || "PO-REF"
                }
              }
            },
            InvoiceDetailItem: items
          },
          InvoiceDetailSummary: {
            SubtotalAmount: {
              Money: {
                "@_currency": "INR",
                "#text": totalAmount || 0
              }
            },
            GrossAmount: {
              Money: {
                "@_currency": "INR",
                "#text": totalAmount || 0
              }
            },
            NetAmount: {
              Money: {
                "@_currency": "INR",
                "#text": totalAmount || 0
              }
            },
            DueAmount: {
              Money: {
                "@_currency": "INR",
                "#text": totalAmount || 0
              }
            }
          }
        }
      }
    }
  };

  const builder = new XMLBuilder({
    ignoreAttributes: false,
    format: true,
    suppressEmptyNode: true
  });

  const xmlInvoice = `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE cXML SYSTEM "http://xml.cxml.org/schemas/cXML/1.2.039/cXML.dtd">\n${builder.build(invoiceObj)}`;

  try {
    const postRes = await fetch(targetInvoiceUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/xml' },
      body: xmlInvoice
    });

    const resText = await postRes.text();
    return res.status(postRes.status).json({
      status: postRes.status,
      response: resText,
      invoiceUrl: targetInvoiceUrl,
      cxmlSent: xmlInvoice
    });
  } catch (err: any) {
    return res.status(200).json({
      simulated: true,
      status: 200,
      invoiceUrl: targetInvoiceUrl,
      message: "Generated cXML invoice successfully",
      cxml: xmlInvoice
    });
  }
}
