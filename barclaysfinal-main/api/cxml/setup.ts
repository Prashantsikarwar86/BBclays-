import { XMLParser, XMLBuilder } from 'fast-xml-parser';
import { v4 as uuidv4 } from 'uuid';
import { createClient } from '@supabase/supabase-js';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '1mb',
    },
  },
};

const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

const EXPECTED_SECRET = process.env.CXML_SHARED_SECRET || 'BarclaysTestSecret123';
const APP_URL = process.env.VITE_APP_URL || 'https://barclaysfinal-main.vercel.app';
const PUNCHOUT_TOKEN_SIGNING_KEY = process.env.PUNCHOUT_TOKEN_KEY || 'devitserv-punchout-signing-key-v1';

interface PunchOutUserIdentity {
  email: string;
  full_name: string;
  employee_id?: string;
  role?: string;
  is_admin: boolean;
  source: string;
}

const ADMIN_EMAILS = new Set([
  'prashant.sikarwar@ditserv.com',
  'admin@ditserv.com',
]);

function safeBtoa(s: string): string {
  try {
    const bytes = new TextEncoder().encode(s);
    let bin = '';
    for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  } catch {
    return btoa(unescape(encodeURIComponent(s)));
  }
}

function simpleHash(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}

function generatePunchOutToken(identity: PunchOutUserIdentity, sessionId: string): string {
  const payload = {
    ...identity,
    sid: sessionId,
    ts: Date.now(),
  };
  const payloadB64 = safeBtoa(JSON.stringify(payload));
  const signature = simpleHash(`${payloadB64}|${PUNCHOUT_TOKEN_SIGNING_KEY}|${sessionId}`);
  return `${payloadB64}.${signature}`;
}

function getStringVal(v: any): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'object' && v['#text'] !== undefined) return String(v['#text']);
  if (typeof v === 'object' && typeof (v as any)._ !== undefined) return String((v as any)._);
  return String(v);
}

function toTitleCase(email: string): string {
  const name = email.split('@')[0] || 'Barclays User';
  return name
    .replace(/[._-]/g, ' ')
    .replace(/\b\w/g, (l) => l.toUpperCase());
}

