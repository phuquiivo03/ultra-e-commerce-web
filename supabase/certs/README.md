# Supabase PostgreSQL root CA

`prod-ca-2021.crt` is a public CA certificate, not a private key or credential.

- Downloaded over HTTPS from Supabase's certificate distribution endpoint: `https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt`.
- Subject: Supabase Root 2021 CA.
- SHA-256 fingerprint: `80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA`.
- Valid until April 26, 2031, 10:56:53 UTC.

Cloud SQL maintenance used this root with hostname verification (`sslmode=verify-full`). The ignored `.env` connection string points to this certificate using an absolute path on the current workstation. Update that path when moving the environment to another machine. Refresh the CA from an authenticated official source when Supabase rotates certificates; keep certificate verification enabled.

The Next.js application uses the HTTPS Supabase API. It does not need the database-owner connection string or this PostgreSQL CA in its web runtime environment.
