import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdfkit reads font-metric files from disk at runtime; node-forge and the
  // @signpdf packages do dynamic crypto requires. Keep them out of the bundle.
  serverExternalPackages: [
    "pdfkit",
    "node-forge",
    "@signpdf/signpdf",
    "@signpdf/signer-p12",
    "@signpdf/placeholder-pdf-lib",
    // Must be external too: the signature placeholder creates pdf-lib objects on
    // our PDFDocument, so both sides must share ONE pdf-lib instance (not a
    // bundled copy + the node_modules copy).
    "pdf-lib",
  ],
};

export default nextConfig;