function extractUserIdentity(cxml: any, setupReq: any): PunchOutUserIdentity {
  let email = '';
  let fullName = '';
  let employeeId = '';
  let role = '';
  const sourcesTried: string[] = [];

  const header = cxml.Header || {};
  const fromCred = header.From?.Credential;
  const toCred = header.To?.Credential;

  // 1) Extrinsic fields inside PunchOutSetupRequest (Coupa standard)
  try {
    const extrinsicsRaw = setupReq.Extrinsic;
    const extrinsicList = Array.isArray(extrinsicsRaw)
      ? extrinsicsRaw
      : extrinsicsRaw
        ? [extrinsicsRaw]
        : [];
    for (const ex of extrinsicList) {
      const name = getStringVal(ex?.['@_name'] || ex?.name || '').toLowerCase();
      const val = getStringVal(ex);
      if (!val) continue;
      if (name === 'email' || name === 'useremail' || name === 'user_email' || name === 'user') {
        if (!email) { email = val; sourcesTried.push(`Extrinsic[${name}]`); }
      } else if (name === 'fullname' || name === 'full_name' || name === 'username' || name === 'user_name' || name === 'name') {
        if (!fullName) { fullName = val; sourcesTried.push(`Extrinsic[${name}]`); }
      } else if (name === 'employeeid' || name === 'employee_id' || name === 'empid' || name === 'emp_id') {
        if (!employeeId) { employeeId = val; sourcesTried.push(`Extrinsic[${name}]`); }
      } else if (name === 'role') {
        if (!role) { role = val; sourcesTried.push(`Extrinsic[${name}]`); }
      }
    }
  } catch {}

  // 2) Contact elements inside PunchOutSetupRequest
  try {
    const contactsRaw = setupReq.Contact || header.Contact;
    const contactList = Array.isArray(contactsRaw) ? contactsRaw : contactsRaw ? [contactsRaw] : [];
    for (const c of contactList) {
      const cEmail = getStringVal(c?.Email);
      const cName = getStringVal(c?.Name?.['#text'] || c?.Name);
      if (cEmail && !email) { email = cEmail; sourcesTried.push(`Contact/Email`); }
      if (cName && !fullName) { fullName = cName; sourcesTried.push(`Contact/Name`); }
    }
  } catch {}

  // 3) Identity fields on the setup request directly (some ERP variants)
  if (!email) {
    const candEmails = [
      setupReq.UserEmail, setupReq.Email, setupReq.user_email, setupReq.BuyerUserEmail,
      setupReq.RequesterEmail,
    ].map((x) => getStringVal(x)).filter(Boolean);
    if (candEmails.length && candEmails[0]) {
      email = candEmails[0];
      sourcesTried.push('SetupReq.Field');
    }
  }
  if (!fullName) {
    const candNames = [setupReq.UserName, setupReq.FullName, setupReq.RequesterName].map((x) => getStringVal(x)).filter(Boolean);
    if (candNames[0]) { fullName = candNames[0]; sourcesTried.push('SetupReq.Field'); }
  }

  // 4) Sender Identity + From as fallback (e.g., Coupa NetworkID)
  if (!email) {
    const senderId = getStringVal(header.Sender?.Credential?.Identity);
    const fromId = getStringVal(fromCred?.Identity);
    if (senderId && senderId.includes('@')) {
      email = senderId;
      sourcesTried.push('Header/Sender');
    } else if (fromId && fromId.includes('@')) {
      email = fromId;
      sourcesTried.push('Header/From');
    }
  }

  // If we still don't have a real user email, derive a deterministic one from buyer_cookie
  // (for sandbox environments) and tag it as a pseudo-user.
  const buyerCookie = getStringVal(setupReq.BuyerCookie);
  if (!email) {
    if (buyerCookie && buyerCookie.includes('@')) {
      email = buyerCookie;
      sourcesTried.push('BuyerCookie');
    } else {
      const hashStr = String(buyerCookie || 'sandbox');
      email = `barclays.punchout.${simpleHash(hashStr).slice(0, 6)}@barclays.test`;
      sourcesTried.push('Derived<Cookie>');
    }
  }

  email = email.trim().toLowerCase();
  if (!fullName) fullName = toTitleCase(email);
  if (!employeeId) employeeId = `EMP-BCL-${simpleHash(email + buyerCookie).slice(0, 8).toUpperCase()}`;
  if (!role) {
    role = ADMIN_EMAILS.has(email) ? 'admin' : 'requester';
    sourcesTried.push('Default<Role>');
  }

  const isAdmin = ADMIN_EMAILS.has(email) || role.toLowerCase() === 'admin';
  return {
    email,
    full_name: fullName,
    employee_id: employeeId,
    role: role.toLowerCase(),
    is_admin: isAdmin,
    source: sourcesTried.join(',') || 'Unknown',
  };
}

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
      attributeNamePrefix: '@_',
      parseTagValue: true,
    });

    const parsed = parser.parse(xmlData);

    if (!parsed || !parsed.cXML || !parsed.cXML.Request || !parsed.cXML.Request.PunchOutSetupRequest) {
      return res.status(400).send('Invalid PunchOutSetupRequest');
    }

    const cxml = parsed.cXML;
    const payloadId = cxml['@_payloadID'] || uuidv4();
    const sender = cxml.Header?.Sender?.Credential;
    const sharedSecret = getStringVal(sender?.SharedSecret);

    if (sharedSecret !== EXPECTED_SECRET) {
      return res.status(401).send('Unauthorized: Invalid Shared Secret');
    }

    const setupReq = cxml.Request.PunchOutSetupRequest;
    const buyerCookie = getStringVal(setupReq.BuyerCookie);
    const browserFormPostUrl = getStringVal(setupReq.BrowserFormPost?.URL) || getStringVal(setupReq.BrowserFormPost);

    if (!buyerCookie || !browserFormPostUrl) {
      return res.status(400).send('Missing BuyerCookie or BrowserFormPost URL');
    }

    // ==== Extract SSO user identity from cXML request ====
    const identity = extractUserIdentity(cxml, setupReq);

    const sessionId = uuidv4();

    // Store session + identity in Supabase
    const { error } = await supabase
      .from('punchout_sessions')
      .insert({
        id: sessionId,
        buyer_cookie: buyerCookie,
        browser_form_post_url: browserFormPostUrl,
        status: 'active',
      });

    if (error) {
      console.error('[PunchOut Setup] Supabase save session error (non-fatal):', error);
    }

    // Store identity columns (gracefully: some DBs may not have identity cols migrated yet)
    try {
      await supabase
        .from('punchout_sessions')
        .update({
          user_email: identity.email,
          user_full_name: identity.full_name,
          user_employee_id: identity.employee_id || null,
          user_role: identity.role || null,
          identity_source: identity.source,
        })
        .eq('id', sessionId);
    } catch (e) {
      // If columns don't exist, proceed without them (token in URL is source of truth)
      console.warn('[PunchOut Setup] Could not update identity cols:', e);
    }

    // Build signed PunchOut SSO token
    const punchOutToken = generatePunchOutToken(identity, sessionId);

    const entryUrl = `${APP_URL}?punchout_session_id=${encodeURIComponent(sessionId)}&punchout_token=${encodeURIComponent(punchOutToken)}`;

    const responseObj = {
      cXML: {
        '@_payloadID': `${Date.now()}@ditserv.com`,
        '@_timestamp': new Date().toISOString(),
        '@_version': '1.2.039',
        Response: {
          Status: {
            '@_code': '200',
            '@_text': 'OK',
          },
          PunchOutSetupResponse: {
            StartPage: {
              URL: entryUrl,
            },
          },
        },
      },
    };

    const builder = new XMLBuilder({
      ignoreAttributes: false,
      format: true,
      suppressEmptyNode: true,
    });

    const xmlResponse = `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE cXML SYSTEM "http://xml.cxml.org/schemas/cXML/1.2.039/cXML.dtd">\n${builder.build(responseObj)}`;

    res.setHeader('Content-Type', 'text/xml');
    console.log(`[PunchOut Setup OK] user=${identity.email} (${identity.full_name}) role=${identity.role} src=${identity.source}`);
    return res.status(200).send(xmlResponse);

  } catch (error) {
    console.error('[PunchOut Setup Error]:', error);
    return res.status(500).send('Internal Server Error');
  }
}
