import fs from "node:fs";
import path from "node:path";
import forge from "node-forge";
import { PDFDocument } from "pdf-lib";
import { pdflibAddPlaceholder } from "@signpdf/placeholder-pdf-lib";
import { P12Signer } from "@signpdf/signer-p12";
import signpdf from "@signpdf/signpdf";

/**
 * Digital signing = genuine tamper-evidence. Any byte changed after signing
 * invalidates the signature in every compliant viewer. (This is stronger proof
 * than the owner-password lock, which only *discourages* edits.)
 *
 * By default we generate and cache a SELF-SIGNED certificate — viewers will
 * show "signer not trusted" but tamper-evidence still holds. For production,
 * provide a real cert via PDF_SIGNING_P12_BASE64 (base64 of a .p12).
 */

const PASSPHRASE = process.env.PDF_SIGNING_P12_PASSPHRASE || "voice-to-invoice";
const CERT_PATH = path.join(process.cwd(), "certs", "signing.p12");

function generateSelfSignedP12(commonName: string): Buffer {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = "01";
  cert.validity.notBefore = new Date();
  cert.validity.notAfter = new Date();
  cert.validity.notAfter.setFullYear(cert.validity.notBefore.getFullYear() + 5);

  const attrs = [
    { name: "commonName", value: commonName },
    { name: "organizationName", value: commonName },
    { name: "countryName", value: "GB" },
  ];
  cert.setSubject(attrs);
  cert.setIssuer(attrs); // self-signed: issuer === subject
  cert.sign(keys.privateKey, forge.md.sha256.create());

  const p12Asn1 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], PASSPHRASE, {
    algorithm: "3des",
  });
  const der = forge.asn1.toDer(p12Asn1).getBytes();
  return Buffer.from(der, "binary");
}

/** Get the signing certificate: env base64 → cached file → freshly generated. */
function getP12(commonName: string): Buffer {
  const b64 = process.env.PDF_SIGNING_P12_BASE64;
  if (b64) return Buffer.from(b64, "base64");

  try {
    if (fs.existsSync(CERT_PATH)) return fs.readFileSync(CERT_PATH);
  } catch {
    /* fall through to generation */
  }

  const p12 = generateSelfSignedP12(commonName);
  try {
    fs.mkdirSync(path.dirname(CERT_PATH), { recursive: true });
    fs.writeFileSync(CERT_PATH, p12);
  } catch {
    /* ephemeral FS (e.g. serverless) — fine, we just regenerate next time */
  }
  return p12;
}

export interface SignOptions {
  name: string; // signer / business name
  reason?: string;
  contactInfo?: string;
  location?: string;
}

/** Add a signature placeholder and cryptographically sign a (non-encrypted) PDF. */
export async function signPdf(
  pdfBuffer: Buffer,
  opts: SignOptions
): Promise<Buffer> {
  const signerName = opts.name || "Voice to Invoice";

  const pdfDoc = await PDFDocument.load(pdfBuffer);
  pdflibAddPlaceholder({
    pdfDoc,
    reason: opts.reason || "Invoice issued",
    contactInfo: opts.contactInfo || "",
    name: signerName,
    location: opts.location || "",
  });

  // useObjectStreams:false keeps the /ByteRange visible to the byte-level signer.
  const withPlaceholder = Buffer.from(
    await pdfDoc.save({ useObjectStreams: false })
  );

  const signer = new P12Signer(getP12(signerName), { passphrase: PASSPHRASE });
  return signpdf.sign(withPlaceholder, signer);
}
