# VowLens Offline Ed25519 Licensing System

VowLens uses a **one-time manual licensing model** with zero mandatory monthly SaaS subscription or third-party payment gateway lock-in.

## License Key Format

Keys follow `VL1.<base64url-payload>.<base64url-ed25519-signature>`, containing:
- `licenseId`
- `studioName`
- `email`
- `licenseType` (`TRIAL` | `STANDARD` | `PRO` | `STUDIO_UNLIMITED`)
- `issuedAt` / `expiresAt` (optional for perpetual v1.x keys)
- `maxVersion`

## Verification

- The application embeds only the **Ed25519 public key** (`src/lib/license.ts`).
- Verification works **100% offline** on the studio Windows PC.
- Any modification to the payload, email, tier, or expiration invalidates the signature and is rejected.

## Issuing Licenses (Vendor CLI)

Vendors generate signed keys offline using `scripts/issue-license.cjs` and the vendor private key stored outside the distributed desktop application.
